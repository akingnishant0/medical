import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  checkRateLimitDistributed,
  createPasswordResetToken,
  createSessionToken,
  describeServerConfigError,
  hashPassword,
  hashPasswordFingerprint,
  isSessionValidForPasswordChange,
  normalizeClientIp,
  normalizePhone,
  sanitizeText,
  verifyPassword,
  verifyPasswordResetToken,
  verifySessionToken,
} from "@/lib/security";
import { isEmailResetConfigured, sendPasswordResetEmail } from "@/lib/email";
import {
  findShopByEmail,
  findShopById,
  findShopByPhone,
  setShopPasswordAndEmail,
  findWholesalerByEmailRepo,
  findWholesalerByIdRepo,
  findWholesalerByPhoneRepo,
  setWholesalerPasswordRepo,
  checkAndRecordOtpRateLimit,
  getActiveChallengeLock,
  upsertOtpChallenge,
  getOtpChallenge,
  recordFailedOtpAttempt,
  deleteOtpChallenge,
} from "@/lib/repo";
import {
  OTP_CONFIG,
  generateNumericOtp,
  getOtpProvider,
  hashOtp,
  verifyOtpHash,
} from "@/lib/otp";

const registerSchema = z.object({
  action: z.literal("register"),
  role: z.enum(["shopkeeper", "wholesaler"]),
  name: z.string().min(2).max(80),
  phone: z.string().min(10).max(16),
  email: z.string().email().max(120),
  password: z.string().min(8).max(100),
});

const loginSchema = z.object({
  action: z.literal("login"),
  role: z.enum(["shopkeeper", "wholesaler"]),
  email: z.string().email().max(120),
  password: z.string().min(1).max(100),
});

const resetRequestSchema = z.object({
  action: z.literal("reset_request"),
  role: z.enum(["shopkeeper", "wholesaler"]),
  email: z.string().email().max(120),
});

const resetConfirmSchema = z.object({
  action: z.literal("reset_confirm"),
  role: z.enum(["shopkeeper", "wholesaler"]),
  email: z.string().email().max(120),
  otp: z.string().regex(/^\d{6}$/),
  newPassword: z.string().min(8).max(100),
});

const changePasswordSchema = z.object({
  action: z.literal("change_password"),
  newPassword: z.string().min(8).max(100),
});

const RESET_UNAVAILABLE_HI = "पासवर्ड रीसेट अभी उपलब्ध नहीं है, मेडिकल टीम से संपर्क करें";
const RESET_NEUTRAL_HI =
  "अगर यह ईमेल पंजीकृत है, तो रजिस्टर्ड मोबाइल नंबर पर 10 मिनट के लिए OTP भेजा गया है।";
const RESET_INVALID_OTP_HI = "गलत या समाप्त OTP। कृपया 15 मिनट बाद या नया OTP मँगाकर प्रयास करें।";

