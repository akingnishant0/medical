import type { CatalogItem, DatabaseState, Shop, WholesaleOrder, WholesaleOrderLine } from "./types";
import { getFreshWholesaleRates, makeId } from "./store";
import { extractQtyAndPrice } from "./ai";
import { haversineKm } from "./geo";

export interface ParsedWholesaleOrderItem {
  raw: string;
  catalogItemId: string | null;
  nameHi: string;
  packSize: string;
  quantity: number;
  unit: string | null;
  ambiguous: boolean;
  options: Array<{ catalogItemId: string; label: string; quantity: number; unit: string | null }>;
}

export interface OrderComparisonLine {
  catalogItemId: string;
  itemName: string;
  packSize: string;
  quantity: number;
  bestWholesalerId: string;
  bestWholesalerName: string;
  bestWholesalerArea: string;
  distanceKm: number;
  unitRate: number;
  validOn: string;
  lineTotal: number;
  allQuotes: Array<{
    wholesalerId: string;
    wholesalerName: string;
    rate: number;
    validOn: string;
    distanceKm: number;
    packSize: string;
  }>;
}

export interface SingleWholesalerOption {
  wholesalerId: string;
  wholesalerName: string;
  area: string;
  distanceKm: number;
  coversAll: boolean;
  coveredCount: number;
  totalItemsCount: number;
  total: number;
  lines: WholesaleOrderLine[];
}

export interface SplitWholesalerGroup {
  wholesalerId: string;
  wholesalerName: string;
  area: string;
  distanceKm: number;
  minOrder: number;
  meetsMinOrder: boolean;
  subtotal: number;
  lines: WholesaleOrderLine[];
}

