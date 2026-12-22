import { makeId, upsertShopStock } from "@/lib/store";
import type { CatalogSubmission, DatabaseState } from "@/lib/types";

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
}

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === sep && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseImportTable(text: string): {
  headers: string[];
  rows: Record<string, string>[];
} {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { headers: [], rows: [] };

  const sep = lines[0].includes("\t") ? "\t" : ",";
  const headers = splitCsvLine(lines[0], sep).map((h) => h.replace(/^"|"$/g, "").trim());
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const vals = splitCsvLine(lines[i], sep).map((v) => v.replace(/^"|"$/g, "").trim());
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = vals[idx] || "";
    });
    rows.push(rec);
  }
  return { headers, rows };
}

/** Auto-guess column names exported from Marg, Busy, Tally, or custom Excel/CSV. */
export function autoGuessImportMapping(headers: string[]): ImportColumnMapping {
  const findCol = (patterns: RegExp[]) =>
    headers.find((h) => patterns.some((p) => p.test(h.trim().toLowerCase()))) || "";

  return {
    itemName:
      findCol([/^item\s*name$/, /^product/, /^particulars/, /^medicine/, /^name/, /item/]) ||
      headers[0] ||
      "",
    batchNo: findCol([/^batch/, /batch\s*no/, /lot/]) || undefined,
    expiryDate: findCol([/^exp/, /expiry/, /exp\s*date/]) || undefined,
    quantity:
      findCol([/^qty$/, /^quantity/, /^closing\s*stock/, /^stock/, /^bal/]) ||
      headers[1] ||
      "",
    mrp: findCol([/^mrp/]) || undefined,
    rate: findCol([/pur.*rate/, /^rate$/, /^cost/, /p\.rate/]) || undefined,
    barcode: findCol([/barcode/, /^ean/, /^upc/]) || undefined,
    hsn: findCol([/^hsn/]) || undefined,
    gstRate: findCol([/^gst/, /tax\s*%/]) || undefined,
  };
}

function normalizeExpiryDate(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // Handle MM/YY or MM/YYYY common in Marg/Busy pharmacy exports
  const mmYyyy = s.match(/^(\d{1,2})[\/\-](\d{4})$/);
  if (mmYyyy) {
    return `${mmYyyy[2]}-${mmYyyy[1].padStart(2, "0")}-28`;
  }
  const mmYy = s.match(/^(\d{1,2})[\/\-](\d{2})$/);
  if (mmYy) {
    return `20${mmYy[2]}-${mmYy[1].padStart(2, "0")}-28`;
  }
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export function previewStockImport(
  state: DatabaseState,
  rows: Record<string, string>[],
  mapping: ImportColumnMapping
): {
  matched: ParsedImportPreviewRow[];
  unmatched: ParsedImportPreviewRow[];
} {
  const matched: ParsedImportPreviewRow[] = [];
  const unmatched: ParsedImportPreviewRow[] = [];

  rows.forEach((r, idx) => {
    const itemName = (r[mapping.itemName] || "").trim();
    if (!itemName) return;

    const barcode = mapping.barcode ? (r[mapping.barcode] || "").trim() || null : null;
    const qtyNum = Math.max(0, Math.round(Number(r[mapping.quantity] || 0) || 0));
    const mrpVal = mapping.mrp && r[mapping.mrp] ? Number(r[mapping.mrp]) || null : null;
    const rateVal = mapping.rate && r[mapping.rate] ? Number(r[mapping.rate]) || 0 : 0;
    const batchNo = mapping.batchNo && r[mapping.batchNo] ? r[mapping.batchNo].trim() : "";
    const expiryDate =
      mapping.expiryDate && r[mapping.expiryDate] ? normalizeExpiryDate(r[mapping.expiryDate]) : "";

    const normName = itemName.toLowerCase();
    const catMatch = state.catalogItems.find(
      (c) =>
        (barcode && c.barcode === barcode) ||
        c.nameEn.toLowerCase() === normName ||
        c.nameHi.toLowerCase() === normName ||
        c.aliases.some((a) => a.toLowerCase() === normName)
    );

    const row: ParsedImportPreviewRow = {
      rowIndex: idx + 1,
      itemName,
      batchNo,
      expiryDate,
      quantity: qtyNum,
      mrp: mrpVal,
      rate: rateVal,
      barcode,
      matchedCatalogItemId: catMatch?.id || null,
      matchedLabel: catMatch ? `${catMatch.nameHi} (${catMatch.brand})` : null,
    };

    if (catMatch) matched.push(row);
    else unmatched.push(row);
  });

  return { matched, unmatched };
}

/**
 * Commit matched rows to shop_stock + stock_batch (re-import updates quantities, never duplicates).
 * Optionally submits unmatched rows to catalog_submission.
 */
export function commitStockImport(
  state: DatabaseState,
  params: {
    shopId: string;
    matched: ParsedImportPreviewRow[];
    unmatchedToSubmit?: ParsedImportPreviewRow[];
  }
): {
  updatedCount: number;
  submittedCatalogCount: number;
  submissions: CatalogSubmission[];
} {
  if (!state.stockBatches) state.stockBatches = [];
  if (!state.stockMovements) state.stockMovements = [];
  if (!state.catalogSubmissions) state.catalogSubmissions = [];

  const nowIso = new Date().toISOString();
  const importRef = makeId("imp");
  let updatedCount = 0;

  for (const row of params.matched) {
    if (!row.matchedCatalogItemId) continue;
    const prev = state.shopStock.find(
      (s) => s.shopId === params.shopId && s.catalogItemId === row.matchedCatalogItemId
    );
    const prevQty = prev?.quantity ?? 0;

    // Re-import sets/updates quantity cleanly (never creates duplicate shop_stock rows)
    upsertShopStock(
      state,
      params.shopId,
      row.matchedCatalogItemId,
      row.quantity,
      "admin",
      row.mrp ?? prev?.price ?? null
    );

    let batchId: string | null = null;
    if (row.batchNo) {
      const existingBatch = state.stockBatches.find(
        (b) =>
          b.shopId === params.shopId &&
          b.catalogItemId === row.matchedCatalogItemId &&
          b.batchNo.toLowerCase() === row.batchNo.toLowerCase()
      );
      if (existingBatch) {
        existingBatch.quantity = row.quantity;
        existingBatch.expiryDate = row.expiryDate || existingBatch.expiryDate;
        existingBatch.purchaseRate = row.rate || existingBatch.purchaseRate;
        existingBatch.mrp = row.mrp ?? existingBatch.mrp;
        existingBatch.updatedAt = nowIso;
        batchId = existingBatch.id;
      } else {
        const createdBatch = {
          id: makeId("bat"),
          shopId: params.shopId,
          catalogItemId: row.matchedCatalogItemId,
          batchNo: row.batchNo,
          expiryDate: row.expiryDate || normalizeExpiryDate(""),
          quantity: row.quantity,
          purchaseRate: row.rate,
          mrp: row.mrp,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        state.stockBatches.push(createdBatch);
        batchId = createdBatch.id;
      }
    }

    state.stockMovements.push({
      id: makeId("mov"),
      shopId: params.shopId,
      catalogItemId: row.matchedCatalogItemId,
      batchId,
      change: row.quantity - prevQty,
      reason: "import",
      refId: importRef,
      createdAt: nowIso,
    });
    updatedCount++;
  }

  const submissions: CatalogSubmission[] = [];
  for (const u of params.unmatchedToSubmit || []) {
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

  return {
    updatedCount,
    submittedCatalogCount: submissions.length,
    submissions,
  };
}
