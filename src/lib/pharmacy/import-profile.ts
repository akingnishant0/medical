import { makeId } from "@/lib/store";
import type { DatabaseState, StockImportProfile, StockImportSource } from "@/lib/types";
import {
  autoGuessImportMapping,
  headerMatchScore,
  parseImportNumber,
  type ImportColumnMapping,
} from "@/lib/pharmacy/import";

/**
 * Each shop's own stock-file layout (Marg, Busy, Excel...).
 *
 * First upload: columns are detected automatically and the shop confirms them once (above all
 * which column is MRP, since a wrong MRP is the costly mistake). The confirmed layout is saved;
 * the next file with the same columns is read without asking, and stock export comes out in
 * the same columns, the same order and the same expiry style.
 */

export type MappingField = keyof ImportColumnMapping;

/** Fields shown to the shop for confirmation, in this order. */
export const CONFIRM_FIELDS: MappingField[] = ["itemName", "quantity", "mrp", "batchNo", "expiryDate", "rate", "barcode", "hsn", "gstRate"];

/** A wrong guess here changes prices or stock, so these are always confirmed on a new layout. */
const KEY_FIELDS: MappingField[] = ["itemName", "quantity", "mrp", "batchNo", "expiryDate"];

export type FieldConfidence = "sure" | "guess" | "none";

/** sure = header is a known name for the field; guess = partial match or fallback; none = no column. */
export function mappingConfidence(mapping: ImportColumnMapping, headers: string[]): Record<MappingField, FieldConfidence> {
  const out = {} as Record<MappingField, FieldConfidence>;
  for (const f of CONFIRM_FIELDS) {
    const col = mapping[f];
    if (!col || !headers.includes(col)) out[f] = "none";
    else out[f] = headerMatchScore(f, col) >= 60 ? "sure" : "guess";
  }
  return out;
}

const norm = (h: string) => h.trim().toLowerCase().replace(/\s+/g, " ");

/** Same set of headers (order and case don't matter). */
export function sameLayout(a: string[], b: string[]): boolean {
  const A = new Set(a.map(norm).filter(Boolean));
  const B = new Set(b.map(norm).filter(Boolean));
  if (A.size === 0 || A.size !== B.size) return false;
  for (const x of A) if (!B.has(x)) return false;
  return true;
}

/** The saved mapping, renamed to this file's exact header spelling, if the layout matches. */
export function mappingFromProfile(profile: StockImportProfile | null | undefined, headers: string[]): ImportColumnMapping | null {
  if (!profile || !sameLayout(profile.headers, headers)) return null;
  const byNorm = new Map(headers.map((h) => [norm(h), h]));
  const pick = (k: MappingField) => {
    const v = profile.mapping[k];
    return v ? byNorm.get(norm(v)) : undefined;
  };
  const itemName = pick("itemName");
  const quantity = pick("quantity");
  if (!itemName || !quantity) return null;
  return {
    itemName,
    quantity,
    batchNo: pick("batchNo"),
    expiryDate: pick("expiryDate"),
    mrp: pick("mrp"),
    rate: pick("rate"),
    barcode: pick("barcode"),
    hsn: pick("hsn"),
    gstRate: pick("gstRate"),
  };
}

export function getShopImportProfile(state: DatabaseState, shopId: string): StockImportProfile | null {
  return (state.stockImportProfiles || []).find((p) => p.shopId === shopId) || null;
}

/**
 * Which mapping to use for this file and whether the shop must confirm it.
 * - saved: the shop's confirmed layout matches → no question.
 * - chosen: the shop picked columns in the preview → confirm once more before saving.
 * - auto: detected → confirm once.
 */
export function resolveImportMapping(params: {
  headers: string[];
  profile: StockImportProfile | null;
  chosen: ImportColumnMapping | null;
}): {
  mapping: ImportColumnMapping;
  mappingSource: "saved" | "chosen" | "auto";
  confidence: Record<MappingField, FieldConfidence>;
  needsConfirm: boolean;
  uncertainFields: MappingField[];
} {
  const saved = mappingFromProfile(params.profile, params.headers);
  const mapping = params.chosen || saved || autoGuessImportMapping(params.headers);
  const mappingSource = params.chosen ? "chosen" : saved ? "saved" : "auto";
  const confidence = mappingConfidence(mapping, params.headers);
  const uncertainFields = KEY_FIELDS.filter((f) => confidence[f] === "guess" || (f !== "batchNo" && f !== "expiryDate" && confidence[f] === "none"));
  // A saved layout the shop already confirmed is never asked again, even when a header is unusual.
  const needsConfirm = mappingSource !== "saved";
  return { mapping, mappingSource, confidence, needsConfirm, uncertainFields };
}

