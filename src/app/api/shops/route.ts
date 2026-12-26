import { NextRequest, NextResponse } from "next/server";
import { getDataBackend, getPool } from "@/db";
import {
  listShops,
  listShopStock,
  listWholesalersRepo,
} from "@/lib/repo";
import { getStore } from "@/lib/store";
import { haversineKm, isOpenNow, parseValidCoords, resolveAreaOrPincode } from "@/lib/geo";
import { evaluateShopVisibility } from "@/lib/compliance";
import { isWholesalerPubliclyVisible } from "@/lib/wholesaler-compliance";
import { resolveCategoryId, sanitizePublicProfile, stripPrivateFields } from "@/config/categories";
import { getFeatureFlags } from "@/lib/features";
import { countByCategory, parseRadiusKm, withinRadius } from "@/lib/search-radius";

export async function GET(req: NextRequest) {
  const category = req.nextUrl.searchParams.get("category") || "";
  const pincodeParam = req.nextUrl.searchParams.get("pincode")?.trim() || "";
  const areaParam = req.nextUrl.searchParams.get("area")?.trim() || "";
  const districtParam = req.nextUrl.searchParams.get("district")?.trim() || "";
  const latParam = req.nextUrl.searchParams.get("lat");
  const lngParam = req.nextUrl.searchParams.get("lng");

  const validCoords = parseValidCoords(latParam, lngParam);
  const hasCoords = validCoords !== null;
  const fallbackQuery = pincodeParam || areaParam || districtParam;

  // The distance filter applies only when we know where the buyer is (valid coords, PIN, area, or district);
  // otherwise distances are from the UP-first default centre and would hide shops.
  const requestedRadius = parseRadiusKm(req.nextUrl.searchParams.get("radiusKm"));
  const radiusKm = hasCoords || Boolean(fallbackQuery) ? requestedRadius : null;

  const resolved = resolveAreaOrPincode(fallbackQuery);
  const origin = validCoords ?? resolved.point;

  const [allShops, allStock, allWholesalers] = await Promise.all([
    listShops(),
    listShopStock(),
    listWholesalersRepo().catch(() => []),
  ]);
  const isSupa = getDataBackend() === "supabase";
  const demoCoupons = isSupa ? [] : getStore().coupons;

  // Batch-load verified-doc flags & review summaries in 2 queries total (eliminates N+1 pool exhaustion).
  let verifiedShopIds = new Set<string>();
  const reviewMap = new Map<string, { rating: number | null; reviewsCount: number }>();
  if (isSupa) {
    try {
      const pool = getPool();
      const [docRes, revRes] = await Promise.all([
        pool.query<{ shop_id: string }>(
          `SELECT DISTINCT shop_id FROM public.shop_document WHERE verified_at IS NOT NULL`
        ),
        pool.query<{ shop_id: string; avg_rating: string; cnt: number }>(
          `SELECT shop_id, ROUND(AVG(rating)::numeric, 1) AS avg_rating, COUNT(*)::int AS cnt FROM public.shop_review GROUP BY shop_id`
        ),
      ]);
      verifiedShopIds = new Set(docRes.rows.map((r) => r.shop_id));
      for (const r of revRes.rows) {
        reviewMap.set(r.shop_id, {
          rating: Number.isFinite(Number(r.avg_rating)) ? Number(r.avg_rating) : null,
          reviewsCount: Number(r.cnt) || 0,
        });
      }
    } catch {
      // Non-fatal: continue with empty verified/review maps
    }
  } else {
    const st = getStore();
    verifiedShopIds = new Set((st.shopDocuments || []).filter((d) => Boolean(d.verifiedAt)).map((d) => d.shopId));
    const grouped = new Map<string, number[]>();
    for (const r of st.shopReviews || []) {
      const arr = grouped.get(r.shopId) || [];
      arr.push(r.rating);
      grouped.set(r.shopId, arr);
    }
    for (const [sid, ratings] of grouped.entries()) {
      const avg = Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1));
      reviewMap.set(sid, { rating: avg, reviewsCount: ratings.length });
    }
  }

  const nowMs = Date.now();
  const h48 = 48 * 60 * 60 * 1000;
  const freshStockShopIds = new Set(
    allStock
      .filter((st) => nowMs - new Date(st.updatedAt).getTime() <= h48)
      .map((st) => st.shopId)
  );
  const flags = getFeatureFlags();

  // Privacy & subscription gating: active/grace shops + unclaimed OSM directory listings (ranked after paid/verified)
  const visibleShops = allShops.filter(
    (s) => evaluateShopVisibility(s).publiclyVisible || (s.source === "osm" && s.status === "unclaimed")
  );

  const shops = visibleShops
    .filter((s) => (!category || category === "all" ? true : s.category.toLowerCase().includes(category.toLowerCase())))
    .map((s) => {
      const distanceKm = Number(haversineKm(origin, s.location).toFixed(2));
      const coupons = demoCoupons.filter((c) => c.active && c.shopId === s.id);
      const isUnclaimed = s.status === "unclaimed";
      const claimed = !isUnclaimed && Boolean(s.email || s.passwordHash);
      const categoryId = s.categoryId || resolveCategoryId(s.category, s.name);
      const hasAdminVerifiedDoc = !isUnclaimed && verifiedShopIds.has(s.id);
      const reviewSummary = !isUnclaimed ? reviewMap.get(s.id) || { rating: null, reviewsCount: 0 } : { rating: null, reviewsCount: 0 };
      const sp =
        (s.profile as { serviceProfile?: { experienceYears?: string } } | undefined)?.serviceProfile ||
        (s.onboardingChecklist as unknown as { serviceProfile?: { experienceYears?: string } } | undefined)
          ?.serviceProfile;
      return {
        id: s.id,
        slug: s.slug || s.id,
        name: s.name,
        category: s.category,
        categoryId,
        address: s.address,
        area: s.area,
        pincode: s.pincode,
        phone: claimed ? s.phone : "",
        location: s.location,
        openingHours: s.openingHours,
        openNow: isOpenNow(s.openingHours),
        homeDelivery: s.homeDelivery,
        deliveryRadiusKm: s.deliveryRadiusKm,
        distanceKm,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        hasFreshStock: freshStockShopIds.has(s.id),
        couponsCount: coupons.length,
        coupons,
        claimed,
        unclaimed: isUnclaimed,
        verified: claimed && hasAdminVerifiedDoc,
        experienceYears: sp?.experienceYears || null,
        rating: reviewSummary.rating,
        reviewsCount: reviewSummary.reviewsCount,
        profile: sanitizePublicProfile(categoryId, s.profile || {}, [], { ...flags }),
        liveStatus: stripPrivateFields(categoryId, s.liveStatus || {}),
      };
    })
    .sort((a, b) => {
    if (a.unclaimed !== b.unclaimed) return a.unclaimed ? 1 : -1;
    if (a.verified !== b.verified) return b.verified ? 1 : -1;
    const bucketA = Math.floor((a.distanceKm || 0) / 2);
    const bucketB = Math.floor((b.distanceKm || 0) / 2);
    if (bucketA !== bucketB) return bucketA - bucketB;
    const createdDiff = Date.parse(b.createdAt || b.updatedAt) - Date.parse(a.createdAt || a.updatedAt);
    if (Number.isFinite(createdDiff) && createdDiff !== 0) return createdDiff;
    return a.distanceKm - b.distanceKm;
  });

  const wholesalerCards = allWholesalers
    .filter((w) => isWholesalerPubliclyVisible(w))
    .filter((w) => {
      if (!category || category === "all") return true;
      const q = category.toLowerCase();
      if (q.includes("wholesal") || q.includes("थोक") || q.includes("distribut")) return true;
      return (w.categories || []).some((c) => c.toLowerCase().includes(q));
    })
    .map((w) => ({
      id: w.id,
      slug: w.id,
      href: `/w/${w.id}`,
      isWholesaler: true,
      name: w.name,
      category: `थोक विक्रेता • ${(w.categories || ["Kirana"]).join(", ")}`,
      categoryId: "wholesaler",
      address: w.area,
      area: w.area,
      pincode: "",
      phone: w.phone,
      location: w.location,
      openingHours: "09:00-21:00",
      openNow: isOpenNow("09:00-21:00"),
      homeDelivery: w.delivers,
      deliveryRadiusKm: 0,
      distanceKm: Number(haversineKm(origin, w.location).toFixed(2)),
      updatedAt: w.createdAt,
      createdAt: w.createdAt,
      hasFreshStock: false,
      couponsCount: 0,
      coupons: [],
      claimed: true,
      unclaimed: false,
      verified: false,
      experienceYears: null,
      rating: null,
      reviewsCount: 0,
      profile: {},
      liveStatus: {},
    }));

  const allNearby = [...shops, ...wholesalerCards].sort((a, b) => {
    if (a.unclaimed !== b.unclaimed) return a.unclaimed ? 1 : -1;
    if (a.verified !== b.verified) return b.verified ? 1 : -1;
    const bucketA = Math.floor((a.distanceKm || 0) / 2);
    const bucketB = Math.floor((b.distanceKm || 0) / 2);
    if (bucketA !== bucketB) return bucketA - bucketB;
    const createdDiff = Date.parse(b.createdAt || b.updatedAt) - Date.parse(a.createdAt || a.updatedAt);
    if (Number.isFinite(createdDiff) && createdDiff !== 0) return createdDiff;
    return a.distanceKm - b.distanceKm;
  });
  const inRadius = allNearby.filter((s) => withinRadius(s.distanceKm, radiusKm));
  const combinedShops = inRadius.slice(0, 300);

  const categories = Array.from(new Set(visibleShops.map((s) => s.category)));

  return NextResponse.json({
    area: resolved,
    shops: combinedShops,
    categories,
    radius: {
      km: radiusKm,
      applied: radiusKm !== null,
      total: inRadius.length,
      outside: allNearby.length - inRadius.length,
      byCategory: countByCategory(inRadius),
    },
  });
}
