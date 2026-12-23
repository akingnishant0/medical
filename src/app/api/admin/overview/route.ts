import { NextRequest, NextResponse } from "next/server";
import { getDataBackend } from "@/db";
import { listCatalogItems, listShops, listWholesalersRepo } from "@/lib/repo";
import { getStore, computeShopFreshnessScore, getFreshWholesaleRates } from "@/lib/store";
import { requireAdminSession } from "@/lib/security";
import { resolveCategoryId } from "@/config/categories";
import { getFeatureFlags } from "@/lib/features";

export async function GET(req: NextRequest) {
  const session = requireAdminSession(req.cookies.get("dy_admin_session")?.value);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [repoShops, repoCatalog, repoWholesalers] = await Promise.all([
    listShops(),
    listCatalogItems(),
    listWholesalersRepo(),
  ]);
  const state = getDataBackend() === "supabase" ? null : getStore();
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);

  const activeShops = repoShops.filter((s) => s.status !== "deleted");
  const shopsUpdatedToday = activeShops.filter(
    (s) => new Date(s.updatedAt).getTime() >= startOfToday.getTime()
  ).length;

  const totalChecks = state ? state.fieldStockChecks.length : 0;
  const confirmedChecks = state ? state.fieldStockChecks.filter((c) => c.wasCorrect).length : 0;
  const stockAccuracyPct = totalChecks > 0 ? Math.round((confirmedChecks / totalChecks) * 100) : 0;

  // Repeat buyers (buyers with >= 2 search logs)
  const buyerSearchCounts = new Map<string, number>();
  (state?.searchLogs || []).forEach((l) => {
    if (l.buyerId) buyerSearchCounts.set(l.buyerId, (buyerSearchCounts.get(l.buyerId) || 0) + 1);
  });
  const repeatBuyers = Array.from(buyerSearchCounts.values()).filter((c) => c >= 2).length;

  // Coupon claims & redemptions by area
  const couponReportByArea = new Map<string, { area: string; claims: number; redemptions: number }>();
  (state?.couponClaims || []).forEach((cl) => {
    const key = cl.areaCell || "unknown";
    const row = couponReportByArea.get(key) || { area: key, claims: 0, redemptions: 0 };
    row.claims += 1;
    couponReportByArea.set(key, row);
  });
  (state?.couponRedemptions || []).forEach((r) => {
    const shop = activeShops.find((s) => s.id === r.shopId);
    const key = (shop?.area || "unknown").toLowerCase().replace(/\s+/g, "-");
    const row = couponReportByArea.get(key) || { area: key, claims: 0, redemptions: 0 };
    row.redemptions += 1;
    couponReportByArea.set(key, row);
  });

  const freshRates = state ? getFreshWholesaleRates(state) : [];

  return NextResponse.json({
    role: session.role,
    kpis: {
      totalShops: activeShops.length,
      shopsUpdatedToday,
      stockAccuracyPct,
      confirmedChecks,
      totalChecks,
      repeatBuyers,
      wholesaleOrdersCount: state ? state.wholesaleOrders.length : 0,
      catalogItemsCount: repoCatalog.length,
      freshWholesaleRatesCount: freshRates.length,
      staleHiddenRatesCount: state ? state.wholesaleRates.length - freshRates.length : 0,
    },
    shops: activeShops.map((s) => ({
      ...s,
      categoryId: s.categoryId || resolveCategoryId(s.category, s.name),
      freshnessScore: state ? computeShopFreshnessScore(state, s.id) : 0,
    })),
    featureFlags: getFeatureFlags(),
    wholesalers: repoWholesalers.map((w) => ({
      id: w.id,
      name: w.name,
      phone: w.phone,
      email: w.email ?? null,
      area: w.area,
      location: w.location,
      categories: w.categories,
      minOrder: w.minOrder,
      delivers: w.delivers,
      consentAt: w.consentAt ?? null,
      createdAt: w.createdAt,
    })),
    wholesaleRates: (state?.wholesaleRates || []).map((r) => ({
      ...r,
      itemName: repoCatalog.find((c) => c.id === r.catalogItemId)?.nameHi || r.catalogItemId,
      wholesalerName: repoWholesalers.find((w) => w.id === r.wholesalerId)?.name || r.wholesalerId,
      isFresh: freshRates.some((f) => f.id === r.id),
    })),
    wholesaleOrders: (state?.wholesaleOrders || []).map((o) => ({
      ...o,
      shopName: activeShops.find((s) => s.id === o.shopId)?.name || o.shopId,
      wholesalerName: repoWholesalers.find((w) => w.id === o.wholesalerId)?.name || o.wholesalerId,
    })),
    adCampaigns: state?.adCampaigns || [],
    coupons: (state?.coupons || []).map((c) => ({
      ...c,
      claims: (state?.couponClaims || []).filter((cl) => cl.couponId === c.id).length,
      redemptions: (state?.couponRedemptions || []).filter((r) => r.couponId === c.id).length,
    })),
    couponReportByArea: Array.from(couponReportByArea.values()),
    assistantConfig: state?.assistantConfig || {
      key: "default",
      personaPrompt: "",
      defaultCheckinTime: "09:00",
      updatedAt: new Date().toISOString(),
    },
    fieldAgents: (state?.adminUsers || [])
      .filter((u) => u.role === "field_agent")
      .map((u) => ({ id: u.id, name: u.name, email: u.email })),
  });
}
