import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, normalizePhone, sanitizeText } from "@/lib/security";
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
  upsertBuyerByPhone,
} from "@/lib/repo";

export async function GET() {
  return NextResponse.json(getMobileOtpStatus());
}

export async function POST(req: NextRequest) {
  let body: { action?: "send" | "verify"; phone?: string; otp?: string; name?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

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

    const activeLock = await getActiveChallengeLock(phone, "buyer");
    if (activeLock) {
      return NextResponse.json(
        { error: "5 गलत कोशिशों के कारण यह नंबर अस्थायी रूप से लॉक है। 15 मिनट बाद कोशिश करें।" },
        { status: 423 }
      );
    }

    const otp = generateNumericOtp();
    await upsertOtpChallenge({
      phone,
      role: "buyer",
      otpHash: hashOtp(phone, otp),
      expiresAtIso: new Date(Date.now() + OTP_CONFIG.ttlMs).toISOString(),
    });

    let provider;
    let result;
    try {
      provider = getOtpProvider();
      result = await provider.sendOtp({ phone, otp, purpose: "buyer_login" });
      if (!result.sent) throw new Error("OTP provider did not confirm delivery.");
    } catch {
      await deleteOtpChallenge({ phone, role: "buyer" });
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

  if (body.action === "verify") {
    const cleanOtp = (body.otp || "").replace(/[^\d]/g, "").trim();
    if (cleanOtp.length !== OTP_CONFIG.digits) {
      return NextResponse.json({ error: "6 अंकों का सही OTP डालें।" }, { status: 400 });
    }

    const challenge = await getOtpChallenge(phone, "buyer");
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
      return NextResponse.json(
        { error: "OTP की समय-सीमा (5 मिनट) समाप्त हो गई। नया OTP मँगवाएँ।" },
        { status: 400 }
      );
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
        { error: `गलत OTP (${OTP_CONFIG.maxWrongAttempts - attemptRes.attempts} कोशिश बाकी)।` },
        { status: 401 }
      );
    }

    await deleteOtpChallenge({ id: challenge.id });
    const providedName = body.name ? sanitizeText(body.name, 80) : null;
    const buyer = await upsertBuyerByPhone({ phone, name: providedName });

    const token = createSessionToken({
      userId: buyer.id,
      email: phone,
      name: buyer.name || "ग्राहक",
      role: "buyer",
      buyerId: buyer.id,
    });

    const res = NextResponse.json({
      ok: true,
      buyer: {
        id: buyer.id,
        phone,
        name: buyer.name || "ग्राहक",
        consentAt: buyer.consentAt,
      },
    });
    res.cookies.set("dy_buyer_session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    });
    return res;
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
