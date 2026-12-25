import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  normalizeClientIp,
  normalizePhone,
  requireAdminSession,
  verifySessionToken,
  checkRateLimitDistributed,
} from "@/lib/security";
import {
  getAuthenticatedBuyerSession,
  getAuthenticatedShopSession,
  getAuthenticatedWholesalerSession,
} from "@/lib/session";
import {
  deleteBuyerDataDpdpRepo,
  deleteShopkeeperDataDpdpRepo,
  deleteWholesalerDataDpdpRepo,
  recordBuyerConsentRepo,
} from "@/lib/repo";

const consentSchema = z.object({
  action: z.literal("consent"),
  userType: z.enum(["buyer", "shopkeeper", "wholesaler"]),
  phone: z.string().optional(),
});

const deleteSchema = z.object({
  action: z.literal("delete"),
  userType: z.enum(["buyer", "shopkeeper", "wholesaler"]),
  identifier: z.string().min(3).max(80),
});

export async function POST(req: NextRequest) {
  const ip = normalizeClientIp(req.headers);
  const rl = await checkRateLimitDistributed(`privacy:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "बहुत अधिक अनुरोध — कृपया थोड़ी देर बाद प्रयास करें।" }, { status: 429 });
  }

  let raw: Record<string, unknown>;
  try {
    raw = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (raw?.action === "consent") {
    const parsed = consentSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    if (parsed.data.userType === "buyer") {
      try {
        const result = await recordBuyerConsentRepo(parsed.data.phone);
        return NextResponse.json({ ok: true, consentAt: result.consentAt, buyerId: result.buyerId });
      } catch {
        return NextResponse.json({ error: "Consent persistence failed" }, { status: 500 });
      }
    }
    return NextResponse.json({ ok: true, consentAt: new Date().toISOString() });
  }

  if (raw?.action === "delete") {
    const parsed = deleteSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    const id = parsed.data.identifier;
    const norm = normalizePhone(id);

    // Verify ownership: caller must be admin OR the authenticated owner of the target account
    try {
      const isAdmin = Boolean(requireAdminSession(req.cookies.get("dy_admin_session")?.value));
      if (!isAdmin) {
        if (parsed.data.userType === "buyer") {
          const buyerAuth = await getAuthenticatedBuyerSession(req);
          const tokenBuyer = verifySessionToken(req.cookies.get("dy_buyer_session")?.value);
          const buyerMatches =
            (buyerAuth && (buyerAuth.buyer.id === id || normalizePhone(buyerAuth.buyer.phone || "") === norm)) ||
            (tokenBuyer &&
              tokenBuyer.role === "buyer" &&
              (tokenBuyer.userId === id ||
                tokenBuyer.buyerId === id ||
                normalizePhone(tokenBuyer.email || "") === norm));
          if (!buyerMatches) {
            return NextResponse.json({ error: "डेटा हटाने के लिए लॉगिन और स्वामित्व सत्यापन ज़रूरी है।" }, { status: 401 });
          }
        } else if (parsed.data.userType === "shopkeeper") {
          const shopAuth = await getAuthenticatedShopSession(req);
          const shopMatches =
            shopAuth && (shopAuth.shop.id === id || normalizePhone(shopAuth.shop.phone) === norm);
          if (!shopMatches) {
            return NextResponse.json({ error: "डेटा हटाने के लिए दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
          }
        } else if (parsed.data.userType === "wholesaler") {
          const wsAuth = await getAuthenticatedWholesalerSession(req);
          const wsMatches =
            wsAuth && (wsAuth.wholesaler.id === id || normalizePhone(wsAuth.wholesaler.phone) === norm);
          if (!wsMatches) {
            return NextResponse.json({ error: "डेटा हटाने के लिए होलसेलर लॉगिन ज़रूरी है।" }, { status: 401 });
          }
        }
      }
    } catch {
      return NextResponse.json({ error: "सत्यापन के दौरान सर्वर त्रुटि।" }, { status: 500 });
    }

    try {
      if (parsed.data.userType === "buyer") {
        await deleteBuyerDataDpdpRepo(id);
      } else if (parsed.data.userType === "shopkeeper") {
        await deleteShopkeeperDataDpdpRepo(id);
      } else if (parsed.data.userType === "wholesaler") {
        await deleteWholesalerDataDpdpRepo(id);
      }
    } catch {
      return NextResponse.json(
        { error: "डेटाबेस से डेटा हटाने में समस्या आई — कृपया पुनः प्रयास करें।" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      messageHi: "DPDP नियम के अनुसार आपका डेटा हटा दिया गया है।",
      messageEn: "Your data has been deleted per DPDP Act requirements.",
    });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
