import crypto from "node:crypto";
import type { PoolClient } from "pg";
import { getDataBackend, getPool } from "@/db";
import { getStore, saveStore } from "@/lib/store";
import { listCatalogItems } from "@/lib/repo/catalog";
import { getStockUpdateStatus } from "@/lib/pharmacy/import";
import type {
  Bill,
  CatalogSubmission,
  DatabaseState,
  KhataEntry,
  PrescriptionAccessLog,
  PrescriptionUpload,
  PurchaseInvoice,
  ScheduleH1Entry,
  Shop,
  ShopStock,
  StockBatch,
  StockImportLog,
  StockImportProfile,
  StockMovement,
} from "@/lib/types";

/**
 * Pharmacy on Supabase: bills (GST, FEFO), returns, purchases, Schedule H1 register,
 * weekly stock import (Marg / Busy / Tally / Excel / CSV or by hand) and its log.
 *
 * The billing rules live in src/lib/pharmacy/* and work on an in-memory DatabaseState. On
 * Supabase we load just this shop's rows into such a state, run the same rules, then write back
 * only what changed, all inside one transaction holding a per-shop lock (so two bills at the
 * same moment cannot get the same invoice number or sell the same batch twice).
 */

export interface PharmacyGstSettings {
  gstin: string | null;
  state: string;
  invoicePrefix: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Tracked =
  | "stockBatches"
  | "bills"
  | "stockMovements"
  | "scheduleH1Register"
  | "purchaseInvoices"
  | "shopStock"
  | "khataEntries"
  | "catalogSubmissions"
  | "prescriptionUploads"
  | "prescriptionAccessLogs"
  | "stockImportLogs"
  | "stockImportProfiles";

const TRACKED: Tracked[] = [
  "stockBatches",
  "bills",
  "stockMovements",
  "scheduleH1Register",
  "purchaseInvoices",
  "shopStock",
  "khataEntries",
  "catalogSubmissions",
  "prescriptionUploads",
  "prescriptionAccessLogs",
  "stockImportLogs",
  "stockImportProfiles",
];

const iso = (v: Date | string | null | undefined): string | null =>
  v === null || v === undefined ? null : v instanceof Date ? v.toISOString() : String(v);
const day = (v: Date | string | null | undefined): string =>
  v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? "").slice(0, 10);
const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

/* ----------------------------- loading ----------------------------- */

/** Runs thunks one at a time (a single pg client cannot run queries in parallel). */
async function sequential<T extends readonly (() => Promise<unknown>)[]>(
  thunks: T
): Promise<{ [K in keyof T]: Awaited<ReturnType<T[K]>> }> {
  const out: unknown[] = [];
  for (const t of thunks) out.push(await t());
  return out as { [K in keyof T]: Awaited<ReturnType<T[K]>> };
}

