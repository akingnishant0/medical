import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore, saveStore, makeId } from "@/lib/store";
import {
  normalizePhone,
  requireAdminSession,
  verifySessionToken,
} from "@/lib/security";
import {
  getAuthenticatedBuyerSession,
  getAuthenticatedShopSession,
  getAuthenticatedWholesalerSession,
} from "@/lib/session";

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
  let raw: Record<string, unknown>;
  try {
    raw = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const state = getStore();
  const now = new Date().toISOString();

  if (raw?.action === "consent") {
    const parsed = consentSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    if (parsed.data.userType === "buyer") {
      const buyer = {
        id: makeId("buyer"),
        phone: parsed.data.phone ? normalizePhone(parsed.data.phone) : null,
        consentAt: now,
        createdAt: now,
      };
      state.buyers.push(buyer);
      saveStore(state);
      return NextResponse.json({ ok: true, consentAt: now, buyerId: buyer.id });
    }
    return NextResponse.json({ ok: true, consentAt: now });
  }

  if (raw?.action === "delete") {
    const parsed = deleteSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    const id = parsed.data.identifier;
    const norm = normalizePhone(id);

    // Verify ownership: caller must be admin OR the authenticated owner of the target account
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

    if (parsed.data.userType === "buyer") {
      state.buyers = state.buyers.filter((b) => b.id !== id && (!norm || b.phone !== norm));
      state.searchLogs = state.searchLogs.filter((l) => l.buyerId !== id);
      state.couponClaims = state.couponClaims.filter((c) => c.buyerId !== id);
      if (norm) {
        state.serviceRequests = (state.serviceRequests || []).filter(
          (sr) => sr.customerPhone !== norm
        );
        state.customerListOrders = (state.customerListOrders || []).filter(
          (lo) => lo.buyerPhone !== norm && lo.buyerId !== id
        );
      } else {
        state.customerListOrders = (state.customerListOrders || []).filter(
          (lo) => lo.buyerId !== id
        );
      }
    } else if (parsed.data.userType === "shopkeeper") {
      const shop = state.shops.find((s) => s.id === id || normalizePhone(s.phone) === norm);
      if (shop) {
        shop.status = "deleted";
        shop.planStatus = "expired";
        shop.consentAt = null;
        shop.pharmacistPhotoPath = null;
        state.shopStock = state.shopStock.filter((st) => st.shopId !== shop.id);
        state.bills = state.bills.filter((b) => b.shopId !== shop.id);
        state.khataEntries = state.khataEntries.filter((k) => k.shopId !== shop.id);
        state.shopDocuments = (state.shopDocuments || []).filter((d) => d.shopId !== shop.id);
        state.paymentSubmissions = (state.paymentSubmissions || []).filter((p) => p.shopId !== shop.id);
        state.catalogSubmissions = (state.catalogSubmissions || []).filter((c) => c.shopId !== shop.id);
        state.otpChallenges = (state.otpChallenges || []).filter((o) => o.phone !== normalizePhone(shop.phone));
        state.customerListOrders = (state.customerListOrders || []).filter((lo) => lo.shopId !== shop.id);
      }
    } else if (parsed.data.userType === "wholesaler") {
      const ws = state.wholesalers.find((w) => w.id === id || normalizePhone(w.phone) === norm);
      if (ws) {
        ws.consentAt = null;
        state.wholesaleRates = state.wholesaleRates.filter((r) => r.wholesalerId !== ws.id);
        state.otpChallenges = (state.otpChallenges || []).filter((o) => o.phone !== normalizePhone(ws.phone));
      }
    }

    state.deletionRequests.push({
      id: makeId("del"),
      userType: parsed.data.userType,
      identifier: id,
      status: "completed",
      createdAt: now,
    });
    saveStore(state);
    return NextResponse.json({
      ok: true,
      messageHi: "DPDP नियम के अनुसार आपका डेटा हटा दिया गया है।",
      messageEn: "Your data has been deleted per DPDP Act requirements.",
    });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
