import { and, eq, gte, lte, sql } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { adCampaign, adSlot, searchLog } from "@/db/schema";
import { listCatalogItems, listShops, listShopStock } from "./repo";
import { getStore, saveStore, makeId } from "./store";
import { parseShoppingList } from "./ai";
import { haversineKm, toCoarseAreaCell, isOpenNow } from "./geo";
import { evaluateShopVisibility } from "./compliance";
import type { AdCampaign, GeoPoint, ParsedShoppingItem } from "./types";

export interface ShopMatchSummary {
  shopId: string;
  name: string;
  area: string;
  address: string;
  phone: string;
  distanceKm: number;
  openNow: boolean;
  homeDelivery: boolean;
  deliveryRadiusKm: number;
  matchedItemIds: string[];
  missingItemIds: string[];
  staleItemIds: string[]; // >48h old => "शायद उपलब्ध"
  estimatedTotal: number | null;
}

export interface PerItemAvailability {
  parsed: ParsedShoppingItem;
  shops: Array<{
    shopId: string;
    shopName: string;
    distanceKm: number;
    homeDelivery: boolean;
    price: number | null;
    inStock: boolean;
    maybeAvailable: boolean; // >48h stale stock
    quantityKnown: boolean;
    updatedAt: string;
    lastUpdatedLabelHi: string;
    lastUpdatedLabelEn: string;
  }>;
}

export interface BuyerSearchResult {
  areaLabel: string;
  parsedItems: ParsedShoppingItem[];
  singleShop: ShopMatchSummary | null;
  bestCombo: ShopMatchSummary[];
  perItem: PerItemAvailability[];
  sponsoredAds: Array<AdCampaign & { label: string }>;
}

const HOURS_48_MS = 48 * 60 * 60 * 1000;

export function formatRelativeTime(iso: string): { hi: string; en: string } {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return { hi: `${Math.max(1, mins)} मिनट पहले`, en: `${Math.max(1, mins)} min ago` };
  const hrs = Math.floor(mins / 60);
  if (hrs < 48) return { hi: `${hrs} घंटे पहले`, en: `${hrs}h ago` };
  const days = Math.floor(hrs / 24);
  return { hi: `${days} दिन पहले`, en: `${days}d ago` };
}