async function loadShopSlice(client: PoolClient, shop: Shop): Promise<DatabaseState> {
  const q = <T extends Record<string, unknown>>(sql: string) => () =>
    client.query<T>(sql, [shop.id]).then((r) => r.rows);

  const [gstRows, batchRows, movRows, billRows, lineRows, purRows, h1Rows, stockRows, rxRows, impRows, subRows] = await sequential([
    q(`SELECT gstin, state, invoice_prefix FROM public.shop WHERE id = $1`),
    q(`SELECT * FROM public.stock_batch WHERE shop_id = $1`),
    q(`SELECT * FROM public.stock_movement WHERE shop_id = $1 ORDER BY created_at DESC LIMIT 500`),
    q(`SELECT * FROM public.bill WHERE shop_id = $1`),
    q(`SELECT bl.* FROM public.bill_line bl JOIN public.bill b ON b.id = bl.bill_id WHERE b.shop_id = $1
       ORDER BY bl.line_no NULLS LAST, bl.id`),
    q(`SELECT * FROM public.purchase_invoice WHERE shop_id = $1`),
    q(`SELECT * FROM public.schedule_h1_register WHERE shop_id = $1`),
    q(`SELECT * FROM public.shop_stock WHERE shop_id = $1`),
    q(`SELECT * FROM public.prescription_upload WHERE shop_id = $1`),
    q(`SELECT * FROM public.stock_import_log WHERE shop_id = $1 ORDER BY created_at DESC LIMIT 20`),
    q(`SELECT id, name_hi, name_en, mrp, barcode, status, created_at FROM public.catalog_submission
       WHERE shop_id = $1 AND status = 'pending' ORDER BY created_at DESC LIMIT 5000`),
  ] as const);

  // stock_import_profile comes from a later SQL file; until it is run, the shop simply has no saved layout.
  const hasProfileTable = (
    await client.query<{ ok: boolean }>(`SELECT to_regclass('public.stock_import_profile') IS NOT NULL AS ok`)
  ).rows[0]?.ok;
  const profRows = hasProfileTable
    ? (await client.query<Record<string, unknown>>(`SELECT * FROM public.stock_import_profile WHERE shop_id = $1`, [shop.id])).rows
    : [];

  const g = gstRows[0] || {};
  const shopWithGst: Shop = {
    ...shop,
    gstin: (g.gstin as string | null) ?? shop.gstin ?? null,
    state: (g.state as string) || shop.state || "Uttar Pradesh",
    invoicePrefix: (g.invoice_prefix as string) || shop.invoicePrefix || "DY",
  };

  const linesByBill = new Map<string, Bill["lines"]>();
  for (const l of lineRows) {
    const arr = linesByBill.get(String(l.bill_id)) || [];
    arr.push({
      catalogItemId: (l.catalog_item_id as string | null) ?? null,
      itemName: String(l.item_name),
      quantity: num(l.quantity),
      unitPrice: num(l.unit_price),
      lineTotal: num(l.line_total),
      batchId: (l.batch_id as string | null) ?? null,
      batchNo: (l.batch_no as string | null) ?? null,
      expiryDate: l.expiry_date ? day(l.expiry_date as Date) : null,
      hsn: (l.hsn as string | null) ?? null,
      gstRate: num(l.gst_rate),
      cgst: num(l.cgst),
      sgst: num(l.sgst),
      igst: num(l.igst),
      purchaseRate: numOrNull(l.purchase_rate),
    });
    linesByBill.set(String(l.bill_id), arr);
  }

  const bills: Bill[] = billRows.map((b) => ({
    id: String(b.id),
    shopId: shop.id,
    invoiceNo: (b.invoice_no as string) || undefined,
    status: ((b.status as Bill["status"]) || "completed") as Bill["status"],
    customerName: (b.customer_name as string | null) ?? null,
    customerPhone: (b.customer_phone as string | null) ?? null,
    customerState: (b.customer_state as string | null) ?? null,
    lines: linesByBill.get(String(b.id)) || [],
    subtotal: num(b.subtotal),
    cgstTotal: num(b.cgst_total),
    sgstTotal: num(b.sgst_total),
    igstTotal: num(b.igst_total),
    total: num(b.total),
    totalInWords: (b.total_in_words as string) || undefined,
    payment: b.payment as Bill["payment"],
    returnedAt: iso(b.returned_at as Date | null),
    returnReason: (b.return_reason as string | null) ?? null,
    shareToken: (b.share_token as string) || undefined,
    createdAt: iso(b.created_at as Date)!,
  }));

  const state = {
    shops: [shopWithGst],
    catalogItems: await listCatalogItems(),
    shopStock: stockRows.map(
      (r): ShopStock => ({
        id: String(r.id),
        shopId: shop.id,
        catalogItemId: String(r.catalog_item_id),
        quantity: r.quantity === null ? null : Number(r.quantity),
        price: numOrNull(r.price),
        updatedAt: iso(r.updated_at as Date)!,
        source: r.source as ShopStock["source"],
      })
    ),
    stockBatches: batchRows.map(
      (r): StockBatch => ({
        id: String(r.id),
        shopId: shop.id,
        catalogItemId: String(r.catalog_item_id),
        batchNo: String(r.batch_no),
        expiryDate: day(r.expiry_date as Date),
        quantity: num(r.quantity),
        purchaseRate: num(r.purchase_rate),
        mrp: numOrNull(r.mrp),
        createdAt: iso(r.created_at as Date)!,
        updatedAt: iso(r.updated_at as Date)!,
      })
    ),
    stockMovements: movRows.map(
      (r): StockMovement => ({
        id: String(r.id),
        shopId: shop.id,
        catalogItemId: String(r.catalog_item_id),
        batchId: (r.batch_id as string | null) ?? null,
        change: num(r.change),
        reason: r.reason as StockMovement["reason"],
        refId: (r.ref_id as string | null) ?? null,
        overrideReason: (r.override_reason as string | null) ?? null,
        createdAt: iso(r.created_at as Date)!,
      })
    ),
    bills,
    purchaseInvoices: purRows.map(
      (r): PurchaseInvoice => ({
        id: String(r.id),
        shopId: shop.id,
        supplierName: String(r.supplier_name),
        invoiceNo: String(r.invoice_no),
        invoiceDate: day(r.invoice_date as Date),
        lines: (r.lines as PurchaseInvoice["lines"]) || [],
        totalCost: num(r.total_cost),
        createdAt: iso(r.created_at as Date)!,
      })
    ),
    scheduleH1Register: h1Rows.map(
      (r): ScheduleH1Entry => ({
        id: String(r.id),
        shopId: shop.id,
        billId: String(r.bill_id),
        catalogItemId: (r.catalog_item_id as string | null) ?? null,
        medicineName: String(r.medicine_name),
        patientName: String(r.patient_name),
        doctorName: String(r.doctor_name),
        doctorRegNo: String(r.doctor_reg_no),
        quantity: num(r.quantity),
        dispensedOn: iso(r.dispensed_on as Date)!,
        retainUntil: iso(r.retain_until as Date)!,
        createdAt: iso(r.created_at as Date)!,
      })
    ),
    prescriptionUploads: rxRows.map(
      (r): PrescriptionUpload => ({
        id: String(r.id),
        buyerId: (r.buyer_id as string | null) ?? null,
        shopId: shop.id,
        patientName: String(r.patient_name),
        consentAt: iso(r.consent_at as Date)!,
        filePath: String(r.file_path),
        mimeType: String(r.mime_type),
        pharmacyConfirmedAt: iso(r.pharmacy_confirmed_at as Date | null),
        pharmacyConfirmedBy: (r.pharmacy_confirmed_by as string | null) ?? null,
        expiresAt: iso(r.expires_at as Date)!,
        deletedAt: iso(r.deleted_at as Date | null),
        createdAt: iso(r.created_at as Date)!,
      })
    ),
    stockImportProfiles: profRows.map(
      (r): StockImportProfile => ({
        id: String(r.id),
        shopId: shop.id,
        headers: (r.headers as string[]) || [],
        mapping: (r.mapping as Record<string, string>) || {},
        expiryFormat: (r.expiry_format as string | null) ?? null,
        source: (r.source as StockImportProfile["source"]) || "excel",
        confirmedAt: iso(r.confirmed_at as Date)!,
        updatedAt: iso(r.updated_at as Date)!,
      })
    ),
    stockImportLogs: impRows.map(
      (r): StockImportLog => ({
        id: String(r.id),
        shopId: shop.id,
        source: r.source as StockImportLog["source"],
        fileName: (r.file_name as string | null) ?? null,
        rowsTotal: num(r.rows_total),
        rowsUpdated: num(r.rows_updated),
        rowsUnmatched: num(r.rows_unmatched),
        rowsWithIssues: num(r.rows_with_issues),
        createdAt: iso(r.created_at as Date)!,
      })
    ),
    prescriptionAccessLogs: [] as PrescriptionAccessLog[],
    khataEntries: [] as KhataEntry[],
    // Pending ones only, so a weekly re-import does not send the same new medicine to admin again.
    catalogSubmissions: subRows.map(
      (r): CatalogSubmission => ({
        id: String(r.id),
        shopId: shop.id,
        nameHi: String(r.name_hi),
        nameEn: String(r.name_en),
        brand: "",
        category: "Medical",
        sizeValue: 1,
        sizeUnit: "pcs",
        mrp: numOrNull(r.mrp),
        barcode: (r.barcode as string | null) ?? null,
        status: "pending",
        reviewedBy: null,
        reviewedAt: null,
        createdAt: iso(r.created_at as Date)!,
      })
    ),
  };
  return state as unknown as DatabaseState;
}

