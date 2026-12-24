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
  findBuyerByEmail,
  findBuyerById,
  registerBuyerWithEmail,
  setBuyerPasswordByIdRepo,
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
  name: z.string().min(2).max(80),
  phone: z.string().min(10).max(16),
  email: z.string().email().max(120),
  password: z.string().min(8).max(100),
});

const loginSchema = z.object({
  action: z.literal("login"),
  email: z.string().email().max(120),
  password: z.string().min(1).max(100),
});

const resetRequestSchema = z.object({
  action: z.literal("reset_request"),
  email: z.string().email().max(120),
});

const resetConfirmSchema = z.object({
  action: z.literal("reset_confirm"),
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
    const rl = checkRateLimit(`buyer_reg:${ip}`, 10, 10 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "बहुत ज़्यादा अनुरोध — कृपया थोड़ी देर बाद कोशिश करें।" }, { status: 429 });
    }
    const parsed = registerSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "नाम, 10 अंकों का मोबाइल नंबर, सही ईमेल आईडी और कम से कम 8 अक्षर का पासवर्ड डालें।" },
        { status: 400 }
      );
    }
    const normPhone = normalizePhone(parsed.data.phone);
    if (normPhone.length < 10 || normPhone.length > 15) {
      return NextResponse.json({ error: "सही 10 अंकों का मोबाइल नंबर डालें।" }, { status: 400 });
    }

    const created = await registerBuyerWithEmail({
      name: sanitizeText(parsed.data.name, 80),
      phone: normPhone,
      email: parsed.data.email.trim().toLowerCase(),
      passwordHash: hashPassword(parsed.data.password),
    });
    if (!created.ok) {
      return NextResponse.json({ error: created.error }, { status: 409 });
    }

    const buyer = created.buyer;
    const token = createSessionToken({
      userId: buyer.id,
      email: buyer.email || buyer.phone || "",
      name: buyer.name || "ग्राहक",
      role: "buyer",
      buyerId: buyer.id,
    });
    const res = NextResponse.json(
      {
        ok: true,
        buyer: {
          id: buyer.id,
          name: buyer.name || "ग्राहक",
          phone: buyer.phone,
          email: buyer.email,
        },
      },
      { status: 201 }
    );
    res.cookies.set("dy_buyer_session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    });
    res.cookies.delete("dy_shop_session");
    res.cookies.delete("dy_wholesaler_session");
    res.cookies.delete("dy_vendor_pending");
    return res;
  }

  if (action === "login") {
    const parsed = loginSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "सही ईमेल आईडी और पासवर्ड डालें।" }, { status: 400 });
    }
    const normEmail = parsed.data.email.trim().toLowerCase();
    const rl = checkRateLimit(`buyer_login:${normEmail}:${ip}`, 10, 10 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "बहुत ज़्यादा गलत कोशिशें — 10 मिनट बाद प्रयास करें।" }, { status: 429 });
    }

    const buyer = await findBuyerByEmail(normEmail);
    if (!buyer || !buyer.passwordHash || !verifyPassword(parsed.data.password, buyer.passwordHash)) {
      return NextResponse.json({ error: "ईमेल आईडी या पासवर्ड गलत है।" }, { status: 401 });
    }

    const token = createSessionToken({
      userId: buyer.id,
      email: buyer.email || buyer.phone || "",
      name: buyer.name || "ग्राहक",
      role: "buyer",
      buyerId: buyer.id,
    });
    const res = NextResponse.json({
      ok: true,
      mustChangePassword: Boolean(buyer.mustChangePassword),
      buyer: {
        id: buyer.id,
        name: buyer.name || "ग्राहक",
        phone: buyer.phone,
        email: buyer.email,
      },
    });
    res.cookies.set("dy_buyer_session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    });
    res.cookies.delete("dy_shop_session");
    res.cookies.delete("dy_wholesaler_session");
    res.cookies.delete("dy_vendor_pending");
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

    const parsed = z.object({ email: z.string().email().max(120) }).safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "सही ईमेल आईडी डालें।" }, { status: 400 });
    }
    const normEmail = parsed.data.email.trim().toLowerCase();
    const ipRl = checkRateLimit(`buyer_reset_req:${normEmail}:${ip}`, 5, 10 * 60_000);
    if (!ipRl.allowed) {
      return NextResponse.json({ error: "बहुत ज़्यादा अनुरोध — 10 मिनट बाद प्रयास करें।" }, { status: 429 });
    }

    const buyer = await findBuyerByEmail(normEmail);
    if (!buyer || !buyer.phone) {
      return NextResponse.json({ ok: true, messageHi: RESET_NEUTRAL_HI });
    }

    const phone = normalizePhone(buyer.phone);
    const activeLock = await getActiveChallengeLock(phone, "buyer");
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
      role: "buyer",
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
      await deleteOtpChallenge({ phone, role: "buyer" }).catch(() => {});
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
    const buyer = await findBuyerByEmail(normEmail);
    if (!buyer || !buyer.phone) {
      return NextResponse.json({ error: RESET_INVALID_OTP_HI }, { status: 400 });
    }

    const phone = normalizePhone(buyer.phone);
    const challenge = await getOtpChallenge(phone, "buyer");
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
    await setBuyerPasswordByIdRepo(buyer.id, hashPassword(parsed.data.newPassword), false);

    return NextResponse.json({
      ok: true,
      messageHi: "पासवर्ड बदल दिया गया है। अब नए पासवर्ड से लॉगिन करें।",
    });
  }

  if (action === "reset_email_request") {
    if (process.env.NODE_ENV === "production" && !isEmailResetConfigured()) {
      return NextResponse.json(
        { error: "ईमेल पासवर्ड रीसेट सेवा अभी सक्रिय नहीं है — कृपया सहायता केंद्र (+91 70553 33390) से संपर्क करें।" },
        { status: 503 }
      );
    }
    const parsed = z.object({ email: z.string().email().max(120) }).safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "सही ईमेल आईडी डालें।" }, { status: 400 });
    }
    const normEmail = parsed.data.email.trim().toLowerCase();
    const clientIp = normalizeClientIp(req.headers);
    const rl = await checkRateLimitDistributed(`buyer_email_reset:${normEmail}:${clientIp}`, 5, 10 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "बहुत ज़्यादा अनुरोध — 10 मिनट बाद प्रयास करें।" }, { status: 429 });
    }

    const neutralMsg = "यदि यह ईमेल रजिस्टर्ड है, तो पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है।";
    const foundBuyer = await findBuyerByEmail(normEmail);
    if (!foundBuyer || !foundBuyer.email) {
      return NextResponse.json({ ok: true, messageHi: neutralMsg });
    }

    const token = createPasswordResetToken({
      role: "buyer",
      userId: foundBuyer.id,
      email: foundBuyer.email,
      currentPasswordHash: foundBuyer.passwordHash,
    });
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/+$/, "");
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
    try {
      const sent = await sendPasswordResetEmail({
        to: foundBuyer.email,
        resetUrl,
        accountLabel: foundBuyer.name || "ग्राहक",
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
    const rl = await checkRateLimitDistributed(`buyer_email_confirm:${clientIp}`, 10, 10 * 60_000);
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
    if (!payload || payload.role !== "buyer") {
      return NextResponse.json({ error: "रीसेट लिंक अमान्य या समाप्त हो चुका है।" }, { status: 400 });
    }
    const foundBuyer = await findBuyerById(payload.userId);
    if (!foundBuyer || payload.pwdFp !== hashPasswordFingerprint(foundBuyer.passwordHash)) {
      return NextResponse.json({ error: "यह रीसेट लिंक पहले ही उपयोग हो चुका है या अमान्य है।" }, { status: 400 });
    }
    await setBuyerPasswordByIdRepo(foundBuyer.id, hashPassword(parsed.data.newPassword), false);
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
    const buyerSess = verifySessionToken(req.cookies.get("dy_buyer_session")?.value);
    if (!buyerSess || buyerSess.role !== "buyer" || !buyerSess.buyerId) {
      return NextResponse.json({ error: "ग्राहक लॉगिन ज़रूरी है।" }, { status: 401 });
    }
    const buyer = await findBuyerById(buyerSess.buyerId);
    if (!buyer || !isSessionValidForPasswordChange(buyerSess, buyer.passwordChangedAt)) {
      return NextResponse.json({ error: "ग्राहक लॉगिन ज़रूरी है।" }, { status: 401 });
    }
    await setBuyerPasswordByIdRepo(buyer.id, hashPassword(parsed.data.newPassword), false);
    const newTok = createSessionToken({
      userId: buyer.id,
      email: buyer.email || buyer.phone || "",
      name: buyer.name || "ग्राहक",
      role: "buyer",
      buyerId: buyer.id,
    });
    const res = NextResponse.json({ ok: true, messageHi: "नया पासवर्ड सेव हो गया।" });
    res.cookies.set("dy_buyer_session", newTok, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    });
    return res;
  }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: describeServerConfigError(err) }, { status: 500 });
  }
}