/** First few non-empty values of each column, so the shop can see what a column holds. */
export function columnSamples(rows: Record<string, string>[], headers: string[], n = 3): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const h of headers) {
    const vals: string[] = [];
    for (const r of rows) {
      const v = (r[h] || "").trim();
      if (v) vals.push(v.slice(0, 40));
      if (vals.length >= n) break;
    }
    out[h] = vals;
  }
  return out;
}

/**
 * MRP sanity: MRP below the purchase rate, or MRP that looks like a quantity, usually means the
 * MRP column is the wrong one. Returns a Hindi warning or null.
 */
export function mrpWarning(rows: Record<string, string>[], mapping: ImportColumnMapping): string | null {
  if (!mapping.mrp) return "MRP वाला कॉलम नहीं चुना गया। दवा की कीमत खाली रहेगी।";
  let checked = 0;
  let belowRate = 0;
  let wholeSmall = 0;
  for (const r of rows.slice(0, 500)) {
    const mrp = parseImportNumber(r[mapping.mrp]);
    if (mrp === null) continue;
    checked++;
    const rate = mapping.rate ? parseImportNumber(r[mapping.rate]) : null;
    if (rate !== null && rate > 0 && mrp < rate) belowRate++;
    const qty = parseImportNumber(r[mapping.quantity]);
    if (qty !== null && mrp === qty && Number.isInteger(mrp)) wholeSmall++;
  }
  if (checked === 0) return "MRP वाले कॉलम में कोई कीमत नहीं मिली। कहीं ग़लत कॉलम तो नहीं चुना?";
  if (belowRate / checked > 0.3) {
    return `${belowRate} लाइनों में MRP खरीद रेट से कम है। कहीं MRP और रेट के कॉलम उल्टे तो नहीं?`;
  }
  if (wholeSmall / checked > 0.5) return "MRP और मात्रा एक जैसे दिख रहे हैं। कहीं MRP की जगह मात्रा वाला कॉलम तो नहीं?";
  return null;
}

/* ------------------------------ expiry style ------------------------------ */

export const EXPIRY_FORMATS = ["MM/YY", "MM/YYYY", "DD/MM/YYYY", "DD-MM-YYYY", "MMM-YY", "MMM-YYYY", "YYYY-MM-DD"] as const;

/** How the shop writes expiry, from sample values; null when unclear. */
export function detectExpiryFormat(samples: string[]): string | null {
  const counts = new Map<string, number>();
  const bump = (k: string) => counts.set(k, (counts.get(k) || 0) + 1);
  for (const raw of samples.slice(0, 50)) {
    const s = raw.trim();
    if (/^\d{4}-\d{1,2}-\d{1,2}/.test(s)) bump("YYYY-MM-DD");
    else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) bump("DD/MM/YYYY");
    else if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(s)) bump("DD-MM-YYYY");
    else if (/^\d{1,2}[/-]\d{4}$/.test(s)) bump("MM/YYYY");
    else if (/^\d{1,2}[/-]\d{2}$/.test(s)) bump("MM/YY");
    else if (/^[a-z]{3,4}[-/ ]\d{4}$/i.test(s)) bump("MMM-YYYY");
    else if (/^[a-z]{3,4}[-/ ]\d{2}$/i.test(s)) bump("MMM-YY");
  }
  let best: string | null = null;
  let n = 0;
  for (const [k, v] of counts) if (v > n) [best, n] = [k, v];
  return best;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** YYYY-MM-DD → the shop's own style. */
export function formatExpiry(iso: string, fmt: string | null): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  const [, y, mo, d] = m;
  switch (fmt) {
    case "MM/YY":
      return `${mo}/${y.slice(2)}`;
    case "MM/YYYY":
      return `${mo}/${y}`;
    case "DD/MM/YYYY":
      return `${d}/${mo}/${y}`;
    case "DD-MM-YYYY":
      return `${d}-${mo}-${y}`;
    case "MMM-YY":
      return `${MON[Number(mo) - 1]}-${y.slice(2)}`;
    case "MMM-YYYY":
      return `${MON[Number(mo) - 1]}-${y}`;
    default:
      return `${y}-${mo}-${d}`;
  }
}

/* ------------------------------ save ------------------------------ */