/* ----------------------------- saving ----------------------------- */

type Snapshot = Record<Tracked, Map<string, string>> & { gst: string };

function snapshotOf(state: DatabaseState, shopId: string): Snapshot {
  const snap = {} as Snapshot;
  for (const key of TRACKED) {
    const m = new Map<string, string>();
    for (const item of ((state[key] as Array<{ id: string }> | undefined) || [])) m.set(item.id, JSON.stringify(item));
    snap[key] = m;
  }
  snap.gst = JSON.stringify(gstOf(state, shopId));
  return snap;
}

function gstOf(state: DatabaseState, shopId: string): PharmacyGstSettings {
  const s = state.shops.find((x) => x.id === shopId);
  return { gstin: s?.gstin ?? null, state: s?.state || "Uttar Pradesh", invoicePrefix: s?.invoicePrefix || "DY" };
}

/** Rows that are new or changed since the snapshot, per collection. */
function diff(state: DatabaseState, snap: Snapshot) {
  const out = {} as Record<Tracked, { added: Array<Record<string, unknown>>; changed: Array<Record<string, unknown>> }>;
  for (const key of TRACKED) {
    const added: Array<Record<string, unknown>> = [];
    const changed: Array<Record<string, unknown>> = [];
    for (const item of ((state[key] as Array<{ id: string }> | undefined) || [])) {
      const before = snap[key].get(item.id);
      if (before === undefined) added.push(item as unknown as Record<string, unknown>);
      else if (before !== JSON.stringify(item)) changed.push(item as unknown as Record<string, unknown>);
    }
    out[key] = { added, changed };
  }
  return out;
}