export async function runBuyerListSearch(params: {
  rawList: string;
  location: GeoPoint;
  areaLabel: string;
  buyerId?: string | null;
  recordLog?: boolean;
  /** Only shops within this many km (null/undefined = any distance). */
  radiusKm?: number | null;
}): Promise<BuyerSearchResult> {
  const [catalogItems, allShops, allStock] = await Promise.all([
    listCatalogItems(),
    listShops(),
    listShopStock(),
  ]);
  const isSupa = getDataBackend() === "supabase";
  const state = isSupa ? null : getStore();
  const parsedItems = await parseShoppingList(params.rawList, catalogItems);
  const catalogIds = Array.from(
    new Set(parsedItems.map((p) => p.catalogItemId).filter(Boolean) as string[])
  );

  const radius = params.radiusKm ?? null;
  const activeShops = allShops.filter(
    (s) =>
      evaluateShopVisibility(s).publiclyVisible &&
      (radius === null || haversineKm(params.location, s.location) <= radius)
  );
  const nowMs = Date.now();

  const shopMatches: ShopMatchSummary[] = activeShops
    .map((shop) => {
      const distanceKm = Number(haversineKm(params.location, shop.location).toFixed(2));
      const matchedItemIds: string[] = [];
      const missingItemIds: string[] = [];
      const staleItemIds: string[] = [];
      let estimatedTotal = 0;
      let hasAnyPrice = false;

      for (const p of parsedItems) {
        if (!p.catalogItemId) continue;
        const stock = allStock.find(
          (st) => st.shopId === shop.id && st.catalogItemId === p.catalogItemId
        );
        const available = stock && (stock.quantity === null || stock.quantity > 0);
        if (available) {
          matchedItemIds.push(p.catalogItemId);
          const isStale = nowMs - new Date(stock.updatedAt).getTime() > HOURS_48_MS;
          if (isStale) staleItemIds.push(p.catalogItemId);
          if (stock.price !== null) {
            estimatedTotal += stock.price * p.quantity;
            hasAnyPrice = true;
          }
        } else {
          missingItemIds.push(p.catalogItemId);
        }
      }

      return {
        shopId: shop.id,
        name: shop.name,
        area: shop.area,
        address: shop.address,
        phone: shop.phone,
        distanceKm,
        openNow: isOpenNow(shop.openingHours),
        homeDelivery: shop.homeDelivery,
        deliveryRadiusKm: shop.deliveryRadiusKm,
        matchedItemIds,
        missingItemIds,
        staleItemIds,
        estimatedTotal: hasAnyPrice ? Math.round(estimatedTotal) : null,
      };
    })
    .filter((m) => m.matchedItemIds.length > 0)
    .sort((a, b) => {
      if (b.matchedItemIds.length !== a.matchedItemIds.length) {
        return b.matchedItemIds.length - a.matchedItemIds.length;
      }
      return a.distanceKm - b.distanceKm;
    });

  // 1) One nearby shop that has everything (if any)
  const singleShop =
    catalogIds.length > 0
      ? shopMatches.find((s) => s.matchedItemIds.length === catalogIds.length) || null
      : null;

  // 2) Best 2-3 shop greedy set-cover combination when no single shop covers all
  const bestCombo: ShopMatchSummary[] = [];
  if (!singleShop && catalogIds.length > 0) {
    const uncovered = new Set(catalogIds);
    const pool = [...shopMatches];
    while (uncovered.size > 0 && bestCombo.length < 3) {
      let best: ShopMatchSummary | null = null;
      let bestGain = 0;
      for (const candidate of pool) {
        if (bestCombo.some((b) => b.shopId === candidate.shopId)) continue;
        const gain = candidate.matchedItemIds.filter((id) => uncovered.has(id)).length;
        if (
          gain > bestGain ||
          (gain === bestGain && gain > 0 && best && candidate.distanceKm < best.distanceKm)
        ) {
          best = candidate;
          bestGain = gain;
        }
      }
      if (!best || bestGain === 0) break;
      bestCombo.push(best);
      best.matchedItemIds.forEach((id) => uncovered.delete(id));
    }
  }

  // 3) Per-item availability (NEVER exposing exact shop sales/khata/stock count to buyers)
  const perItem: PerItemAvailability[] = parsedItems.map((parsed) => {
    if (!parsed.catalogItemId) {
      return { parsed, shops: [] };
    }
    const matching = activeShops
      .map((shop) => {
        const stock = allStock.find(
          (st) => st.shopId === shop.id && st.catalogItemId === parsed.catalogItemId
        );
        if (!stock || (stock.quantity !== null && stock.quantity <= 0)) return null;
        const rel = formatRelativeTime(stock.updatedAt);
        const maybeAvailable = nowMs - new Date(stock.updatedAt).getTime() > HOURS_48_MS;
        return {
          shopId: shop.id,
          shopName: shop.name,
          distanceKm: Number(haversineKm(params.location, shop.location).toFixed(2)),
          homeDelivery: shop.homeDelivery,
          price: stock.price,
          inStock: true,
          maybeAvailable,
          quantityKnown: stock.quantity !== null,
          updatedAt: stock.updatedAt,
          lastUpdatedLabelHi: rel.hi,
          lastUpdatedLabelEn: rel.en,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => {
        if (a.maybeAvailable !== b.maybeAvailable) return a.maybeAvailable ? 1 : -1;
        return a.distanceKm - b.distanceKm;
      });

    return { parsed, shops: matching };
  });

  // Sponsored ad slots matching search items or area
  const now = new Date();
  const nowIso = now.toISOString();
  let matchedAds: AdCampaign[] = [];

  if (isSupa) {
    try {
      const db = getDb();
      const rows = await db
        .select({ campaign: adCampaign })
        .from(adCampaign)
        .innerJoin(adSlot, eq(adCampaign.adSlotId, adSlot.id))
        .where(
          and(
            eq(adCampaign.active, true),
            eq(adSlot.active, true),
            eq(adSlot.placement, "search_results"),
            lte(adCampaign.startAt, now),
            gte(adCampaign.endAt, now)
          )
        );
      matchedAds = rows
        .map(({ campaign }) => ({
          id: campaign.id,
          adSlotId: campaign.adSlotId,
          placement: "search_results" as const,
          title: campaign.title,
          titleHi: campaign.titleHi || campaign.title,
          body: campaign.body,
          ctaLabel: campaign.ctaLabel,
          ctaUrl: campaign.ctaUrl,
          sponsorName: campaign.sponsorName,
          targetArea: campaign.targetArea,
          targetRadiusKm: campaign.targetRadiusKm ? Number(campaign.targetRadiusKm) : null,
          targetCategory: campaign.targetCategory,
          targetItemId: campaign.targetItemId,
          startAt: campaign.startAt.toISOString(),
          endAt: campaign.endAt.toISOString(),
          impressions: campaign.impressions,
          clicks: campaign.clicks,
          active: campaign.active,
          createdAt: campaign.createdAt.toISOString(),
        }))
        .filter(
          (c) =>
            (c.targetArea === "all" || params.areaLabel.toLowerCase().includes(c.targetArea.toLowerCase())) &&
            (!c.targetItemId || catalogIds.includes(c.targetItemId))
        )
        .slice(0, 2);

      for (const ad of matchedAds) {
        ad.impressions += 1;
        await db
          .update(adCampaign)
          .set({ impressions: sql`${adCampaign.impressions} + 1` })
          .where(eq(adCampaign.id, ad.id));
      }
    } catch {
      matchedAds = [];
    }

    if (params.recordLog !== false) {
      const uuidOk = Boolean(
        params.buyerId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.buyerId)
      );
      await getDb()
        .insert(searchLog)
        .values({
          buyerId: uuidOk ? params.buyerId! : null,
          areaCell: toCoarseAreaCell(params.location, params.areaLabel),
          rawList: params.rawList.slice(0, 500),
          parsedItems,
          results: {
            singleShopId: singleShop?.shopId || null,
            comboShopIds: bestCombo.map((s) => s.shopId),
            matchedCount: parsedItems.filter((p) => p.catalogItemId).length,
            totalCount: parsedItems.length,
          },
        })
        .catch(() => {});
    }
  } else if (state) {
    matchedAds = state.adCampaigns
      .filter(
        (c) =>
          c.active &&
          c.placement === "search_results" &&
          c.startAt <= nowIso &&
          c.endAt >= nowIso &&
          (c.targetArea === "all" || params.areaLabel.toLowerCase().includes(c.targetArea.toLowerCase())) &&
          (!c.targetItemId || catalogIds.includes(c.targetItemId))
      )
      .slice(0, 2);

    matchedAds.forEach((ad) => {
      ad.impressions += 1;
    });

    if (params.recordLog !== false) {
      state.searchLogs.push({
        id: makeId("slog"),
        buyerId: params.buyerId || null,
        // DPDP Act: store coarse area / grid cell ONLY, never exact lat/lng
        areaCell: toCoarseAreaCell(params.location, params.areaLabel),
        rawList: params.rawList.slice(0, 500),
        parsedItems,
        results: {
          singleShopId: singleShop?.shopId || null,
          comboShopIds: bestCombo.map((s) => s.shopId),
          matchedCount: parsedItems.filter((p) => p.catalogItemId).length,
          totalCount: parsedItems.length,
        },
        createdAt: nowIso,
      });
    }

    saveStore(state);
  }

  return {
    areaLabel: params.areaLabel,
    parsedItems,
    singleShop,
    bestCombo,
    perItem,
    sponsoredAds: matchedAds.map((ad) => ({ ...ad, label: "प्रायोजित" })),
  };
}