export interface WholesaleOrderComparison {
  items: OrderComparisonLine[];
  missingItems: Array<{ catalogItemId: string; nameHi: string; quantity: number }>;
  singleOption: SingleWholesalerOption | null;
  splitGroups: SplitWholesalerGroup[];
  splitTotal: number;
  savingsVsSingle: number; // positive when split order saves money over best single wholesaler
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[।,;\n!?.]+/g, " ")
    .replace(/\b(मँगा दो|मंगा दो|मंगवा दो|ऑर्डर कर दो|ऑर्डर करो|ऑर्डर भेजो|ला दो|चाहिए|order kar do|order karo|manga do|mangwa do|bhej do)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitOrderSegments(rawText: string): string[] {
  const cleaned = rawText
    .replace(/\b(मँगा दो|मंगा दो|मंगवा दो|ऑर्डर कर दो|ऑर्डर करो|ऑर्डर भेजो|ला दो|चाहिए|order kar do|order karo|manga do|mangwa do|bhej do)\b/gi, " ")
    .replace(/\s+(और|aur|and|tatha|एवं)\s+/gi, ",");
  return cleaned
    .split(/[,\n।;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
}

/**
 * Parse a spoken/typed Hindi/Hinglish wholesale order phrase like:
 * "चीनी 50 किलो और फ़ॉर्च्यून तेल 2 टिन मँगा दो"
 * Normalizes Nukta ("फ़ॉर्च्यून" -> "फॉर्च्यून") and flags ambiguous products with 2-3 options.
 */
export function parseWholesaleOrderIntent(
  rawText: string,
  catalog: CatalogItem[]
): ParsedWholesaleOrderItem[] {
  const segments = splitOrderSegments(rawText);
  const results: ParsedWholesaleOrderItem[] = [];

  for (const seg of segments) {
    const normalizedSeg = seg.replace(/फ़/g, "फ").replace(/ज़/g, "ज").replace(/ख़/g, "ख");
    const { quantity, unit, cleaned } = extractQtyAndPrice(normalizedSeg);
    const q = normalize(cleaned || normalizedSeg);
    if (!q) continue;

    const hasExplicitTin = /(टिन|tin|15\s*l|15\s*लीटर|15l)/i.test(normalizedSeg);
    const hasExplicit1L = /(1\s*l|1\s*लीटर|1l|पाउच|pouch|बोतल)/i.test(normalizedSeg);
    const hasExplicitMustard = /(सरसों|sarso|mustard)/i.test(normalizedSeg);
    const hasExplicitSize = hasExplicitTin || hasExplicit1L || hasExplicitMustard || /(5\s*kg|10\s*kg|50\s*kg|पेटी|peti|बोरी|bori|pack of 4)/i.test(normalizedSeg);

    const ranked = catalog
      .map((item) => {
        const nameHiNorm = item.nameHi.replace(/फ़/g, "फ").replace(/ज़/g, "ज").toLowerCase();
        const nameEn = item.nameEn.toLowerCase();
        const brand = item.brand.toLowerCase();
        const aliasesNorm = item.aliases.map((a) => a.replace(/फ़/g, "फ").replace(/ज़/g, "ज").toLowerCase());
        const haystack = `${brand} ${nameHiNorm} ${nameEn} ${aliasesNorm.join(" ")}`;

        let score = 0;
        if (aliasesNorm.some((a) => a === q)) score += 95;
        if (nameHiNorm === q || nameEn === q) score += 100;
        for (const a of aliasesNorm) {
          if (a.length >= 2 && (q.includes(a) || a.includes(q))) {
            score = Math.max(score, 62 + Math.min(20, a.length * 2));
          }
        }
        const tokens = q.split(" ").filter((t) => t.length >= 2);
        const hits = tokens.filter((t) => haystack.includes(t)).length;
        if (tokens.length > 0 && hits === 0) score = 0;
        else score += hits * 16;

        if (hasExplicitTin) {
          if (item.sizeValue >= 10 && item.sizeUnit === "l") score += 100;
          else if (item.sizeUnit === "l") score -= 40;
        }
        if (hasExplicit1L && item.sizeValue === 1 && item.sizeUnit === "l") score += 45;
        if (hasExplicitMustard && /(सरसों|mustard)/i.test(haystack)) score += 50;
        if (/(चीनी|sugar|chini)/i.test(q) && /(चीनी|sugar)/i.test(haystack)) score += 40;
        if (/(तेल|tel|oil)/i.test(q) && /(तेल|oil)/i.test(haystack)) score += 20;

        return { item, score };
      })
      .filter((r) => r.score >= 45)
      .sort((a, b) => b.score - a.score);

    if (ranked.length === 0) {
      results.push({
        raw: seg,
        catalogItemId: null,
        nameHi: cleaned || seg,
        packSize: unit || "pcs",
        quantity: quantity > 0 ? quantity : 1,
        unit,
        ambiguous: false,
        options: [],
      });
      continue;
    }

    const best = ranked[0].item;
    const sameBrandSiblings = catalog.filter(
      (c) =>
        best.brand &&
        best.brand !== "Loose" &&
        c.brand === best.brand &&
        c.category === best.category
    );

    const ambiguous = !hasExplicitSize && sameBrandSiblings.length >= 2;
    const options = (ambiguous ? sameBrandSiblings : ranked.map((r) => r.item))
      .slice(0, 3)
      .map((c) => ({
        catalogItemId: c.id,
        label: `${c.nameHi} (${c.sizeValue} ${c.sizeUnit})`,
        quantity: quantity > 0 ? quantity : 1,
        unit,
      }));

    results.push({
      raw: seg,
      catalogItemId: ambiguous ? null : best.id,
      nameHi: best.nameHi,
      packSize: hasExplicitTin ? "15L Tin" : `${best.sizeValue} ${best.sizeUnit}`,
      quantity: quantity > 0 ? quantity : 1,
      unit,
      ambiguous,
      options,
    });
  }

  return results;
}

/**
 * Compare fresh wholesale rates (<= 2 days old ONLY) across nearby wholesalers.
 * Returns TWO options:
 *   1) singleOption: one wholesaler covering all items (or most items), with total
 *   2) splitGroups: item-wise cheapest split across wholesalers, with total & savings vs singleOption
 */
export function compareWholesalersForOrder(
  state: DatabaseState,
  shop: Shop,
  requestedItems: Array<{ catalogItemId: string; quantity: number }>
): WholesaleOrderComparison {
  const freshRates = getFreshWholesaleRates(state);
  const items: OrderComparisonLine[] = [];
  const missingItems: WholesaleOrderComparison["missingItems"] = [];

  for (const req of requestedItems) {
    const cat = state.catalogItems.find((c) => c.id === req.catalogItemId);
    const matchingRates = freshRates.filter((r) => r.catalogItemId === req.catalogItemId);

    if (matchingRates.length === 0) {
      missingItems.push({
        catalogItemId: req.catalogItemId,
        nameHi: cat?.nameHi || req.catalogItemId,
        quantity: req.quantity,
      });
      continue;
    }

    const allQuotes = matchingRates
      .map((r) => {
        const ws = state.wholesalers.find((w) => w.id === r.wholesalerId);
        if (!ws) return null;
        return {
          wholesalerId: ws.id,
          wholesalerName: ws.name,
          rate: r.rate,
          validOn: r.validOn,
          distanceKm: Number(haversineKm(shop.location, ws.location).toFixed(1)),
          packSize: r.packSize,
        };
      })
      .filter((q): q is NonNullable<typeof q> => q !== null)
      .sort((a, b) => a.rate - b.rate || a.distanceKm - b.distanceKm);

    if (allQuotes.length === 0) {
      missingItems.push({
        catalogItemId: req.catalogItemId,
        nameHi: cat?.nameHi || req.catalogItemId,
        quantity: req.quantity,
      });
      continue;
    }

    const best = allQuotes[0];
    const ws = state.wholesalers.find((w) => w.id === best.wholesalerId)!;
    items.push({
      catalogItemId: req.catalogItemId,
      itemName: cat?.nameHi || req.catalogItemId,
      packSize: best.packSize,
      quantity: req.quantity,
      bestWholesalerId: ws.id,
      bestWholesalerName: ws.name,
      bestWholesalerArea: ws.area,
      distanceKm: best.distanceKm,
      unitRate: best.rate,
      validOn: best.validOn,
      lineTotal: Math.round(best.rate * req.quantity * 100) / 100,
      allQuotes,
    });
  }

  // Option 1: Best single wholesaler (prefers covering ALL quoted items, then lowest total)
  const singleCandidates: SingleWholesalerOption[] = [];
  for (const ws of state.wholesalers) {
    const lines: WholesaleOrderLine[] = [];
    for (const line of items) {
      const q = line.allQuotes.find((x) => x.wholesalerId === ws.id);
      if (q) {
        lines.push({
          catalogItemId: line.catalogItemId,
          itemName: line.itemName,
          packSize: q.packSize,
          quantity: line.quantity,
          rate: q.rate,
        });
      }
    }
    if (lines.length === 0) continue;
    const total = Math.round(lines.reduce((s, l) => s + l.rate * l.quantity, 0) * 100) / 100;
    singleCandidates.push({
      wholesalerId: ws.id,
      wholesalerName: ws.name,
      area: ws.area,
      distanceKm: Number(haversineKm(shop.location, ws.location).toFixed(1)),
      coversAll: lines.length === items.length && items.length > 0,
      coveredCount: lines.length,
      totalItemsCount: items.length,
      total,
      lines,
    });
  }

  singleCandidates.sort((a, b) => {
    if (a.coversAll !== b.coversAll) return a.coversAll ? -1 : 1;
    if (b.coveredCount !== a.coveredCount) return b.coveredCount - a.coveredCount;
    return a.total - b.total;
  });
  const singleOption = singleCandidates[0] || null;

  // Option 2: Item-wise cheapest split across wholesalers
  const groupMap = new Map<string, SplitWholesalerGroup>();
  for (const line of items) {
    let grp = groupMap.get(line.bestWholesalerId);
    if (!grp) {
      const ws = state.wholesalers.find((w) => w.id === line.bestWholesalerId);
      grp = {
        wholesalerId: line.bestWholesalerId,
        wholesalerName: line.bestWholesalerName,
        area: line.bestWholesalerArea,
        distanceKm: line.distanceKm,
        minOrder: ws?.minOrder ?? 0,
        meetsMinOrder: true,
        subtotal: 0,
        lines: [],
      };
      groupMap.set(line.bestWholesalerId, grp);
    }
    grp.lines.push({
      catalogItemId: line.catalogItemId,
      itemName: line.itemName,
      packSize: line.packSize,
      quantity: line.quantity,
      rate: line.unitRate,
    });
    grp.subtotal = Math.round((grp.subtotal + line.lineTotal) * 100) / 100;
    grp.meetsMinOrder = grp.subtotal >= grp.minOrder;
  }
  const splitGroups = Array.from(groupMap.values());
  const splitTotal = Math.round(splitGroups.reduce((s, g) => s + g.subtotal, 0) * 100) / 100;

  const savingsVsSingle =
    singleOption && singleOption.coversAll && singleOption.total > splitTotal
      ? Math.round((singleOption.total - splitTotal) * 100) / 100
      : 0;

  return {
    items,
    missingItems,
    singleOption,
    splitGroups,
    splitTotal,
    savingsVsSingle,
  };
}

/**
 * Create confirmed wholesale order(s) — ONLY called after explicit shopkeeper confirmation ("हाँ").
 */
export function createConfirmedWholesaleOrders(
  state: DatabaseState,
  shopId: string,
  mode: "single" | "split",
  comparison: WholesaleOrderComparison
): WholesaleOrder[] {
  const created: WholesaleOrder[] = [];
  const now = new Date().toISOString();
  const groupId = makeId("wgrp");

  if (mode === "single" && comparison.singleOption) {
    const opt = comparison.singleOption;
    const order: WholesaleOrder = {
      id: makeId("wo"),
      shopId,
      wholesalerId: opt.wholesalerId,
      lines: opt.lines,
      total: opt.total,
      status: "sent",
      orderMode: "single",
      orderGroupId: groupId,
      createdAt: now,
    };
    state.wholesaleOrders.push(order);
    created.push(order);
  } else {
    for (const grp of comparison.splitGroups) {
      const order: WholesaleOrder = {
        id: makeId("wo"),
        shopId,
        wholesalerId: grp.wholesalerId,
        lines: grp.lines,
        total: grp.subtotal,
        status: "sent",
        orderMode: "split",
        orderGroupId: groupId,
        createdAt: now,
      };
      state.wholesaleOrders.push(order);
      created.push(order);
    }
  }

  return created;
}