/**
 * The billing rules make ids like "bill_ab12"; Supabase columns are UUID. Give every new row a
 * UUID and rewrite references to it (bill lines -> batch, movements -> batch/bill, H1 -> bill)
 * in the live objects too, so the API response (PDF link, bill id) uses the stored ids.
 */
function assignUuids(changes: ReturnType<typeof diff>, state: DatabaseState) {
  const idMap = new Map<string, string>();
  for (const key of TRACKED) {
    for (const item of changes[key].added) {
      const id = String(item.id);
      if (!UUID_RE.test(id)) idMap.set(id, crypto.randomUUID());
    }
  }
  if (idMap.size === 0) return;
  // One pass per object (a weekly stock file can add thousands of rows at once).
  const idRe = /"([A-Za-z0-9]+_[A-Za-z0-9]+)"/g;
  const rewrite = (obj: Record<string, unknown>) => {
    const json = JSON.stringify(obj);
    if (!json.includes("_")) return;
    const next = json.replace(idRe, (m, id: string) => (idMap.has(id) ? JSON.stringify(idMap.get(id)) : m));
    if (next !== json) Object.assign(obj, JSON.parse(next));
  };
  for (const key of TRACKED) {
    for (const item of ((state[key] as unknown as Array<Record<string, unknown>> | undefined) || [])) rewrite(item);
  }
}

/** Runs `sql` (which reads rows from $1::jsonb) in chunks: one query per 500 rows, not per row. */
async function bulk(client: PoolClient, sql: string, rows: Array<Record<string, unknown>>, chunk = 500) {
  for (let i = 0; i < rows.length; i += chunk) {
    await client.query(sql, [JSON.stringify(rows.slice(i, i + chunk))]);
  }
}