/** Save (or replace) the shop's confirmed layout. */
export function saveImportProfile(
  state: DatabaseState,
  params: {
    shopId: string;
    headers: string[];
    mapping: ImportColumnMapping;
    expiryFormat: string | null;
    source: StockImportSource;
  }
): StockImportProfile {
  if (!state.stockImportProfiles) state.stockImportProfiles = [];
  const nowIso = new Date().toISOString();
  const existing = getShopImportProfile(state, params.shopId);
  const mapping = { ...params.mapping } as Record<string, string | undefined>;
  for (const k of Object.keys(mapping)) if (!mapping[k]) delete mapping[k];
  if (existing) {
    existing.headers = [...params.headers];
    existing.mapping = mapping;
    existing.expiryFormat = params.expiryFormat;
    existing.source = params.source;
    existing.confirmedAt = nowIso;
    existing.updatedAt = nowIso;
    return existing;
  }
  const created: StockImportProfile = {
    id: makeId("stkprof"),
    shopId: params.shopId,
    headers: [...params.headers],
    mapping,
    expiryFormat: params.expiryFormat,
    source: params.source,
    confirmedAt: nowIso,
    updatedAt: nowIso,
  };
  state.stockImportProfiles.push(created);
  return created;
}

/* ------------------------------ export ------------------------------ */

/** Columns used when a shop has no saved layout yet. */
export const DEFAULT_EXPORT_HEADERS = ["Item Name", "Batch No", "Expiry", "Qty", "MRP", "Purchase Rate", "Barcode", "HSN", "GST %"];
const DEFAULT_MAPPING: ImportColumnMapping = {
  itemName: "Item Name",
  batchNo: "Batch No",
  expiryDate: "Expiry",
  quantity: "Qty",
  mrp: "MRP",
  rate: "Purchase Rate",
  barcode: "Barcode",
  hsn: "HSN",
  gstRate: "GST %",
};

/**
 * Current stock as rows in the shop's own layout: same headers, same order, same expiry style.
 * One row per batch that has stock; a medicine with stock but no batch gets one row.
 * Columns the app has no value for (pack, company...) stay empty.
 */
export function buildStockExport(state: DatabaseState, shopId: string): { headers: string[]; rows: string[][] } {
  const profile = getShopImportProfile(state, shopId);
  const headers = profile ? profile.headers : DEFAULT_EXPORT_HEADERS;
  const mapping = (profile ? profile.mapping : DEFAULT_MAPPING) as Record<string, string | undefined>;
  const fmt = profile ? profile.expiryFormat : "MM/YYYY";
  const colOf = new Map<string, number>();
  headers.forEach((h, i) => colOf.set(h, i));
  const catalog = new Map(state.catalogItems.map((c) => [c.id, c]));
  const out: string[][] = [];

  const put = (row: string[], field: MappingField, value: string) => {
    const h = mapping[field];
    const i = h !== undefined ? colOf.get(h) : undefined;
    if (i !== undefined) row[i] = value;
  };
  const money = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(Number(n.toFixed(2))));

  const stock = state.shopStock.filter((s) => s.shopId === shopId);
  const batches = (state.stockBatches || []).filter((b) => b.shopId === shopId && b.quantity > 0);
  const withBatches = new Set(batches.map((b) => b.catalogItemId));
  const name = (id: string) => catalog.get(id)?.nameEn || catalog.get(id)?.nameHi || id;

  const sorted = [...batches].sort(
    (a, b) => name(a.catalogItemId).localeCompare(name(b.catalogItemId)) || a.expiryDate.localeCompare(b.expiryDate)
  );
  for (const b of sorted) {
    const c = catalog.get(b.catalogItemId);
    const row = headers.map(() => "");
    put(row, "itemName", name(b.catalogItemId));
    put(row, "batchNo", b.batchNo);
    put(row, "expiryDate", formatExpiry(b.expiryDate, fmt));
    put(row, "quantity", String(b.quantity));
    put(row, "mrp", money(b.mrp ?? c?.mrp ?? null));
    put(row, "rate", money(b.purchaseRate || null));
    put(row, "barcode", c?.barcode || "");
    put(row, "hsn", c?.hsn || "");
    put(row, "gstRate", c?.gstRate ? String(c.gstRate) : "");
    out.push(row);
  }
  for (const s of [...stock].sort((a, b) => name(a.catalogItemId).localeCompare(name(b.catalogItemId)))) {
    if (withBatches.has(s.catalogItemId) || !s.quantity) continue;
    const c = catalog.get(s.catalogItemId);
    const row = headers.map(() => "");
    put(row, "itemName", name(s.catalogItemId));
    put(row, "quantity", String(s.quantity));
    put(row, "mrp", money(s.price ?? c?.mrp ?? null));
    put(row, "barcode", c?.barcode || "");
    put(row, "hsn", c?.hsn || "");
    put(row, "gstRate", c?.gstRate ? String(c.gstRate) : "");
    out.push(row);
  }
  return { headers, rows: out };
}