export async function POST(req: NextRequest) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

  const ip = req.headers.get("x-forwarded-for") || "local";
  const action = (raw as { action?: string })?.action;

  try {

  if (action === "register") {
    const rl = checkRateLimit(`vendor_reg:${ip}`, 10, 10 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "बहुत ज़्यादा अनुरोध — थोड़ी देर बाद प्रयास करें।" }, { status: 429 });
    }
    const parsed = registerSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "नाम, 10 अंकों का मोबाइल नंबर, सही ईमेल आईडी और कम से कम 8 अक्षर का पासवर्ड डालें।" },
        { status: 400 }
      );
    }

    const role = parsed.data.role;
    const normPhone = normalizePhone(parsed.data.phone);
    if (normPhone.length < 10 || normPhone.length > 15) {
      return NextResponse.json({ error: "सही 10 अंकों का मोबाइल नंबर डालें।" }, { status: 400 });
    }
    const normEmail = parsed.data.email.trim().toLowerCase();
    const passwordHash = hashPassword(parsed.data.password);

    if (role === "wholesaler") {
      const existingEmail = await findWholesalerByEmailRepo(normEmail);
      if (existingEmail) {
        return NextResponse.json({ error: "यह ईमेल आईडी पहले से रजिस्टर्ड है। कृपया लॉगिन करें।" }, { status: 409 });
      }
      const existingPhone = await findWholesalerByPhoneRepo(normPhone);
      if (existingPhone?.passwordHash) {
        return NextResponse.json({ error: "यह मोबाइल नंबर पहले से रजिस्टर्ड है।" }, { status: 409 });
      }
      const pendingToken = createSessionToken({
        userId: "pending_ws",
        email: normEmail,
        name: sanitizeText(parsed.data.name, 80),
        role: "wholesaler",
        wholesalerId: `pending:${normPhone}:${passwordHash}`,
      });
      const res = NextResponse.json({
        ok: true,
        needsOnboarding: true,
        role: "wholesaler",
        phone: normPhone,
        email: normEmail,
      });
      res.cookies.set("dy_vendor_pending", pendingToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 30,
      });
      res.cookies.delete("dy_buyer_session");
      return res;
    }

    // Shopkeeper
    const existingEmail = await findShopByEmail(normEmail);
    if (existingEmail) {
      return NextResponse.json({ error: "यह ईमेल आईडी पहले से रजिस्टर्ड है। कृपया लॉगिन करें।" }, { status: 409 });
    }
    const existingPhone = await findShopByPhone(normPhone);
    if (existingPhone?.passwordHash) {
      return NextResponse.json({ error: "यह मोबाइल नंबर पहले से रजिस्टर्ड है।" }, { status: 409 });
    }

    const pendingToken = createSessionToken({
      userId: "pending_shop",
      email: normEmail,
      name: sanitizeText(parsed.data.name, 80),
      role: "shopkeeper",
      shopId: `pending:${normPhone}:${passwordHash}`,
    });
    const res = NextResponse.json({
      ok: true,
      needsOnboarding: true,
      role: "shopkeeper",
      phone: normPhone,
      email: normEmail,
    });
    res.cookies.set("dy_vendor_pending", pendingToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 30,
    });
    res.cookies.delete("dy_buyer_session");
    return res;
  }

  if (action === "login") {
    const parsed = loginSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "सही ईमेल आईडी और पासवर्ड डालें।" }, { status: 400 });
    }
    const role = parsed.data.role;
    const normEmail = parsed.data.email.trim().toLowerCase();
    const rl = checkRateLimit(`vendor_login:${role}:${normEmail}:${ip}`, 10, 10 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "बहुत ज़्यादा गलत कोशिशें — 10 मिनट बाद प्रयास करें।" }, { status: 429 });
    }

    if (role === "wholesaler") {
      const ws = await findWholesalerByEmailRepo(normEmail);
      if (!ws || !ws.passwordHash || !verifyPassword(parsed.data.password, ws.passwordHash)) {
        return NextResponse.json({ error: "ईमेल आईडी या पासवर्ड गलत है।" }, { status: 401 });
      }
      const token = createSessionToken({
        userId: ws.id,
        email: ws.email || ws.phone,
        name: ws.name,
        role: "wholesaler",
        wholesalerId: ws.id,
      });
      const res = NextResponse.json({
        ok: true,
        needsOnboarding: false,
        role: "wholesaler",
        wholesaler: { id: ws.id, name: ws.name, area: ws.area, phone: ws.phone, email: ws.email },
      });
      res.cookies.set("dy_wholesaler_session", token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      res.cookies.delete("dy_buyer_session");
      return res;
    }

    const shop = await findShopByEmail(normEmail);
    if (!shop || !shop.passwordHash || !verifyPassword(parsed.data.password, shop.passwordHash)) {
      return NextResponse.json({ error: "ईमेल आईडी या पासवर्ड गलत है।" }, { status: 401 });
    }
    const token = createSessionToken({
      userId: shop.id,
      email: shop.email || shop.phone,
      name: shop.ownerName,
      role: "shopkeeper",
      shopId: shop.id,
    });
    const res = NextResponse.json({
      ok: true,
      needsOnboarding: false,
      mustChangePassword: Boolean(shop.mustChangePassword),
      role: "shopkeeper",
      shop: {
        id: shop.id,
        name: shop.name,
        ownerName: shop.ownerName,
        email: shop.email,
        planStatus: shop.planStatus || (shop.status === "active" ? "active" : "pending_verification"),
      },
    });
    res.cookies.set("dy_shop_session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    res.cookies.delete("dy_buyer_session");
    return res;
  }

  if (action === "reset_request") {
    let provider;
    try {
      const configuredProvider = (process.env.OTP_PROVIDER || "").trim().toLowerCase();
      if (process.env.NODE_ENV === "production" && (!configuredProvider || configuredProvider === "mock")) {
        return NextResponse.json({ error: RESET_UNAVAILABLE_HI }, { status: 503 });
      }
      provider = getOtpProvider();
    } catch {
      return NextResponse.json({ error: RESET_UNAVAILABLE_HI }, { status: 503 });
    }

    const parsed = z
      .object({
        role: z.enum(["shopkeeper", "wholesaler"]).default("shopkeeper"),
        email: z.string().email().max(120),
      })
      .safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "सही ईमेल आईडी डालें।" }, { status: 400 });
    }
    const normEmail = parsed.data.email.trim().toLowerCase();
    const ipRl = checkRateLimit(`vendor_reset_req:${parsed.data.role}:${normEmail}:${ip}`, 5, 10 * 60_000);
    if (!ipRl.allowed) {
      return NextResponse.json({ error: "बहुत ज़्यादा अनुरोध — 10 मिनट बाद प्रयास करें।" }, { status: 429 });
    }

    const account =
      parsed.data.role === "wholesaler"
        ? await findWholesalerByEmailRepo(normEmail)
        : await findShopByEmail(normEmail);

    if (!account || !account.phone) {
      return NextResponse.json({ ok: true, messageHi: RESET_NEUTRAL_HI });
    }

    const phone = normalizePhone(account.phone);
    const activeLock = await getActiveChallengeLock(phone, parsed.data.role);
    if (activeLock) {
      return NextResponse.json({ ok: true, messageHi: RESET_NEUTRAL_HI });
    }

    const rl = await checkAndRecordOtpRateLimit({
      phone,
      ip,
      rateLimitPerPhone: OTP_CONFIG.rateLimitPerPhone,
      rateLimitPerIp: OTP_CONFIG.rateLimitPerIp,
      windowMs: OTP_CONFIG.rateLimitWindowMs,
    });
    if (!rl.allowed) {
      return NextResponse.json({ ok: true, messageHi: RESET_NEUTRAL_HI });
    }

    const otp = generateNumericOtp();
    const otpHash = hashOtp(`${phone}:password_reset`, otp);
    const expiresAtIso = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    await upsertOtpChallenge({
      phone,
      role: parsed.data.role,
      otpHash,
      expiresAtIso,
    });

    try {
      const sent = await provider.sendOtp({ phone, otp, purpose: "password_reset" });
      return NextResponse.json({
        ok: true,
        messageHi: RESET_NEUTRAL_HI,
        devPreviewOtp: process.env.NODE_ENV !== "production" ? sent.devPreviewOtp : undefined,
      });
    } catch {
      await deleteOtpChallenge({ phone, role: parsed.data.role }).catch(() => {});
      return NextResponse.json({ error: RESET_UNAVAILABLE_HI }, { status: 503 });
    }
  }

  if (action === "reset_confirm") {
    const parsed = resetConfirmSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "सही ईमेल आईडी, 6 अंकों का OTP और कम से कम 8 अक्षर का नया पासवर्ड डालें।" },
        { status: 400 }
      );
    }
    const normEmail = parsed.data.email.trim().toLowerCase();
    const account =
      parsed.data.role === "wholesaler"
        ? await findWholesalerByEmailRepo(normEmail)
        : await findShopByEmail(normEmail);

    if (!account || !account.phone) {
      return NextResponse.json({ error: RESET_INVALID_OTP_HI }, { status: 400 });
    }

    const phone = normalizePhone(account.phone);
    const challenge = await getOtpChallenge(phone, parsed.data.role);
    if (!challenge) {
      return NextResponse.json({ error: RESET_INVALID_OTP_HI }, { status: 400 });
    }
    if (challenge.lockedUntil && new Date(challenge.lockedUntil).getTime() > Date.now()) {
      return NextResponse.json({ error: RESET_INVALID_OTP_HI }, { status: 400 });
    }
    if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
      await deleteOtpChallenge({ id: challenge.id });
      return NextResponse.json({ error: RESET_INVALID_OTP_HI }, { status: 400 });
    }

    if (!verifyOtpHash(`${phone}:password_reset`, parsed.data.otp, challenge.otpHash)) {
      await recordFailedOtpAttempt({
        challengeId: challenge.id,
        maxAttempts: OTP_CONFIG.maxWrongAttempts,
        lockDurationMs: OTP_CONFIG.lockDurationMs,
      });
      return NextResponse.json({ error: RESET_INVALID_OTP_HI }, { status: 400 });
    }

    await deleteOtpChallenge({ id: challenge.id });
    const newHash = hashPassword(parsed.data.newPassword);
    if (parsed.data.role === "wholesaler") {
      await setWholesalerPasswordRepo(account.id, newHash, false);
    } else {
      await setShopPasswordAndEmail({
        shopId: account.id,
        passwordHash: newHash,
        mustChangePassword: false,
      });
    }

    return NextResponse.json({
      ok: true,
      messageHi: "पासवर्ड बदल दिया गया है। अब नए पासवर्ड से लॉगिन करें।",
    });
  }

  if (action === "reset_email_request") {
    if (process.env.NODE_ENV === "production" && !isEmailResetConfigured()) {
      return NextResponse.json(
        { error: "ईमेल पासवर्ड रीसेट सेवा अभी सक्रिय नहीं है — कृपया WhatsApp (+91 85275 34903) से संपर्क करें।" },
        { status: 503 }
      );
    }
    const parsed = z
      .object({
        role: z.enum(["shopkeeper", "wholesaler"]).default("shopkeeper"),
        email: z.string().email().max(120),
      })
      .safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "सही ईमेल आईडी डालें।" }, { status: 400 });
    }
    const normEmail = parsed.data.email.trim().toLowerCase();
    const clientIp = normalizeClientIp(req.headers);
    const rl = await checkRateLimitDistributed(
      `vendor_email_reset:${parsed.data.role}:${normEmail}:${clientIp}`,
      5,
      10 * 60_000
    );
    if (!rl.allowed) {
      return NextResponse.json({ error: "बहुत ज़्यादा अनुरोध — 10 मिनट बाद प्रयास करें।" }, { status: 429 });
    }

    const neutralMsg = "यदि यह ईमेल रजिस्टर्ड है, तो पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है।";
    const account =
      parsed.data.role === "wholesaler"
        ? await findWholesalerByEmailRepo(normEmail)
        : await findShopByEmail(normEmail);

    if (!account || !account.email) {
      return NextResponse.json({ ok: true, messageHi: neutralMsg });
    }

    const token = createPasswordResetToken({
      role: parsed.data.role,
      userId: account.id,
      email: account.email,
      currentPasswordHash: account.passwordHash,
    });
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/+$/, "");
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
    try {
      const sent = await sendPasswordResetEmail({
        to: account.email,
        resetUrl,
        accountLabel: account.name || "Partner",
      });
      return NextResponse.json({
        ok: true,
        messageHi: neutralMsg,
        devPreviewUrl: process.env.NODE_ENV !== "production" ? sent.devPreviewUrl : undefined,
      });
    } catch {
      return NextResponse.json({ error: "ईमेल भेजने में समस्या आई — कृपया थोड़ी देर बाद प्रयास करें।" }, { status: 503 });
    }
  }

  if (action === "reset_email_confirm") {
    const clientIp = normalizeClientIp(req.headers);
    const rl = await checkRateLimitDistributed(`vendor_email_confirm:${clientIp}`, 10, 10 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "बहुत ज़्यादा प्रयास — कृपया थोड़ी देर बाद प्रयास करें।" }, { status: 429 });
    }
    const parsed = z
      .object({
        token: z.string().min(20).max(1000),
        newPassword: z.string().min(8).max(128),
      })
      .safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "कम से कम 8 अक्षर का नया पासवर्ड डालें।" }, { status: 400 });
    }
    const payload = verifyPasswordResetToken(parsed.data.token);
    if (!payload || (payload.role !== "shopkeeper" && payload.role !== "wholesaler")) {
      return NextResponse.json({ error: "रीसेट लिंक अमान्य या समाप्त हो चुका है।" }, { status: 400 });
    }
    const account =
      payload.role === "wholesaler"
        ? await findWholesalerByIdRepo(payload.userId)
        : await findShopById(payload.userId);

    if (!account || payload.pwdFp !== hashPasswordFingerprint(account.passwordHash)) {
      return NextResponse.json({ error: "यह रीसेट लिंक पहले ही उपयोग हो चुका है या अमान्य है।" }, { status: 400 });
    }

    const newHash = hashPassword(parsed.data.newPassword);
    if (payload.role === "wholesaler") {
      await setWholesalerPasswordRepo(account.id, newHash, false);
    } else {
      await setShopPasswordAndEmail({
        shopId: account.id,
        passwordHash: newHash,
        mustChangePassword: false,
      });
    }
    return NextResponse.json({
      ok: true,
      messageHi: "पासवर्ड सफलतापूर्वक बदल दिया गया है। अब नए पासवर्ड से लॉगिन करें।",
    });
  }

  if (action === "change_password") {
    const parsed = changePasswordSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "कम से कम 8 अक्षर का नया पासवर्ड डालें।" }, { status: 400 });
    }
    const shopSess = verifySessionToken(req.cookies.get("dy_shop_session")?.value);
    if (shopSess && shopSess.role === "shopkeeper" && shopSess.shopId) {
      const shop = await findShopById(shopSess.shopId);
      if (!shop || !isSessionValidForPasswordChange(shopSess, shop.passwordChangedAt)) {
        return NextResponse.json({ error: "लॉगिन ज़रूरी है।" }, { status: 401 });
      }
      await setShopPasswordAndEmail({
        shopId: shop.id,
        passwordHash: hashPassword(parsed.data.newPassword),
        mustChangePassword: false,
      });
      const newTok = createSessionToken({
        userId: shop.id,
        email: shop.email || shop.phone,
        name: shop.ownerName,
        role: "shopkeeper",
        shopId: shop.id,
      });
      const res = NextResponse.json({ ok: true, messageHi: "नया पासवर्ड सेव हो गया।" });
      res.cookies.set("dy_shop_session", newTok, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    }

    const wsSess = verifySessionToken(req.cookies.get("dy_wholesaler_session")?.value);
    if (wsSess && wsSess.role === "wholesaler" && wsSess.wholesalerId) {
      const ws = await findWholesalerByIdRepo(wsSess.wholesalerId);
      if (!ws || !isSessionValidForPasswordChange(wsSess, ws.passwordChangedAt)) {
        return NextResponse.json({ error: "लॉगिन ज़रूरी है।" }, { status: 401 });
      }
      await setWholesalerPasswordRepo(ws.id, hashPassword(parsed.data.newPassword), false);
      const newTok = createSessionToken({
        userId: ws.id,
        email: ws.email || ws.phone,
        name: ws.name,
        role: "wholesaler",
        wholesalerId: ws.id,
      });
      const res = NextResponse.json({ ok: true, messageHi: "नया पासवर्ड सेव हो गया।" });
      res.cookies.set("dy_wholesaler_session", newTok, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    }
    return NextResponse.json({ error: "लॉगिन ज़रूरी है।" }, { status: 401 });
  }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: describeServerConfigError(err) }, { status: 500 });
  }
}