async function persist(client: PoolClient, shopId: string, state: DatabaseState, snap: Snapshot) {
  const changes = diff(state, snap);
  assignUuids(changes, state);

  const gst = gstOf(state, shopId);
  if (JSON.stringify(gst) !== snap.gst) {
    await client.query(`UPDATE public.shop SET gstin = $2, state = $3, invoice_prefix = $4, updated_at = NOW() WHERE id = $1`, [
      shopId,
      gst.gstin,
      gst.state,
      gst.invoicePrefix,
    ]);
  }

  // Batches first (bill lines and movements point at them).
  await bulk(
    client,
    `INSERT INTO public.stock_batch (id, shop_id, catalog_item_id, batch_no, expiry_date, quantity, purchase_rate, mrp, created_at, updated_at)
     SELECT r.id, r.shop_id, r.catalog_item_id, r.batch_no, r.expiry_date, r.quantity, r.purchase_rate, r.mrp, r.created_at, r.updated_at
     FROM jsonb_to_recordset($1::jsonb) AS r(id uuid, shop_id uuid, catalog_item_id uuid, batch_no text, expiry_date date,
       quantity int, purchase_rate numeric, mrp numeric, created_at timestamptz, updated_at timestamptz)
     ON CONFLICT (id) DO UPDATE SET quantity = EXCLUDED.quantity, purchase_rate = EXCLUDED.purchase_rate,
       mrp = EXCLUDED.mrp, expiry_date = EXCLUDED.expiry_date, updated_at = EXCLUDED.updated_at`,
    ([...changes.stockBatches.added, ...changes.stockBatches.changed] as unknown as StockBatch[]).map((b) => ({
      id: b.id,
      shop_id: shopId,
      catalog_item_id: b.catalogItemId,
      batch_no: b.batchNo,
      expiry_date: b.expiryDate,
      quantity: Math.round(b.quantity),
      purchase_rate: b.purchaseRate,
      mrp: b.mrp,
      created_at: b.createdAt || new Date().toISOString(),
      updated_at: b.updatedAt || new Date().toISOString(),
    }))
  );

  for (const b of changes.bills.added as unknown as Bill[]) {
    await client.query(
      `INSERT INTO public.bill (id, shop_id, customer_name, customer_phone, total, payment, created_at, invoice_no, status,
         customer_state, subtotal, cgst_total, sgst_total, igst_total, total_in_words, returned_at, return_reason, share_token)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        b.id,
        shopId,
        b.customerName,
        b.customerPhone,
        b.total,
        b.payment,
        b.createdAt,
        b.invoiceNo || null,
        b.status || "completed",
        b.customerState || null,
        b.subtotal ?? 0,
        b.cgstTotal ?? 0,
        b.sgstTotal ?? 0,
        b.igstTotal ?? 0,
        b.totalInWords || null,
        b.returnedAt || null,
        b.returnReason || null,
        b.shareToken || null,
      ]
    );
    let lineNo = 0;
    for (const l of b.lines) {
      lineNo += 1;
      await client.query(
        `INSERT INTO public.bill_line (bill_id, catalog_item_id, item_name, quantity, unit_price, line_total, batch_id, batch_no,
           expiry_date, hsn, gst_rate, cgst, sgst, igst, purchase_rate, line_no)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::date,$10,$11,$12,$13,$14,$15,$16)`,
        [
          b.id,
          l.catalogItemId && UUID_RE.test(l.catalogItemId) ? l.catalogItemId : null,
          l.itemName,
          l.quantity,
          l.unitPrice,
          l.lineTotal,
          l.batchId && UUID_RE.test(l.batchId) ? l.batchId : null,
          l.batchNo || null,
          l.expiryDate || null,
          l.hsn || null,
          l.gstRate ?? 0,
          l.cgst ?? 0,
          l.sgst ?? 0,
          l.igst ?? 0,
          l.purchaseRate ?? null,
          lineNo,
        ]
      );
    }
  }
  for (const b of changes.bills.changed as unknown as Bill[]) {
    await client.query(
      `UPDATE public.bill SET status = $3, returned_at = $4, return_reason = $5 WHERE id = $1 AND shop_id = $2`,
      [b.id, shopId, b.status || "completed", b.returnedAt || null, b.returnReason || null]
    );
  }

  await bulk(
    client,
    `INSERT INTO public.stock_movement (id, shop_id, catalog_item_id, batch_id, change, reason, ref_id, override_reason, created_at)
     SELECT r.id, r.shop_id, r.catalog_item_id, r.batch_id, r.change, r.reason, r.ref_id, r.override_reason, r.created_at
     FROM jsonb_to_recordset($1::jsonb) AS r(id uuid, shop_id uuid, catalog_item_id uuid, batch_id uuid, change int,
       reason text, ref_id text, override_reason text, created_at timestamptz)`,
    (changes.stockMovements.added as unknown as StockMovement[]).map((m) => ({
      id: m.id,
      shop_id: shopId,
      catalog_item_id: m.catalogItemId,
      batch_id: m.batchId && UUID_RE.test(m.batchId) ? m.batchId : null,
      change: Math.round(m.change),
      reason: m.reason,
      ref_id: m.refId,
      override_reason: m.overrideReason || null,
      created_at: m.createdAt,
    }))
  );

  for (const h of changes.scheduleH1Register.added as unknown as ScheduleH1Entry[]) {
    await client.query(
      `INSERT INTO public.schedule_h1_register (id, shop_id, bill_id, catalog_item_id, medicine_name, patient_name, doctor_name,
         doctor_reg_no, quantity, dispensed_on, retain_until, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        h.id,
        shopId,
        h.billId,
        h.catalogItemId && UUID_RE.test(h.catalogItemId) ? h.catalogItemId : null,
        h.medicineName,
        h.patientName,
        h.doctorName,
        h.doctorRegNo,
        h.quantity,
        h.dispensedOn,
        h.retainUntil,
        h.createdAt,
      ]
    );
  }

  for (const p of changes.purchaseInvoices.added as unknown as PurchaseInvoice[]) {
    await client.query(
      `INSERT INTO public.purchase_invoice (id, shop_id, supplier_name, invoice_no, invoice_date, lines, total_cost, created_at)
       VALUES ($1,$2,$3,$4,$5::date,$6::jsonb,$7,$8)`,
      [p.id, shopId, p.supplierName, p.invoiceNo, p.invoiceDate, JSON.stringify(p.lines || []), p.totalCost, p.createdAt]
    );
  }

  await bulk(
    client,
    `INSERT INTO public.shop_stock (shop_id, catalog_item_id, quantity, price, updated_at, source)
     SELECT r.shop_id, r.catalog_item_id, r.quantity, r.price, r.updated_at, r.source
     FROM jsonb_to_recordset($1::jsonb) AS r(shop_id uuid, catalog_item_id uuid, quantity int, price numeric,
       updated_at timestamptz, source text)
     ON CONFLICT (shop_id, catalog_item_id) DO UPDATE SET quantity = EXCLUDED.quantity, price = EXCLUDED.price,
       updated_at = EXCLUDED.updated_at, source = EXCLUDED.source`,
    ([...changes.shopStock.added, ...changes.shopStock.changed] as unknown as ShopStock[]).map((st) => ({
      shop_id: shopId,
      catalog_item_id: st.catalogItemId,
      quantity: st.quantity === null ? null : Math.round(st.quantity),
      price: st.price,
      updated_at: st.updatedAt,
      source: st.source,
    }))
  );

  for (const k of changes.khataEntries.added as unknown as KhataEntry[]) {
    await client.query(
      `INSERT INTO public.khata_entry (id, shop_id, customer_name, amount, direction, note, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [k.id, shopId, k.customerName, k.amount, k.direction, k.note, k.createdAt]
    );
  }

  await bulk(
    client,
    `INSERT INTO public.catalog_submission (id, shop_id, name_hi, name_en, brand, category, size_value, size_unit, mrp, barcode, status, created_at)
     SELECT r.id, r.shop_id, r.name_hi, r.name_en, r.brand, r.category, r.size_value, r.size_unit, r.mrp, r.barcode, 'pending', r.created_at
     FROM jsonb_to_recordset($1::jsonb) AS r(id uuid, shop_id uuid, name_hi text, name_en text, brand text, category text,
       size_value numeric, size_unit text, mrp numeric, barcode text, created_at timestamptz)`,
    (changes.catalogSubmissions.added as unknown as CatalogSubmission[]).map((c) => ({
      id: c.id,
      shop_id: shopId,
      name_hi: c.nameHi,
      name_en: c.nameEn,
      brand: c.brand || "",
      category: c.category || "General",
      size_value: c.sizeValue || 1,
      size_unit: c.sizeUnit || "pcs",
      mrp: c.mrp,
      barcode: c.barcode,
      created_at: c.createdAt,
    }))
  );

  const profiles = [...changes.stockImportProfiles.added, ...changes.stockImportProfiles.changed] as unknown as StockImportProfile[];
  if (profiles.length > 0) {
    const ok = (await client.query<{ ok: boolean }>(`SELECT to_regclass('public.stock_import_profile') IS NOT NULL AS ok`)).rows[0]
      ?.ok;
    if (ok) {
      for (const p of profiles) {
        await client.query(
          `INSERT INTO public.stock_import_profile (id, shop_id, headers, mapping, expiry_format, source, confirmed_at, updated_at)
           VALUES ($1,$2,$3::jsonb,$4::jsonb,$5,$6,$7,$8)
           ON CONFLICT (shop_id) DO UPDATE SET headers = EXCLUDED.headers, mapping = EXCLUDED.mapping,
             expiry_format = EXCLUDED.expiry_format, source = EXCLUDED.source,
             confirmed_at = EXCLUDED.confirmed_at, updated_at = EXCLUDED.updated_at`,
          [p.id, shopId, JSON.stringify(p.headers), JSON.stringify(p.mapping), p.expiryFormat, p.source, p.confirmedAt, p.updatedAt]
        );
      }
    }
  }
  for (const l of changes.stockImportLogs.added as unknown as StockImportLog[]) {
    await client.query(
      `INSERT INTO public.stock_import_log (id, shop_id, source, file_name, rows_total, rows_updated, rows_unmatched,
         rows_with_issues, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [l.id, shopId, l.source, l.fileName, l.rowsTotal, l.rowsUpdated, l.rowsUnmatched, l.rowsWithIssues, l.createdAt]
    );
  }

  for (const r of changes.prescriptionUploads.changed as unknown as PrescriptionUpload[]) {
    await client.query(
      `UPDATE public.prescription_upload SET pharmacy_confirmed_at = $3, pharmacy_confirmed_by = $4, deleted_at = $5
       WHERE id = $1 AND shop_id = $2`,
      [r.id, shopId, r.pharmacyConfirmedAt, r.pharmacyConfirmedBy, r.deletedAt]
    );
  }
  for (const a of changes.prescriptionAccessLogs.added as unknown as PrescriptionAccessLog[]) {
    await client.query(
      `INSERT INTO public.prescription_access_log (id, prescription_id, viewer_role, viewer_id, action, created_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [a.id, a.prescriptionId, a.viewerRole, a.viewerId, a.action, a.createdAt]
    );
  }
}

/* ----------------------------- public API ----------------------------- */

/**
 * Runs `fn` on this shop's pharmacy data and saves what it changed.
 * JSON backend: the whole file store (as before). Supabase: this shop's rows, in one locked transaction.
 * `fn` may return { save: false } in its result to skip saving (read-only or a failed action).
 */
export async function withPharmacyState<T>(
  shop: Shop,
  fn: (state: DatabaseState, shop: Shop) => T | Promise<T>,
  opts: { save: boolean | ((result: T) => boolean) } = { save: true }
): Promise<T> {
  const shouldSave = (r: T) => (typeof opts.save === "function" ? opts.save(r) : opts.save);

  if (getDataBackend() !== "supabase") {
    const state = getStore();
    const fileShop = state.shops.find((s) => s.id === shop.id) || shop;
    if (!state.shops.some((s) => s.id === shop.id)) state.shops.push(fileShop);
    const result = await fn(state, fileShop);
    if (shouldSave(result)) saveStore(state);
    return result;
  }

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    // One writer per shop at a time: invoice numbers and batch quantities stay correct.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`pharmacy:${shop.id}`]);
    const state = await loadShopSlice(client, shop);
    const snap = snapshotOf(state, shop.id);
    const liveShop = state.shops[0];
    const result = await fn(state, liveShop);
    if (shouldSave(result)) await persist(client, shop.id, state, snap);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** "Stock last updated" for a shop (newest stock import log rows). */
export async function getStockUpdateStatusRepo(shopId: string) {
  if (getDataBackend() !== "supabase") return getStockUpdateStatus(getStore(), shopId);
  const { rows } = await getPool().query<Record<string, unknown>>(
    `SELECT * FROM public.stock_import_log WHERE shop_id = $1 ORDER BY created_at DESC LIMIT 10`,
    [shopId]
  );
  const logs: StockImportLog[] = rows.map((r) => ({
    id: String(r.id),
    shopId,
    source: r.source as StockImportLog["source"],
    fileName: (r.file_name as string | null) ?? null,
    rowsTotal: num(r.rows_total),
    rowsUpdated: num(r.rows_updated),
    rowsUnmatched: num(r.rows_unmatched),
    rowsWithIssues: num(r.rows_with_issues),
    createdAt: iso(r.created_at as Date)!,
  }));
  return getStockUpdateStatus({ stockImportLogs: logs } as unknown as DatabaseState, shopId);
}

/** A bill by id (for the shareable PDF link) with its shop id. */
export async function findPharmacyBillRepo(billId: string): Promise<Bill | null> {
  if (getDataBackend() !== "supabase") {
    return getStore().bills.find((b) => b.id === billId) || null;
  }
  if (!UUID_RE.test(billId)) return null;
  const pool = getPool();
  const { rows } = await pool.query<{ shop_id: string }>(`SELECT shop_id FROM public.bill WHERE id = $1`, [billId]);
  if (!rows[0]) return null;
  const client = await pool.connect();
  try {
    const fakeShop = { id: rows[0].shop_id } as Shop;
    const state = await loadShopSlice(client, fakeShop);
    return state.bills.find((b) => b.id === billId) || null;
  } finally {
    client.release();
  }
}

/** Schedule H1 register rows for one shop, or all shops (admin). */
export async function listScheduleH1Repo(shopId: string | null): Promise<ScheduleH1Entry[]> {
  if (getDataBackend() !== "supabase") {
    return (getStore().scheduleH1Register || []).filter((r) => (shopId ? r.shopId === shopId : true));
  }
  const pool = getPool();
  const { rows } = await pool.query<Record<string, unknown>>(
    shopId
      ? `SELECT * FROM public.schedule_h1_register WHERE shop_id = $1 ORDER BY dispensed_on DESC`
      : `SELECT * FROM public.schedule_h1_register ORDER BY dispensed_on DESC LIMIT 5000`,
    shopId ? [shopId] : []
  );
  return rows.map((r) => ({
    id: String(r.id),
    shopId: String(r.shop_id),
    billId: String(r.bill_id),
    catalogItemId: (r.catalog_item_id as string | null) ?? null,
    medicineName: String(r.medicine_name),
    patientName: String(r.patient_name),
    doctorName: String(r.doctor_name),
    doctorRegNo: String(r.doctor_reg_no),
    quantity: num(r.quantity),
    dispensedOn: iso(r.dispensed_on as Date)!,
    retainUntil: iso(r.retain_until as Date)!,
    createdAt: iso(r.created_at as Date)!,
  }));
}

/** GSTIN / state / invoice prefix of a shop (Supabase keeps them in their own columns). */
export async function getPharmacyGstSettingsRepo(shop: Shop): Promise<PharmacyGstSettings> {
  if (getDataBackend() !== "supabase") {
    return { gstin: shop.gstin ?? null, state: shop.state || "Uttar Pradesh", invoicePrefix: shop.invoicePrefix || "DY" };
  }
  const { rows } = await getPool().query<{ gstin: string | null; state: string | null; invoice_prefix: string | null }>(
    `SELECT gstin, state, invoice_prefix FROM public.shop WHERE id = $1`,
    [shop.id]
  );
  const r = rows[0];
  return { gstin: r?.gstin ?? null, state: r?.state || "Uttar Pradesh", invoicePrefix: r?.invoice_prefix || "DY" };
}

/** Whether the stock_import_profile table exists yet (its SQL file may not have been run). */
export async function importProfileTableExistsRepo(): Promise<boolean> {
  if (getDataBackend() !== "supabase") return true;
  const { rows } = await getPool().query<{ ok: boolean }>(
    `SELECT to_regclass('public.stock_import_profile') IS NOT NULL AS ok`
  );
  return Boolean(rows[0]?.ok);
}

/** Forget a shop's saved file layout, so the next upload asks to confirm the columns again. */
export async function deleteImportProfileRepo(shopId: string): Promise<void> {
  if (getDataBackend() !== "supabase") {
    const state = getStore();
    state.stockImportProfiles = (state.stockImportProfiles || []).filter((p) => p.shopId !== shopId);
    saveStore(state);
    return;
  }
  if (!(await importProfileTableExistsRepo())) return;
  await getPool().query(`DELETE FROM public.stock_import_profile WHERE shop_id = $1`, [shopId]);
}
