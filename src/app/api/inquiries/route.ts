import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createShopInquiryRepo, findShopById } from "@/lib/repo";
import { checkRateLimit, normalizePhone } from "@/lib/security";
import { getCategoryConfig } from "@/config/categories";
import { getFeatureFlags } from "@/lib/features";

const inquirySchema = z.object({
  shopId: z.string().min(1),
  kind: z.enum(["callback", "appointment", "admission", "membership", "booking", "general"]).default("general"),
  contactName: z.string().trim().min(2).max(80),
  contactPhone: z.string().trim().min(10).max(20),
  preferredTime: z.string().trim().max(80).optional(),
  note: z.string().trim().max(200).optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  const parsed = inquirySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "कृपया नाम, सही फ़ोन नंबर और विवरण (अधिकतम 200 अक्षर) भरें।" },
      { status: 400 }
    );
  }

  const ip = (req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown")
    .split(",")[0]
    .trim();
  const phone = normalizePhone(parsed.data.contactPhone);

  const ipAllowed = checkRateLimit(`inquiry:ip:${ip}`, 15, 15 * 60 * 1000);
  if (!ipAllowed.allowed) {
    return NextResponse.json(
      { error: "बहुत अधिक अनुरोध भेजे गए हैं। कृपया 15 मिनट बाद प्रयास करें।" },
      { status: 429 }
    );
  }

  const phoneAllowed = checkRateLimit(`inquiry:phone:${phone}`, 5, 15 * 60 * 1000);
  if (!phoneAllowed.allowed) {
    return NextResponse.json(
      { error: "इस नंबर से थोड़ी देर पहले पूछताछ भेजी जा चुकी है। कृपया कुछ देर प्रतीक्षा करें।" },
      { status: 429 }
    );
  }

  const shop = await findShopById(parsed.data.shopId);
  if (!shop || shop.status === "deleted") {
    return NextResponse.json({ error: "दुकान नहीं मिली।" }, { status: 404 });
  }

  const cfg = getCategoryConfig(shop.categoryId || shop.category, shop.name);
  const flags = getFeatureFlags();
  const requestedKind = parsed.data.kind || cfg.inquiryKind || "general";

  const allowedKindsByCategory: Record<string, string[]> = {
    health: ["appointment", "callback", "general"],
    school: ["admission", "callback", "general"],
    college_coaching: ["admission", "callback", "general"],
    gym: ["membership", "callback", "general"],
    restaurant: ["booking", "callback", "general"],
    service: ["booking", "callback", "general"],
    salon: ["appointment", "booking", "callback", "general"],
    ambulance: ["callback", "general"],
  };
  const allowed = allowedKindsByCategory[cfg.id] || ["callback", "general"];
  if (!allowed.includes(requestedKind)) {
    return NextResponse.json(
      { error: "इस दुकान की श्रेणी के लिए यह पूछताछ प्रकार अनुमत नहीं है।" },
      { status: 403 }
    );
  }

  if (requestedKind === "appointment" && cfg.id === "health" && !flags.FEATURE_HEALTH_APPOINTMENTS) {
    return NextResponse.json(
      { error: "अपॉइंटमेंट पूछताछ अभी चालू नहीं है। कृपया सीधे कॉल करें।" },
      { status: 403 }
    );
  }

  if (requestedKind === "admission") {
    return NextResponse.json(
      { error: "यह पूछताछ इस ऐप में उपलब्ध नहीं है। कृपया सीधे कॉल करें।" },
      { status: 403 }
    );
  }

  const inquiry = await createShopInquiryRepo({
    shopId: shop.id,
    kind: requestedKind,
    contactName: parsed.data.contactName,
    contactPhone: phone,
    preferredTime: parsed.data.preferredTime || null,
    note: parsed.data.note || null,
  });

  return NextResponse.json({ ok: true, inquiry: { id: inquiry.id, kind: inquiry.kind, createdAt: inquiry.createdAt } }, { status: 201 });
}
