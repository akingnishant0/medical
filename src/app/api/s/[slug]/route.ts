import { NextRequest, NextResponse } from "next/server";
import {
  findShopBySlugOrId,
  getShopReviewSummaryRepo,
  listCatalogItems,
  listShopDocumentsRepo,
  listShops,
  listShopStock,
  listVisibleShopReviewsRepo,
} from "@/lib/repo";
import { getPermanentQrUrl, getStore } from "@/lib/store";
import { getPublicDocumentsForShop } from "@/lib/documents";
import { COMPLIANCE_CONFIG, isMedicalShopCategory } from "@/config/compliance";
import { getBusinessProfile, type ShopServiceProfile } from "@/config/business-profiles";
import { resolveCategoryId, sanitizePublicProfile, stripPrivateFields } from "@/config/categories";
import { getFeatureFlags } from "@/lib/features";
import { evaluateShopVisibility, COMPLIANCE_RULES } from "@/lib/compliance";
import { isOpenNow } from "@/lib/geo";
import { formatRelativeTime } from "@/lib/search";
import { getAuthenticatedShopSession } from "@/lib/session";
import { getPrivateStorage } from "@/lib/storage";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const hostParam = req.nextUrl.searchParams.get("host");

  let shop = null;
  if (slug === "__domain__" && hostParam) {
    const cleanHost = hostParam.toLowerCase().replace(/^www\./, "");
    const allShops = await listShops();
    shop =
      allShops.find(
        (s) => s.domainStatus === "verified" && (s.customDomain || "").toLowerCase() === cleanHost
      ) || null;
  } else {
    shop = await findShopBySlugOrId(slug);
  }

  if (!shop || shop.status === "deleted") {
    return NextResponse.json({ error: "दुकान नहीं मिली।" }, { status: 404 });
  }

  let isOwner = false;
  try {
    const ownerAuth = await getAuthenticatedShopSession(req);
    isOwner = Boolean(ownerAuth && ownerAuth.shop.id === shop.id);
  } catch {
    isOwner = false;
  }

  const visibility = evaluateShopVisibility(shop);
  if (!visibility.publiclyVisible && !isOwner) {
    return NextResponse.json(
      {
        unavailable: true,
        messageHi: visibility.unavailableReasonHi || "यह दुकान अभी उपलब्ध नहीं है।",
        shop: {
          id: shop.id,
          slug: shop.slug || shop.id,
          name: shop.name,
          category: shop.category,
          area: shop.area,
        },
      },
      { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  const canonicalSlug = shop.slug || shop.id;
  const nowMs = Date.now();
  const h48 = 48 * 60 * 60 * 1000;

  const [stockRows, catalogItems, allShopDocs, reviewSummary, visibleReviews] = await Promise.all([
    listShopStock(shop.id),
    listCatalogItems(),
    listShopDocumentsRepo(shop.id),
    getShopReviewSummaryRepo(shop.id),
    listVisibleShopReviewsRepo(shop.id),
  ]);

  const availableItems = stockRows
    .filter((st) => st.quantity === null || st.quantity > 0)
    .map((st) => {
      const cat = catalogItems.find((c) => c.id === st.catalogItemId);
      if (!cat) return null;
      const rel = formatRelativeTime(st.updatedAt);
      return {
        catalogItemId: cat.id,
        nameHi: cat.nameHi,
        nameEn: cat.nameEn,
        size: `${cat.sizeValue} ${cat.sizeUnit}`,
        category: cat.category,
        price: st.price,
        mrp: cat.mrp,
        inStock: true,
        maybeAvailable: nowMs - new Date(st.updatedAt).getTime() > h48,
        updatedAt: st.updatedAt,
        lastUpdatedHi: rel.hi,
        lastUpdatedEn: rel.en,
      };
    })
    .filter(Boolean);

  // Privacy enforced: only public + NON-sensitive docs (Aadhaar/PAN strictly excluded!)
  const publicDocuments = getPublicDocumentsForShop(allShopDocs);

  // Medical shop config-driven compliance section
  const isMedical = isMedicalShopCategory(shop.category);
  const latestStockIso =
    stockRows.length > 0
      ? new Date(Math.max(...stockRows.map((s) => new Date(s.updatedAt).getTime()))).toISOString()
      : shop.updatedAt;
  const daysSinceStockUpdate = Math.max(
    0,
    Math.floor((nowMs - new Date(latestStockIso).getTime()) / (1000 * 60 * 60 * 24))
  );
  let pharmacistPhotoUrl: string | null = null;
  if (shop.pharmacistPhotoPath && (visibility.publiclyVisible || isOwner)) {
    const storage = getPrivateStorage();
    if (storage.name === "supabase" && visibility.publiclyVisible) {
      pharmacistPhotoUrl = await storage.createSignedUrl(shop.pharmacistPhotoPath, 120);
    } else {
      pharmacistPhotoUrl = `/api/documents/${encodeURIComponent(shop.id)}_pharmacist/file`;
    }
  }

  const medicalInfo = isMedical
    ? {
        enabled: true,
        pharmacyType: shop.pharmacyType || "retail",
        licenceHolderName: shop.licenceHolderName || shop.ownerName,
        pharmacistName: shop.pharmacistName || null,
        pharmacistRegNo: shop.pharmacistRegNo || null,
        pharmacistPhotoUrl,
        allowOnlineMedicineOrdering: COMPLIANCE_RULES.upFsdaMedical.allowOnlineMedicineOrdering,
        hospitalPriceList:
          shop.pharmacyType === "hospital" ? shop.hospitalPriceList || [] : null,
        lastStockUpdatedAt: latestStockIso,
        lastStockUpdatedLabel: formatRelativeTime(latestStockIso),
        daysSinceStockUpdate,
        weeklyUpdateDue: daysSinceStockUpdate >= COMPLIANCE_CONFIG.medicalRules.weeklyStockMaxAgeDays,
        weeklyStockMaxAgeDays: COMPLIANCE_CONFIG.medicalRules.weeklyStockMaxAgeDays,
        requiredFields: COMPLIANCE_CONFIG.medicalRules.requiredFields,
      }
    : null;

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;

  const profile = getBusinessProfile(shop.category);
  const categoryId = shop.categoryId || resolveCategoryId(shop.category, shop.name);
  const flags = getFeatureFlags();
  const verifiedDocTypes = allShopDocs.filter((d) => Boolean(d.verifiedAt)).map((d) => d.docType);
  const rawServiceProfile =
    (shop.profile as { serviceProfile?: ShopServiceProfile } | undefined)?.serviceProfile ||
    (shop.onboardingChecklist as unknown as { serviceProfile?: ShopServiceProfile })?.serviceProfile ||
    null;
  const serviceProfile = rawServiceProfile
    ? stripPrivateFields(categoryId, rawServiceProfile as unknown as Record<string, unknown>)
    : null;
  const publicProfile = sanitizePublicProfile(categoryId, shop.profile || {}, verifiedDocTypes, {
    ...flags,
  });
  const publicLiveStatus = stripPrivateFields(categoryId, shop.liveStatus || {});
  const uiTheme =
    ((shop.onboardingChecklist as unknown as { uiTheme?: string })?.uiTheme as string) ||
    profile.defaultTheme;

  return NextResponse.json(
    {
      isOwner,
      isOwnerPreview: isOwner && !visibility.publiclyVisible,
      previewMessageHi:
        isOwner && !visibility.publiclyVisible
          ? visibility.unavailableReasonHi || "प्रिव्यू मोड: एडमिन सत्यापन के बाद यह पेज ग्राहकों के लिए लाइव होगा।"
          : null,
      shop: {
        id: shop.id,
        slug: canonicalSlug,
        name: shop.name,
        category: shop.category,
        categoryId,
        status: shop.status,
        planStatus: shop.planStatus,
        address: shop.address,
        area: shop.area,
        pincode: shop.pincode,
        phone: shop.phone,
        location: shop.location,
        openingHours: shop.openingHours,
        openNow: isOpenNow(shop.openingHours),
        homeDelivery: shop.homeDelivery,
        deliveryRadiusKm: shop.deliveryRadiusKm,
        customDomain: shop.domainStatus === "verified" ? shop.customDomain : null,
        permanentQrUrl: getPermanentQrUrl(shop.id, baseUrl),
        uiTheme,
        serviceProfile,
        profile: publicProfile,
        liveStatus: publicLiveStatus,
        liveStatusUpdatedAt: shop.liveStatusUpdatedAt || null,
        verifiedBadges: verifiedDocTypes,
        rating: reviewSummary.rating,
        reviewsCount: reviewSummary.reviewsCount,
        updatedAt: shop.updatedAt,
      },
      featureFlags: flags,
      availableItems,
      documents: publicDocuments,
      reviews: visibleReviews,
      medicalInfo,
    },
    { headers: { "Content-Type": "application/json; charset=utf-8" } }
  );
}
