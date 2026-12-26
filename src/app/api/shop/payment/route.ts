import { NextRequest, NextResponse } from "next/server";
import { findShopById, listPaymentSubmissions, createPaymentSubmissionRepo } from "@/lib/repo";
import { getAuthenticatedShopSession } from "@/lib/session";
import {
  SUBSCRIPTION_CONFIG,
  getPlatformUpiConfig,
  buildUpiPaymentLink,
  validateUtr,
  evaluateShopVisibility,
  isPaidUntilCurrent,
  pricingLine,
} from "@/lib/compliance";
import { getPrivateStorage } from "@/lib/storage";

export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });

  const shop = auth.shop;

  const upiConfig = getPlatformUpiConfig();
  const visibility = evaluateShopVisibility(shop);
  const submissions = await listPaymentSubmissions(shop.id);

  return NextResponse.json({
    planStatus: shop.planStatus || (shop.status === "active" ? "active" : "pending_verification"),
    verificationRejectionReason: shop.verificationRejectionReason || null,
    paidUntil: shop.paidUntil || null,
    freeTrialUntil:
      ((shop.onboardingChecklist || {}) as unknown as { freeTrialUntil?: string }).freeTrialUntil || null,
    pricingHi: pricingLine("hi"),
    visibility,
    monthlyFeeInr: upiConfig.monthlyFeeInr,
    gracePeriodDays: SUBSCRIPTION_CONFIG.gracePeriodDays,
    preExpiryReminderDays: SUBSCRIPTION_CONFIG.preExpiryReminderDays,
    upiId: upiConfig.upiId || null,
    upiQrUrl: upiConfig.upiQrUrl || null,
    upiPayLink: buildUpiPaymentLink({ shopId: shop.id }),
    submissions,
  });
}

export async function POST(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });

  const shop = auth.shop;

  // Strict rule: verify FIRST, pay ONLY after verification passes!
  const allowedToPay = ["verified_awaiting_payment", "active", "expired"].includes(
    shop.planStatus || ""
  );
  if (!allowedToPay) {
    return NextResponse.json(
      { error: "भुगतान केवल एडमिन सत्यापन पास होने के बाद ही किया जा सकता है।" },
      { status: 403 }
    );
  }

  const contentType = req.headers.get("content-type") || "";
  let utr = "";
  let screenshotPath: string | null = null;
  let screenshotMimeType: string | null = null;

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    utr = String(form.get("utr") || "").replace(/\s+/g, "").trim();
    const file = form.get("screenshot");
    if (file && file instanceof File && file.size > 0) {
      if (file.size > 5 * 1024 * 1024) {
        return NextResponse.json({ error: "स्क्रीनशॉट 5 MB से छोटा रखें।" }, { status: 400 });
      }
      const saved = await getPrivateStorage().save({
        namespace: `pay_${shop.id}`,
        originalFileName: file.name,
        bytes: new Uint8Array(await file.arrayBuffer()),
      });
      screenshotPath = saved.key;
      screenshotMimeType = saved.mimeType;
    }
  } else {
    const body = (await req.json()) as { utr?: string };
    utr = (body.utr || "").replace(/\s+/g, "").trim();
  }

  if (!validateUtr(utr)) {
    return NextResponse.json({ error: "सही 12 अंकों का UTR / ट्रांज़ैक्शन नंबर डालें।" }, { status: 400 });
  }

  const created = await createPaymentSubmissionRepo({
    shopId: shop.id,
    amountInr: SUBSCRIPTION_CONFIG.monthlyFeeInr,
    upiUtr: utr,
    screenshotPath,
    screenshotMimeType,
  });
  if (!created.ok) {
    if (screenshotPath) {
      await getPrivateStorage().remove(screenshotPath).catch(() => {});
    }
    return NextResponse.json(
      { error: "यह UTR नंबर पहले ही उपयोग हो चुका है। कृपया सही नया UTR डालें।" },
      { status: 409 }
    );
  }

  const staysLive = shop.planStatus === "active" && isPaidUntilCurrent(shop.paidUntil);
  return NextResponse.json({
    ok: true,
    submission: created.submission,
    planStatus: staysLive ? "active" : "payment_submitted",
    messageHi: staysLive
      ? "आपका भुगतान विवरण (UTR) मिल गया। दुकान लाइव रहेगी, जाँच के बाद अगला महीना जुड़ जाएगा।"
      : "आपका भुगतान विवरण (UTR) मिल गया। एडमिन जाँच के बाद दुकान लाइव हो जाएगी।",
  });
}
