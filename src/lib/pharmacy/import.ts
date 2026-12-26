import { makeId, upsertShopStock } from "@/lib/store";
import type {
  CatalogItem,
  CatalogSubmission,
  DatabaseState,
  StockBatch,
  StockImportLog,
  StockImportSource,
} from "@/lib/types";
import { readDelimitedRows, readSpreadsheet, type SpreadsheetKind } from "@/lib/pharmacy/spreadsheet";

/**
 * Stock import for medical stores: weekly closing stock (or a one-time move) from a Marg, Busy or
 * Tally export, any Excel / CSV file, or typed by hand.
 *
 * No real Marg export file has been seen yet, so nothing here depends on one fixed layout:
 * - the header row is found by looking for known column names in the first 25 rows
 *   (exports often start with the shop name and report title),
 * - columns are matched by name with many spellings, and the shopkeeper can change any
 *   column in the preview before saving,
 * - nothing is saved until the shopkeeper presses Save on the preview.
 */

export interface ImportColumnMapping {
  itemName: string;
  batchNo?: string;
  expiryDate?: string;
  quantity: string;
  mrp?: string;
  rate?: string;
  barcode?: string;
  hsn?: string;
  gstRate?: string;
}

export interface ParsedImportPreviewRow {
  rowIndex: number;
  itemName: string;
  batchNo: string;
  expiryDate: string;
  quantity: number;
  mrp: number | null;
  rate: number;
  barcode: string | null;
  matchedCatalogItemId: string | null;
  matchedLabel: string | null;
  /** A problem the shopkeeper should see before saving (e.g. expiry not readable). */
  issue?: string | null;
}

export const IMPORT_SOURCES: StockImportSource[] = ["marg", "busy", "tally", "excel", "csv", "manual"];

export function parseImportSource(v: unknown): StockImportSource {
  const s = String(v || "").toLowerCase();
  return (IMPORT_SOURCES as string[]).includes(s) ? (s as StockImportSource) : "excel";
}

/* ------------------------------ column names ------------------------------ */

type Field = keyof ImportColumnMapping;

/** Header spellings seen in Marg, Busy, Tally and hand-made sheets (compared after normalising). */
const FIELD_SYNONYMS: Record<Field, string[]> = {
  itemName: [
    "item name", "itemname", "item", "product name", "product", "particulars", "medicine name", "medicine",
    "item description", "description", "drug name", "name of item", "name", "item details", "product description",
    "item name with pack", "medicine description",
    "दवा", "दवा का नाम", "नाम", "आइटम",
  ],
  batchNo: ["batch no", "batch", "batch number", "batchno", "b no", "bno", "batch code", "lot no", "lot", "lot number", "बैच"],
  expiryDate: [
    "expiry", "exp", "exp date", "expiry date", "expdt", "exp dt", "expiry dt", "expiry mm yy", "exp mm yy",
    "use before", "best before", "expiry date mm yy", "exp date mm yy", "exp mmyy", "expiry mmyy", "एक्सपायरी",
  ],
  quantity: [
    "closing stock", "closing qty", "closing quantity", "cl stock", "cl qty", "clqty", "clstock", "closing",
    "closing balance", "closing balance quantity", "closing stock qty", "cl bal", "cl balance",
    "qty", "quantity", "stock", "stock qty", "current stock", "balance", "bal qty", "balance qty",
    "available qty", "avl qty", "units", "मात्रा", "स्टॉक",
  ],
  mrp: ["mrp", "m r p", "mrp rate", "max retail price", "एमआरपी"],
  rate: [
    "purchase rate", "pur rate", "p rate", "prate", "purrate", "purchase price", "cost", "cost rate", "cost price",
    "landing cost", "landing rate", "ptr", "rate",
  ],
  barcode: ["barcode", "bar code", "ean", "ean code", "upc"],
  hsn: ["hsn", "hsn code", "hsn sac", "hsnsac", "hsn no"],
  gstRate: ["gst", "gst %", "gst rate", "gst percent", "tax %", "tax rate", "tax", "igst %", "igst"],
};

