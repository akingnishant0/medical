import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { normalizePhone, verifySessionToken } from "@/lib/security";
import {
  OTP_CONFIG,
  generateNumericOtp,
  hashOtp,
  isAdminTestOtpEnabled,
  listAdminTestOtps,
  recordAdminTestOtp,
} from "@/lib/otp";
import { upsertOtpChallenge } from "@/lib/repo";

function requireAdmin(req: NextRequest) {
  const session = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
  if (!session || session.role !== "admin") return null;
  return session;
}

/**
 * Admin-only OTP test viewer & generator.
 * Never exposed on the public main site.
 */
export async function GET(req: NextRequest) {
  let session;
  try {
    session = requireAdmin(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdminTestOtpEnabled()) {
    return NextResponse.json(
      { error: "Admin Test OTP लाइव प्रोडक्शन पर बंद है।", enabled: false, entries: [] },
      { status: 403 }
    );
  }

  return NextResponse.json({
    enabled: true,
    provider: (process.env.OTP_PROVIDER || "mock").toLowerCase(),
    entries: listAdminTestOtps(),
  });
}

const generateSchema = z.object({
  phone: z.string().min(10).max(16),
  role: z.enum(["shopkeeper", "wholesaler", "buyer"]).default("shopkeeper"),
});

export async function POST(req: NextRequest) {
  let session;
  try {
    session = requireAdmin(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdminTestOtpEnabled()) {
    return NextResponse.json(
      { error: "प्रोडक्शन में ENABLE_ADMIN_TEST_OTP=true सेट नहीं है।" },
      { status: 403 }
    );
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

  const parsed = generateSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "सही 10 अंकों का मोबाइल नंबर डालें।" }, { status: 400 });
  }

  const phone = normalizePhone(parsed.data.phone);
  const otp = generateNumericOtp();
  const expiresAtIso = new Date(Date.now() + OTP_CONFIG.ttlMs).toISOString();

  await upsertOtpChallenge({
    phone,
    role: parsed.data.role,
    otpHash: hashOtp(phone, otp),
    expiresAtIso,
  });

  recordAdminTestOtp({
    phone,
    purpose: `${parsed.data.role}_admin_test`,
    otp,
  });

  return NextResponse.json({
    ok: true,
    phone,
    role: parsed.data.role,
    otp,
    expiresAt: expiresAtIso,
  });
}
