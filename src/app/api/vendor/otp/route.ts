import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, normalizePhone, verifySessionToken } from "@/lib/security";
import {
  OTP_CONFIG,
  generateNumericOtp,
  hashOtp,
  verifyOtpHash,
  getOtpProvider,
  getMobileOtpStatus,
} from "@/lib/otp";
import {
  checkAndRecordOtpRateLimit,
  getActiveChallengeLock,
  upsertOtpChallenge,
  getOtpChallenge,
  recordFailedOtpAttempt,
  deleteOtpChallenge,
  findShopByPhone,
  findWholesalerByPhoneRepo,
  linkShopPhoneRepo,
  linkWholesalerPhoneRepo,
} from "@/lib/repo";

export async function GET() {
  return NextResponse.json(getMobileOtpStatus());
}

export async function POST(req: NextRequest) {
  let body: {
    action?: "send" | "verify" | "link_phone";
    phone?: string;
    role?: "shopkeeper" | "wholesaler";
    otp?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }
  const role = body.role === "wholesaler" ? "wholesaler" : "shopkeeper";
  const phone = normalizePhone(body.phone || "");
  if (phone.length < 10 || phone.length > 15) {
    return NextResponse.json({ error: "सही 10 अंकों का मोबाइल नंबर डालें।" }, { status: 400 });
  }

  if (body.action === "send") {
    const ip = req.headers.get("x-forwarded-for") || "local";
    const rl = await checkAndRecordOtpRateLimit({
      phone,
      ip,
      rateLimitPerPhone: OTP_CONFIG.rateLimitPerPhone,
      rateLimitPerIp: OTP_CONFIG.rateLimitPerIp,
      windowMs: OTP_CONFIG.rateLimitWindowMs,
    });
    if (!rl.allowed) {
      return NextResponse.json({ error: rl.reason }, { status: 429 });
    }

    const activeLock = await getActiveChallengeLock(phone, role);
    if (activeLock) {
      return NextResponse.json(
        { error: "5 गलत कोशिशों के कारण यह नंबर अस्थायी रूप से लॉक है। 15 मिनट बाद कोशिश करें।" },
        { status: 423 }
      );
    }

    const otp = generateNumericOtp();
    const expiresAtIso = new Date(Date.now() + OTP_CONFIG.ttlMs).toISOString();
    await upsertOtpChallenge({
      phone,
      role,
      otpHash: hashOtp(phone, otp),
      expiresAtIso,
    });

    let provider;
    let result;
    try {
      provider = getOtpProvider();
      result = await provider.sendOtp({ phone, otp, purpose: `${role}_login` });
      if (!result.sent) throw new Error("OTP provider did not confirm delivery.");
    } catch {
      await deleteOtpChallenge({ phone, role });
      return NextResponse.json(
        { error: "OTP सेवा अभी उपलब्ध नहीं है। कृपया बाद में कोशिश करें।" },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      provider: provider.name,
      expiresInSeconds: Math.round(OTP_CONFIG.ttlMs / 1000),
      devPreviewOtp: result.devPreviewOtp,
      messageHi: "6 अंकों का OTP भेजा गया (10 मिनट तक मान्य)।",
    });
  }

  if (body.action === "link_phone") {
    const shopSess = verifySessionToken(req.cookies.get("dy_shop_session")?.value);
    const wsSess = verifySessionToken(req.cookies.get("dy_wholesaler_session")?.value);
    if (
      (!shopSess || shopSess.role !== "shopkeeper" || !shopSess.shopId) &&
      (!wsSess || wsSess.role !== "wholesaler" || !wsSess.wholesalerId)
    ) {
      return NextResponse.json({ error: "मोबाइल नंबर लिंक करने के लिए लॉगिन ज़रूरी है।" }, { status: 401 });
    }

    const cleanOtp = (body.otp || "").replace(/[^\d]/g, "").trim();
    if (cleanOtp.length !== OTP_CONFIG.digits) {
      return NextResponse.json({ error: "6 अंकों का सही OTP डालें।" }, { status: 400 });
    }
    const targetRole = wsSess?.wholesalerId ? "wholesaler" : "shopkeeper";
    const challenge = await getOtpChallenge(phone, targetRole);
    if (!challenge) {
      return NextResponse.json({ error: "गलत या समाप्त OTP।" }, { status: 400 });
    }
    if (challenge.lockedUntil && new Date(challenge.lockedUntil).getTime() > Date.now()) {
      return NextResponse.json({ error: "5 गलत प्रयास — 15 मिनट के लिए लॉक है।" }, { status: 423 });
    }
    if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
      await deleteOtpChallenge({ id: challenge.id });
      return NextResponse.json({ error: "OTP की समय-सीमा समाप्त हो गई है।" }, { status: 400 });
    }
    if (!verifyOtpHash(phone, cleanOtp, challenge.otpHash)) {
      const fail = await recordFailedOtpAttempt({
        challengeId: challenge.id,
        maxAttempts: OTP_CONFIG.maxWrongAttempts,
        lockDurationMs: OTP_CONFIG.lockDurationMs,
      });
      if (fail.locked) {
        return NextResponse.json({ error: "5 गलत प्रयास — 15 मिनट के लिए लॉक।" }, { status: 423 });
      }
      return NextResponse.json({ error: "गलत OTP।" }, { status: 401 });
    }

    const linked =
      targetRole === "wholesaler" && wsSess?.wholesalerId
        ? await linkWholesalerPhoneRepo(wsSess.wholesalerId, phone)
        : await linkShopPhoneRepo(shopSess!.shopId!, phone);
    if (!linked.ok) {
      return NextResponse.json({ error: linked.error }, { status: 409 });
    }
    await deleteOtpChallenge({ id: challenge.id });
    return NextResponse.json({ ok: true, phone, messageHi: "मोबाइल नंबर सफलतापूर्वक लिंक हो गया।" });
  }

  if (body.action === "verify") {
    const cleanOtp = (body.otp || "").replace(/[^\d]/g, "").trim();
    if (cleanOtp.length !== OTP_CONFIG.digits) {
      return NextResponse.json({ error: "6 अंकों का सही OTP डालें।" }, { status: 400 });
    }

    const challenge = await getOtpChallenge(phone, role);
    if (!challenge) {
      return NextResponse.json({ error: "पहले OTP मँगवाएँ।" }, { status: 400 });
    }
    if (challenge.lockedUntil && new Date(challenge.lockedUntil).getTime() > Date.now()) {
      return NextResponse.json(
        { error: "5 गलत कोशिशों के कारण यह नंबर लॉक है। 15 मिनट बाद कोशिश करें।" },
        { status: 423 }
      );
    }
    if (new Date(challenge.expiresAt).getTime() < Date.now()) {
      return NextResponse.json({ error: "OTP की समय-सीमा (5 मिनट) समाप्त हो गई। नया OTP मँगवाएँ।" }, { status: 400 });
    }

    const valid = verifyOtpHash(phone, cleanOtp, challenge.otpHash);
    if (!valid) {
      const attemptRes = await recordFailedOtpAttempt({
        challengeId: challenge.id,
        maxAttempts: OTP_CONFIG.maxWrongAttempts,
        lockDurationMs: OTP_CONFIG.lockDurationMs,
      });
      if (attemptRes.locked) {
        return NextResponse.json(
          { error: "5 गलत कोशिशें हो गईं — 15 मिनट के लिए लॉक किया गया।" },
          { status: 423 }
        );
      }
      return NextResponse.json(
        {
          error: `गलत OTP (${OTP_CONFIG.maxWrongAttempts - attemptRes.attempts} कोशिश बाकी)।`,
        },
        { status: 401 }
      );
    }

    await deleteOtpChallenge({ id: challenge.id });

    if (role === "wholesaler") {
      const ws = await findWholesalerByPhoneRepo(phone);
      if (!ws) {
        return NextResponse.json({
          ok: true,
          needsOnboarding: true,
          role: "wholesaler",
          phone,
        });
      }
      const token = createSessionToken({
        userId: ws.id,
        email: ws.phone,
        name: ws.name,
        role: "wholesaler",
        wholesalerId: ws.id,
      });
      const res = NextResponse.json({
        ok: true,
        needsOnboarding: false,
        role: "wholesaler",
        wholesaler: { id: ws.id, name: ws.name, area: ws.area, phone: ws.phone },
      });
      res.cookies.set("dy_wholesaler_session", token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    }

    const shop = await findShopByPhone(phone);
    if (!shop) {
      return NextResponse.json({
        ok: true,
        needsOnboarding: true,
        role: "shopkeeper",
        phone,
      });
    }

    const token = createSessionToken({
      userId: shop.id,
      email: shop.phone,
      name: shop.ownerName,
      role: "shopkeeper",
      shopId: shop.id,
    });
    const res = NextResponse.json({
      ok: true,
      needsOnboarding: false,
      role: "shopkeeper",
      shop: {
        id: shop.id,
        name: shop.name,
        ownerName: shop.ownerName,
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
    return res;
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