/** Columns that look like a quantity but are another number (opening, free, sale qty...). */
const QTY_EXCLUDE = /\b(op|opening|free|sale|sold|purchase|pur|in|out|issue|receipt)\b/;
/** Never a quantity, even under "Closing" (Tally: "Closing Balance Value"). */
const QTY_NEVER = /\b(value|amt|amount|rate|price|mrp|ptr|pts|cost|date|batch)\b/;

function normHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/[._:()/\\\-]+/g, " ")
    .replace(/%/g, " % ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/ %$/, " %");
}

function headerScore(field: Field, header: string): number {
  const h = normHeader(header);
  if (!h) return 0;
  if (field === "quantity" && (QTY_NEVER.test(h) || (QTY_EXCLUDE.test(h) && !/\b(closing|cl)\b/.test(h)))) return 0;
  if (field === "expiryDate" && /\b(mfg|mfd|manufactur\w*|bill|invoice|purchase)\b/.test(h)) return 0;
  if (
    field === "itemName" &&
    /\b(code|id|group|company|mfr|manufacturer|category|pack|packing|unit)\b/.test(h) &&
    !/\b(name|description|particulars)\b/.test(h)
  )
    return 0;
  if (field === "rate" && /\b(sale|sales|selling|mrp)\b/.test(h)) return 0;
  const list = FIELD_SYNONYMS[field];
  const exact = list.indexOf(h.replace(/ %$/, "").trim()) >= 0 || list.indexOf(h) >= 0;
  if (exact) return 100 - list.indexOf(h.replace(/ %$/, "").trim());
  // "Batch No." / "Item Name (Pack)" style: the header starts with a known name
  for (let i = 0; i < list.length; i++) {
    const syn = list[i];
    if (syn.length >= 3 && (h.startsWith(`${syn} `) || h.endsWith(` ${syn}`))) return 50 - i;
  }
  return 0;
}

/** Best header per field; each header is used for one field only. */
export function autoGuessImportMapping(headers: string[]): ImportColumnMapping {
  const order: Field[] = ["batchNo", "expiryDate", "mrp", "barcode", "hsn", "gstRate", "quantity", "rate", "itemName"];
  const used = new Set<string>();
  const picked: Partial<Record<Field, string>> = {};
  for (const field of order) {
    let best = "";
    let bestScore = 0;
    for (const h of headers) {
      if (!h || used.has(h)) continue;
      const s = headerScore(field, h);
      if (s > bestScore) {
        best = h;
        bestScore = s;
      }
    }
    if (best) {
      picked[field] = best;
      used.add(best);
    }
  }
  return {
    itemName: picked.itemName || headers.find((h) => h && !used.has(h)) || headers[0] || "",
    batchNo: picked.batchNo,
    expiryDate: picked.expiryDate,
    quantity: picked.quantity || "",
    mrp: picked.mrp,
    rate: picked.rate,
    barcode: picked.barcode,
    hsn: picked.hsn,
    gstRate: picked.gstRate,
  };
}

/** Index of the header row: the row among the first 25 that names the most known columns. */
export function detectHeaderRow(rows: string[][]): number {
  let bestIdx = 0;
  let bestScore = 0;
  const limit = Math.min(rows.length, 25);
  for (let i = 0; i < limit; i++) {
    const cells = rows[i].filter((c) => c && c.trim());
    if (cells.length < 2) continue;
    const fields = new Set<Field>();
    for (const c of cells) {
      for (const f of Object.keys(FIELD_SYNONYMS) as Field[]) {
        if (headerScore(f, c) > 0) fields.add(f);
      }
    }
    let score = fields.size;
    if (fields.has("itemName")) score += 1;
    if (fields.has("quantity")) score += 1;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestScore >= 3 ? bestIdx : 0;
}

/* ------------------------------ tables ------------------------------ */

function rowsToRecords(all: string[][], headerRowIndex: number) {
  const raw = all[headerRowIndex] || [];
  const seen = new Map<string, number>();
  const headers = raw.map((h, i) => {
    const base = (h || "").replace(/^"|"$/g, "").trim() || `Column ${i + 1}`;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} (${n})`;
  });
  const rows: Record<string, string>[] = [];
  for (let i = headerRowIndex + 1; i < all.length; i++) {
    const vals = all[i];
    if (!vals.some((v) => v && v.trim())) continue;
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = (vals[idx] || "").replace(/^"|"$/g, "").trim();
    });
    rows.push(rec);
  }
  return { headers, rows };
}

/** CSV / TSV text → headers + rows (header row found automatically). */
export function parseImportTable(text: string): {
  headers: string[];
  rows: Record<string, string>[];
} {
  const { rows } = readDelimitedRows(text);
  if (rows.length === 0) return { headers: [], rows: [] };
  return rowsToRecords(rows, detectHeaderRow(rows));
}

/** Any supported file (xlsx / csv / tsv / html-xls) → headers + rows. Throws SpreadsheetError. */
export function parseImportFile(buf: Buffer, fileName = ""): {
  headers: string[];
  rows: Record<string, string>[];
  headerRowIndex: number;
  kind: SpreadsheetKind;
} {
  const { rows: all, kind } = readSpreadsheet(buf, fileName);
  if (all.length === 0) return { headers: [], rows: [], headerRowIndex: 0, kind };
  const headerRowIndex = detectHeaderRow(all);
  return { ...rowsToRecords(all, headerRowIndex), headerRowIndex, kind };
}

/* ------------------------------ values ------------------------------ */

/** "1,234.50", "₹ 30", "10+2", "25 Strip" → first number (1234.5, 30, 10, 25). */
export function parseImportNumber(raw: string | undefined | null): number | null {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).replace(/[,₹]/g, "").replace(/\bRs\.?/gi, "").trim();
  const m = s.match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

const pad = (n: number) => String(n).padStart(2, "0");
const lastDayOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const fullYear = (y: number) => (y < 100 ? 2000 + y : y);

function ymd(y: number, m: number, d: number): string {
  if (m < 1 || m > 12 || d < 1 || d > lastDayOfMonth(y, m) || y < 2000 || y > 2100) return "";
  return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * Expiry as YYYY-MM-DD, or "" when it can't be read (never a made-up date).
 * Month-only expiry (12/27, Dec-2027) means the last day of that month.
 * Day-first dates (31/12/2027) are read the Indian way.
 * A plain number 20000–80000 is an Excel date serial.
 */
export function normalizeExpiryDate(raw: string): string {
  const s = String(raw || "").trim();
  if (!s) return "";

  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/);
  if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));

  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[ T]\d{1,2}:\d{2}.*)?$/);
  if (m) return ymd(fullYear(Number(m[3])), Number(m[2]), Number(m[1]));

  m = s.match(/^(\d{1,2})[-/.](\d{2}|\d{4})$/);
  if (m) {
    const y = fullYear(Number(m[2]));
    const mo = Number(m[1]);
    return mo >= 1 && mo <= 12 ? ymd(y, mo, lastDayOfMonth(y, mo)) : "";
  }

  m = s.match(/^(\d{4})[-/.](\d{1,2})$/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    return mo >= 1 && mo <= 12 ? ymd(y, mo, lastDayOfMonth(y, mo)) : "";
  }

  m = s.match(/^(?:(\d{1,2})[-/. ])?([a-z]{3,4})[a-z]*[-/. ,']*(\d{2}|\d{4})$/i);
  if (m && MONTHS[m[2].toLowerCase()]) {
    const y = fullYear(Number(m[3]));
    const mo = MONTHS[m[2].toLowerCase()];
    return ymd(y, mo, m[1] ? Number(m[1]) : lastDayOfMonth(y, mo));
  }

  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const serial = Math.floor(Number(s));
    if (serial >= 20000 && serial <= 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000);
      return d.toISOString().slice(0, 10);
    }
  }
  return "";
}

/* ------------------------------ matching ------------------------------ */

const FORM_WORDS: Array<[RegExp, string]> = [
  [/\b(tablets?|tabs?|tblt?s?)\b/g, "tab"],
  [/\b(capsules?|caps?)\b/g, "cap"],
  [/\b(syrups?|syp|syr)\b/g, "syp"],
  [/\b(injections?|inj)\b/g, "inj"],
  [/\b(suspensions?|susp)\b/g, "susp"],
  [/\b(ointments?|oint)\b/g, "oint"],
  [/\b(drops?)\b/g, "drop"],
  [/\b(milligrams?|mgs)\b/g, "mg"],
];

export function normalizeItemName(s: string): string {
  let t = s.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, " ");
  for (const [re, rep] of FORM_WORDS) t = t.replace(re, rep);
  return t.replace(/(\d)\s+(mg|ml|gm|g|mcg)\b/g, "$1$2").replace(/\s+/g, " ").trim();
}

function buildMatcher(items: CatalogItem[]) {
  const byBarcode = new Map<string, CatalogItem>();
  const exact = new Map<string, CatalogItem>();
  const loose = new Map<string, CatalogItem>();
  for (const c of items) {
    if (c.barcode) byBarcode.set(c.barcode.trim(), c);
    for (const n of [c.nameEn, c.nameHi, ...(c.aliases || [])]) {
      if (!n) continue;
      const e = n.trim().toLowerCase();
      if (!exact.has(e)) exact.set(e, c);
      const l = normalizeItemName(n);
      if (l && !loose.has(l)) loose.set(l, c);
    }
  }
  return (name: string, barcode: string | null) =>
    (barcode && byBarcode.get(barcode)) ||
    exact.get(name.trim().toLowerCase()) ||
    loose.get(normalizeItemName(name)) ||
    null;
}

/* ------------------------------ preview ------------------------------ */

export function previewStockImport(
  state: DatabaseState,
  rows: Record<string, string>[],
  mapping: ImportColumnMapping,
  opts: { todayIso?: string } = {}
): {
  matched: ParsedImportPreviewRow[];
  unmatched: ParsedImportPreviewRow[];
  issueCount: number;
} {
  const matched: ParsedImportPreviewRow[] = [];
  const unmatched: ParsedImportPreviewRow[] = [];
  const match = buildMatcher(state.catalogItems);
  const today = opts.todayIso || new Date().toISOString().slice(0, 10);
  let issueCount = 0;

  rows.forEach((r, idx) => {
    const itemName = (r[mapping.itemName] || "").trim();
    if (!itemName) return;
    // Total / sub-total lines at the end of exports
    if (/^(grand\s*)?(sub\s*)?total\b|^कुल/i.test(itemName)) return;
    // Header repeated on every page of a long export
    if (normHeader(itemName) === normHeader(mapping.itemName)) return;
    // Group lines (Tally "Tablets", Marg company headings) have a name but nothing in quantity
    const qtyCell = (r[mapping.quantity] || "").trim();
    const batchCell = mapping.batchNo ? (r[mapping.batchNo] || "").trim() : "";
    if (!qtyCell && !batchCell) return;

    const barcode = mapping.barcode ? (r[mapping.barcode] || "").trim() || null : null;
    const qtyRaw = parseImportNumber(r[mapping.quantity]);
    const mrpVal = mapping.mrp ? parseImportNumber(r[mapping.mrp]) : null;
    const rateVal = mapping.rate ? parseImportNumber(r[mapping.rate]) ?? 0 : 0;
    const batchNo = mapping.batchNo && r[mapping.batchNo] ? r[mapping.batchNo].trim() : "";
    const expRaw = mapping.expiryDate ? (r[mapping.expiryDate] || "").trim() : "";
    const expiryDate = expRaw ? normalizeExpiryDate(expRaw) : "";

    let issue: string | null = null;
    if (qtyRaw === null) issue = "मात्रा नहीं पढ़ पाए (0 मानी जाएगी)";
    else if (qtyRaw < 0) issue = "मात्रा माइनस है (0 मानी जाएगी)";
    else if (expRaw && !expiryDate) issue = `एक्सपायरी "${expRaw}" नहीं पढ़ पाए, बैच नहीं बनेगा`;
    else if (batchNo && !expRaw) issue = "बैच है पर एक्सपायरी नहीं, बैच नहीं बनेगा";
    else if (expiryDate && expiryDate < today) issue = "एक्सपायर हो चुकी दवा (बिक्री बंद रहेगी)";
    if (issue) issueCount++;

    const catMatch = match(itemName, barcode);
    const row: ParsedImportPreviewRow = {
      rowIndex: idx + 1,
      itemName,
      batchNo,
      expiryDate,
      quantity: Math.max(0, Math.round(qtyRaw ?? 0)),
      mrp: mrpVal,
      rate: rateVal,
      barcode,
      matchedCatalogItemId: catMatch?.id || null,
      matchedLabel: catMatch ? `${catMatch.nameHi}${catMatch.brand ? ` (${catMatch.brand})` : ""}` : null,
      issue,
    };

    if (catMatch) matched.push(row);
    else unmatched.push(row);
  });

  return { matched, unmatched, issueCount };
}

/* ------------------------------ commit ------------------------------ */

/**
 * Saves matched rows into shop stock and batches, and records the update in the stock log
 * (that log gives the shop's "stock last updated" date).
 *
 * - Several rows of one medicine (one per batch, as Marg exports) add up to its total stock.
 * - replaceBatches (file imports): the file is this medicine's full closing stock, so its other
 *   batches that are not in the file go to 0. Off for a hand entry of one batch.
 * - A batch is created only with a readable expiry; an existing batch is updated without one.
 * - Medicines not in the file are left as they were.
 */
export function commitStockImport(
  state: DatabaseState,
  params: {
    shopId: string;
    matched: ParsedImportPreviewRow[];
    unmatchedToSubmit?: ParsedImportPreviewRow[];
    source?: StockImportSource;
    fileName?: string | null;
    replaceBatches?: boolean;
    rowsTotal?: number;
    issueCount?: number;
  }
): {
  updatedCount: number;
  submittedCatalogCount: number;
  submissions: CatalogSubmission[];
  log: StockImportLog;
} {
  if (!state.stockBatches) state.stockBatches = [];
  if (!state.stockMovements) state.stockMovements = [];
  if (!state.catalogSubmissions) state.catalogSubmissions = [];
  if (!state.stockImportLogs) state.stockImportLogs = [];

  const source = params.source || "excel";
  const replaceBatches = params.replaceBatches ?? source !== "manual";
  const nowIso = new Date().toISOString();
  const importRef = makeId("imp");
  const known = new Set(state.catalogItems.map((c) => c.id));

  const groups = new Map<string, ParsedImportPreviewRow[]>();
  for (const row of params.matched) {
    if (!row.matchedCatalogItemId || !known.has(row.matchedCatalogItemId)) continue;
    const arr = groups.get(row.matchedCatalogItemId) || [];
    arr.push(row);
    groups.set(row.matchedCatalogItemId, arr);
  }

  let updatedCount = 0;
  for (const [catalogItemId, rows] of groups) {
    const prev = state.shopStock.find((s) => s.shopId === params.shopId && s.catalogItemId === catalogItemId);
    const prevQty = prev?.quantity ?? 0;
    const itemBatches = () =>
      state.stockBatches!.filter((b) => b.shopId === params.shopId && b.catalogItemId === catalogItemId);

    // Same batch on two rows → add up
    const byBatch = new Map<string, { batchNo: string; qty: number; expiry: string; rate: number; mrp: number | null }>();
    for (const r of rows) {
      if (!r.batchNo) continue;
      const key = r.batchNo.toLowerCase();
      const cur = byBatch.get(key);
      if (cur) {
        cur.qty += r.quantity;
        cur.expiry = cur.expiry || r.expiryDate;
        cur.rate = r.rate || cur.rate;
        cur.mrp = r.mrp ?? cur.mrp;
      } else {
        byBatch.set(key, { batchNo: r.batchNo, qty: r.quantity, expiry: r.expiryDate, rate: r.rate, mrp: r.mrp });
      }
    }

    const touched: StockBatch[] = [];
    if (byBatch.size > 0 && replaceBatches) {
      for (const b of itemBatches()) {
        if (!byBatch.has(b.batchNo.toLowerCase()) && b.quantity !== 0) {
          b.quantity = 0;
          b.updatedAt = nowIso;
        }
      }
    }
    for (const [key, v] of byBatch) {
      const existing = itemBatches().find((b) => b.batchNo.toLowerCase() === key);
      if (existing) {
        existing.quantity = v.qty;
        existing.expiryDate = v.expiry || existing.expiryDate;
        existing.purchaseRate = v.rate || existing.purchaseRate;
        existing.mrp = v.mrp ?? existing.mrp;
        existing.updatedAt = nowIso;
        touched.push(existing);
      } else if (v.expiry) {
        const created: StockBatch = {
          id: makeId("bat"),
          shopId: params.shopId,
          catalogItemId,
          batchNo: v.batchNo,
          expiryDate: v.expiry,
          quantity: v.qty,
          purchaseRate: v.rate,
          mrp: v.mrp,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        state.stockBatches.push(created);
        touched.push(created);
      }
    }

    const fileTotal = rows.reduce((s, r) => s + r.quantity, 0);
    const total =
      !replaceBatches && touched.length > 0 ? itemBatches().reduce((s, b) => s + b.quantity, 0) : fileTotal;
    const mrp = rows.map((r) => r.mrp).find((x) => x !== null && x !== undefined);

    upsertShopStock(state, params.shopId, catalogItemId, total, "admin", mrp ?? prev?.price ?? null);

    state.stockMovements.push({
      id: makeId("mov"),
      shopId: params.shopId,
      catalogItemId,
      batchId: touched.length === 1 ? touched[0].id : null,
      change: total - prevQty,
      reason: source === "manual" ? "manual" : "import",
      refId: importRef,
      createdAt: nowIso,
    });
    updatedCount++;
  }

  const submissions: CatalogSubmission[] = [];
  // Same medicine already waiting for admin (from last week's file) is not sent again
  const seenNames = new Set<string>(
    state.catalogSubmissions
      .filter((c) => c.shopId === params.shopId && c.status === "pending")
      .map((c) => normalizeItemName(c.nameEn || c.nameHi))
  );
  for (const u of params.unmatchedToSubmit || []) {
    const key = normalizeItemName(u.itemName);
    if (!key || seenNames.has(key)) continue;
    seenNames.add(key);
    const sub: CatalogSubmission = {
      id: makeId("catsub"),
      shopId: params.shopId,
      nameHi: u.itemName,
      nameEn: u.itemName,
      brand: "",
      category: "Medical",
      sizeValue: 1,
      sizeUnit: "pcs",
      mrp: u.mrp,
      barcode: u.barcode,
      status: "pending",
      reviewedBy: null,
      reviewedAt: null,
      createdAt: nowIso,
    };
    state.catalogSubmissions.push(sub);
    submissions.push(sub);
  }

  const log: StockImportLog = {
    id: makeId("stkimp"),
    shopId: params.shopId,
    source,
    fileName: params.fileName ? String(params.fileName).slice(0, 200) : null,
    rowsTotal: params.rowsTotal ?? params.matched.length + (params.unmatchedToSubmit?.length || 0),
    rowsUpdated: updatedCount,
    rowsUnmatched: params.unmatchedToSubmit?.length || 0,
    rowsWithIssues: params.issueCount ?? 0,
    createdAt: nowIso,
  };
  state.stockImportLogs.push(log);

  return {
    updatedCount,
    submittedCatalogCount: submissions.length,
    submissions,
    log,
  };
}

/** "Stock last updated" for a shop, from its newest stock log. */
export function getStockUpdateStatus(state: DatabaseState, shopId: string, nowIso?: string) {
  const logs = (state.stockImportLogs || [])
    .filter((l) => l.shopId === shopId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const last = logs[0] || null;
  const now = new Date(nowIso || new Date().toISOString()).getTime();
  const daysSince = last ? Math.floor((now - new Date(last.createdAt).getTime()) / 86_400_000) : null;
  return {
    lastUpdatedAt: last?.createdAt || null,
    lastSource: last?.source || null,
    daysSince,
    /** Weekly stock: older than 7 days (or never) needs an update. */
    isStale: daysSince === null || daysSince > 7,
    recent: logs.slice(0, 10),
  };
}

/** How surely a header names a field (≥60: a known name for it; 1–59: partial; 0: no). */
export function headerMatchScore(field: keyof ImportColumnMapping, header: string): number {
  return headerScore(field, header);
}
