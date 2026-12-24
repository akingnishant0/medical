import crypto from "node:crypto";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import {
  bill as billTable,
  billLine as billLineTable,
  catalogSubmission as catalogSubmissionTable,
  prescriptionUpload as prescriptionUploadTable,
  purchaseInvoice as purchaseInvoiceTable,
  scheduleH1Register as scheduleH1RegisterTable,
  shop as shopTable,
  shopDocument as shopDocumentTable,
  shopStock as shopStockTable,
  stockBatch as stockBatchTable,
  stockMovement as stockMovementTable,
} from "@/db/schema";
import { getStore, saveStore } from "@/lib/store";
import {
  computeProfitReport,
  createPharmacyBill,
  getExpiryAlerts,
  recordPurchaseInvoice,
  returnOrCancelBill,
  type CreateBillInput,
} from "@/lib/pharmacy/billing";
import {
  commitStockImport,
  previewStockImport,
  type ImportColumnMapping,
} from "@/lib/pharmacy/import";
import { listCatalogItems } from "./catalog";
import { findShopById } from "./shops";
import type {
  Bill,
  BillLine,
  DatabaseState,
  PrescriptionUpload,
  PurchaseInvoice,
  ScheduleH1Entry,
  Shop,
  ShopStock,
  StockBatch,
  StockMovement,
} from "@/lib/types";

function isUuid(v: string | null | undefined): boolean {
  return Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));
}

async function loadShopPharmacySlice(shopId: string): Promise<{
  shop: Shop;
  state: DatabaseState;
} | null> {
  const shop = await findShopById(shopId);
  if (!shop || shop.status === "deleted") return null;

  const db = getDb();
  const [
    catalogItems,
    stockRows,
    batchRows,
    movementRows,
    invoiceRows,
    billRows,
    h1Rows,
    rxRows,
  ] = await Promise.all([
    listCatalogItems(),
    db.select().from(shopStockTable).where(eq(shopStockTable.shopId, shopId)),
    db.select().from(stockBatchTable).where(eq(stockBatchTable.shopId, shopId)),
    db
      .select()
      .from(stockMovementTable)
      .where(eq(stockMovementTable.shopId, shopId))
      .orderBy(desc(stockMovementTable.createdAt))
      .limit(200),
    db
      .select()
      .from(purchaseInvoiceTable)
      .where(eq(purchaseInvoiceTable.shopId, shopId))
      .orderBy(desc(purchaseInvoiceTable.createdAt)),
    db
      .select()
      .from(billTable)
      .where(eq(billTable.shopId, shopId))
      .orderBy(desc(billTable.createdAt))
      .limit(200),
    db
      .select()
      .from(scheduleH1RegisterTable)
      .where(eq(scheduleH1RegisterTable.shopId, shopId))
      .orderBy(desc(scheduleH1RegisterTable.dispensedOn)),
    db
      .select()
      .from(prescriptionUploadTable)
      .where(and(eq(prescriptionUploadTable.shopId, shopId), isNull(prescriptionUploadTable.deletedAt)))
      .orderBy(desc(prescriptionUploadTable.createdAt)),
  ]);

  const billIds = billRows.map((b) => b.id);
  const allBillLines =
    billIds.length > 0
      ? await db
          .select()
          .from(billLineTable)
          .where(eq(billLineTable.billId, billIds[0])) // fallback below if >1
      : [];

  // Load lines for all shop bills cleanly
  const linesByBillId = new Map<string, BillLine[]>();
  if (billIds.length === 1) {
    linesByBillId.set(
      billIds[0],
      allBillLines.map((l) => ({
        catalogItemId: l.catalogItemId,
        batchId: l.batchId,
        batchNo: l.batchNo,
        expiryDate: l.expiryDate,
        hsn: l.hsn,
        gstRate: Number(l.gstRate),
        cgst: Number(l.cgst),
        sgst: Number(l.sgst),
        igst: Number(l.igst),
        purchaseRate: l.purchaseRate ? Number(l.purchaseRate) : null,
        itemName: l.itemName,
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
        lineTotal: Number(l.lineTotal),
      }))
    );
  } else if (billIds.length > 1) {
    const joinedLines = await db
      .select({ line: billLineTable })
      .from(billLineTable)
      .innerJoin(billTable, eq(billLineTable.billId, billTable.id))
      .where(eq(billTable.shopId, shopId));
    for (const { line: l } of joinedLines) {
      const arr = linesByBillId.get(l.billId) || [];
      arr.push({
        catalogItemId: l.catalogItemId,
        batchId: l.batchId,
        batchNo: l.batchNo,
        expiryDate: l.expiryDate,
        hsn: l.hsn,
        gstRate: Number(l.gstRate),
        cgst: Number(l.cgst),
        sgst: Number(l.sgst),
        igst: Number(l.igst),
        purchaseRate: l.purchaseRate ? Number(l.purchaseRate) : null,
        itemName: l.itemName,
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
        lineTotal: Number(l.lineTotal),
      });
      linesByBillId.set(l.billId, arr);
    }
  }

  const shopStock: ShopStock[] = stockRows.map((s) => ({
    id: s.id,
    shopId: s.shopId,
    catalogItemId: s.catalogItemId,
    quantity: s.quantity,
    price: s.price ? Number(s.price) : null,
    updatedAt: s.updatedAt.toISOString(),
    source: s.source as ShopStock["source"],
  }));

  const stockBatches: StockBatch[] = batchRows.map((b) => ({
    id: b.id,
    shopId: b.shopId,
    catalogItemId: b.catalogItemId,
    batchNo: b.batchNo,
    expiryDate: b.expiryDate,
    quantity: b.quantity,
    purchaseRate: Number(b.purchaseRate),
    mrp: b.mrp ? Number(b.mrp) : null,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  }));

  const stockMovements: StockMovement[] = movementRows.map((m) => ({
    id: m.id,
    shopId: m.shopId,
    catalogItemId: m.catalogItemId,
    batchId: m.batchId,
    change: m.change,
    reason: m.reason as StockMovement["reason"],
    refId: m.refId,
    overrideReason: m.overrideReason,
    createdAt: m.createdAt.toISOString(),
  }));

  const purchaseInvoices: PurchaseInvoice[] = invoiceRows.map((p) => ({
    id: p.id,
    shopId: p.shopId,
    supplierName: p.supplierName,
    invoiceNo: p.invoiceNo,
    invoiceDate: p.invoiceDate,
    lines: p.lines as PurchaseInvoice["lines"],
    totalCost: Number(p.totalCost),
    createdAt: p.createdAt.toISOString(),
  }));

  const bills: Bill[] = billRows.map((b) => ({
    id: b.id,
    shopId: b.shopId,
    invoiceNo: b.invoiceNo ?? undefined,
    status: b.status as Bill["status"],
    customerName: b.customerName,
    customerPhone: b.customerPhone,
    customerState: b.customerState,
    subtotal: Number(b.subtotal),
    cgstTotal: Number(b.cgstTotal),
    sgstTotal: Number(b.sgstTotal),
    igstTotal: Number(b.igstTotal),
    total: Number(b.total),
    totalInWords: b.totalInWords ?? undefined,
    payment: b.payment as Bill["payment"],
    lines: linesByBillId.get(b.id) || [],
    returnedAt: b.returnedAt ? b.returnedAt.toISOString() : null,
    returnReason: b.returnReason,
    shareToken: b.shareToken ?? undefined,
    createdAt: b.createdAt.toISOString(),
  }));

  const scheduleH1Register: ScheduleH1Entry[] = h1Rows.map((h) => ({
    id: h.id,
    shopId: h.shopId,
    billId: h.billId,
    catalogItemId: h.catalogItemId,
    medicineName: h.medicineName,
    patientName: h.patientName,
    doctorName: h.doctorName,
    doctorRegNo: h.doctorRegNo,
    quantity: Number(h.quantity),
    dispensedOn: h.dispensedOn.toISOString(),
    retainUntil: h.retainUntil.toISOString(),
    createdAt: h.createdAt.toISOString(),
  }));

  const prescriptionUploads: PrescriptionUpload[] = rxRows.map((r) => ({
    id: r.id,
    buyerId: r.buyerId,
    shopId: r.shopId,
    patientName: r.patientName,
    consentAt: r.consentAt.toISOString(),
    filePath: r.filePath,
    mimeType: r.mimeType,
    pharmacyConfirmedAt: r.pharmacyConfirmedAt ? r.pharmacyConfirmedAt.toISOString() : null,
    pharmacyConfirmedBy: r.pharmacyConfirmedBy,
    expiresAt: r.expiresAt.toISOString(),
    deletedAt: r.deletedAt ? r.deletedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  }));

  const state = {
    shops: [shop],
    catalogItems,
    shopStock,
    stockBatches,
    stockMovements,
    purchaseInvoices,
    bills,
    scheduleH1Register,
    prescriptionUploads,
    catalogSubmissions: [],
  } as unknown as DatabaseState;

  return { shop, state };
}

export async function getPharmacyDashboardRepo(shopId: string) {
  if (getDataBackend() !== "supabase") {
    const state = getStore();
    const shop = state.shops.find((s) => s.id === shopId && s.status !== "deleted");
    if (!shop) return null;
    const batches = (state.stockBatches || []).filter((b) => b.shopId === shop.id);
    const expiryAlerts = getExpiryAlerts(state, shop.id);
    const bills = state.bills
      .filter((b) => b.shopId === shop.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 50);
    const movements = (state.stockMovements || [])
      .filter((m) => m.shopId === shop.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 60);
    const purchaseInvoices = (state.purchaseInvoices || [])
      .filter((p) => p.shopId === shop.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const profitReport = computeProfitReport(state, shop.id);
    const h1Register = (state.scheduleH1Register || [])
      .filter((h) => h.shopId === shop.id)
      .sort((a, b) => b.dispensedOn.localeCompare(a.dispensedOn));
    const prescriptions = (state.prescriptionUploads || [])
      .filter((p) => p.shopId === shop.id && !p.deletedAt)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      gstSettings: {
        gstin: shop.gstin || "",
        state: shop.state || "Uttar Pradesh",
        invoicePrefix: shop.invoicePrefix || "DY",
      },
      batches,
      expiryAlerts,
      bills,
      movements,
      purchaseInvoices,
      profitReport,
      h1Register,
      prescriptions,
    };
  }

  const slice = await loadShopPharmacySlice(shopId);
  if (!slice) return null;
  const { shop, state } = slice;
  return {
    gstSettings: {
      gstin: shop.gstin || "",
      state: shop.state || "Uttar Pradesh",
      invoicePrefix: shop.invoicePrefix || "DY",
    },
    batches: state.stockBatches || [],
    expiryAlerts: getExpiryAlerts(state, shop.id),
    bills: (state.bills || []).slice(0, 50),
    movements: (state.stockMovements || []).slice(0, 60),
    purchaseInvoices: state.purchaseInvoices || [],
    profitReport: computeProfitReport(state, shop.id),
    h1Register: state.scheduleH1Register || [],
    prescriptions: state.prescriptionUploads || [],
  };
}

export async function saveShopGstSettingsRepo(params: {
  shopId: string;
  gstin: string | null;
  stateName: string;
  invoicePrefix: string;
}): Promise<boolean> {
  if (getDataBackend() !== "supabase") {
    const state = getStore();
    const shop = state.shops.find((s) => s.id === params.shopId && s.status !== "deleted");
    if (!shop) return false;
    shop.gstin = params.gstin;
    shop.state = params.stateName;
    shop.invoicePrefix = params.invoicePrefix;
    shop.updatedAt = new Date().toISOString();
    saveStore(state);
    return true;
  }
  const res = await getDb()
    .update(shopTable)
    .set({
      gstin: params.gstin,
      state: params.stateName,
      invoicePrefix: params.invoicePrefix,
      updatedAt: new Date(),
    })
    .where(eq(shopTable.id, params.shopId))
    .returning({ id: shopTable.id });
  return res.length > 0;
}

export async function createPharmacyBillRepo(input: CreateBillInput) {
  if (getDataBackend() !== "supabase") {
    const state = getStore();
    const result = createPharmacyBill(state, input);
    if (result.ok) saveStore(state);
    return result;
  }

  const slice = await loadShopPharmacySlice(input.shopId);
  if (!slice) {
    return {
      ok: false as const,
      code: "INSUFFICIENT_STOCK" as const,
      messageHi: "Shop not found",
    };
  }

  const { state } = slice;
  const prevBatchQty = new Map((state.stockBatches || []).map((b) => [b.id, b.quantity]));
  const prevStockQty = new Map((state.shopStock || []).map((s) => [s.catalogItemId, s.quantity]));
  const prevMovCount = (state.stockMovements || []).length;

  const result = createPharmacyBill(state, input);
  if (!result.ok) return result;

  const newBillId = crypto.randomUUID();
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.insert(billTable).values({
      id: newBillId,
      shopId: input.shopId,
      invoiceNo: result.bill.invoiceNo || null,
      status: result.bill.status || "completed",
      customerName: result.bill.customerName ?? null,
      customerPhone: result.bill.customerPhone ?? null,
      customerState: result.bill.customerState ?? null,
      subtotal: String(result.bill.subtotal ?? 0),
      cgstTotal: String(result.bill.cgstTotal ?? 0),
      sgstTotal: String(result.bill.sgstTotal ?? 0),
      igstTotal: String(result.bill.igstTotal ?? 0),
      total: String(result.bill.total),
      totalInWords: result.bill.totalInWords ?? null,
      payment: result.bill.payment,
      shareToken: result.bill.shareToken ?? null,
    });

    for (const l of result.bill.lines) {
      await tx.insert(billLineTable).values({
        billId: newBillId,
        catalogItemId: isUuid(l.catalogItemId) ? l.catalogItemId : null,
        batchId: isUuid(l.batchId) ? l.batchId : null,
        batchNo: l.batchNo ?? null,
        expiryDate: l.expiryDate ?? null,
        hsn: l.hsn ?? null,
        gstRate: String(l.gstRate ?? 0),
        cgst: String(l.cgst ?? 0),
        sgst: String(l.sgst ?? 0),
        igst: String(l.igst ?? 0),
        purchaseRate: l.purchaseRate !== null && l.purchaseRate !== undefined ? String(l.purchaseRate) : null,
        itemName: l.itemName,
        quantity: String(l.quantity),
        unitPrice: String(l.unitPrice),
        lineTotal: String(l.lineTotal),
      });
    }

    for (const b of state.stockBatches || []) {
      if (prevBatchQty.get(b.id) !== b.quantity) {
        await tx
          .update(stockBatchTable)
          .set({ quantity: b.quantity, updatedAt: new Date() })
          .where(eq(stockBatchTable.id, b.id));
      }
    }

    for (const s of state.shopStock || []) {
      if (prevStockQty.get(s.catalogItemId) !== s.quantity && isUuid(s.catalogItemId)) {
        await tx
          .insert(shopStockTable)
          .values({
            shopId: input.shopId,
            catalogItemId: s.catalogItemId,
            quantity: s.quantity,
            price: s.price !== null ? String(s.price) : null,
            source: s.source,
          })
          .onConflictDoUpdate({
            target: [shopStockTable.shopId, shopStockTable.catalogItemId],
            set: { quantity: s.quantity, updatedAt: new Date(), source: s.source },
          });
      }
    }

    for (const m of (state.stockMovements || []).slice(prevMovCount)) {
      if (!isUuid(m.catalogItemId)) continue;
      await tx.insert(stockMovementTable).values({
        shopId: m.shopId,
        catalogItemId: m.catalogItemId,
        batchId: isUuid(m.batchId) ? m.batchId : null,
        change: m.change,
        reason: m.reason,
        refId: newBillId,
        overrideReason: m.overrideReason ?? null,
      });
    }

    for (const h of result.h1Entries) {
      await tx.insert(scheduleH1RegisterTable).values({
        shopId: h.shopId,
        billId: newBillId,
        catalogItemId: isUuid(h.catalogItemId) ? h.catalogItemId : null,
        medicineName: h.medicineName,
        patientName: h.patientName,
        doctorName: h.doctorName,
        doctorRegNo: h.doctorRegNo,
        quantity: String(h.quantity),
        dispensedOn: new Date(h.dispensedOn),
        retainUntil: new Date(h.retainUntil),
      });
    }
  });

  result.bill.id = newBillId;
  return result;
}

export async function returnOrCancelBillRepo(params: {
  shopId: string;
  billId: string;
  reason: string;
}) {
  if (getDataBackend() !== "supabase") {
    const state = getStore();
    const res = returnOrCancelBill(state, params);
    if (res.ok) saveStore(state);
    return res;
  }

  const slice = await loadShopPharmacySlice(params.shopId);
  if (!slice) return { ok: false as const, error: "Shop not found" };

  const { state } = slice;
  const prevBatchQty = new Map((state.stockBatches || []).map((b) => [b.id, b.quantity]));
  const prevStockQty = new Map((state.shopStock || []).map((s) => [s.catalogItemId, s.quantity]));
  const prevMovCount = (state.stockMovements || []).length;

  const res = returnOrCancelBill(state, params);
  if (!res.ok) return res;

  await getDb().transaction(async (tx) => {
    await tx
      .update(billTable)
      .set({
        status: res.bill.status || "returned",
        returnedAt: res.bill.returnedAt ? new Date(res.bill.returnedAt) : new Date(),
        returnReason: res.bill.returnReason ?? params.reason,
      })
      .where(and(eq(billTable.id, res.bill.id), eq(billTable.shopId, params.shopId)));

    for (const b of state.stockBatches || []) {
      if (prevBatchQty.get(b.id) !== b.quantity) {
        await tx
          .update(stockBatchTable)
          .set({ quantity: b.quantity, updatedAt: new Date() })
          .where(eq(stockBatchTable.id, b.id));
      }
    }

    for (const s of state.shopStock || []) {
      if (prevStockQty.get(s.catalogItemId) !== s.quantity && isUuid(s.catalogItemId)) {
        await tx
          .update(shopStockTable)
          .set({ quantity: s.quantity, updatedAt: new Date() })
          .where(
            and(eq(shopStockTable.shopId, params.shopId), eq(shopStockTable.catalogItemId, s.catalogItemId))
          );
      }
    }

    for (const m of (state.stockMovements || []).slice(prevMovCount)) {
      if (!isUuid(m.catalogItemId)) continue;
      await tx.insert(stockMovementTable).values({
        shopId: m.shopId,
        catalogItemId: m.catalogItemId,
        batchId: isUuid(m.batchId) ? m.batchId : null,
        change: m.change,
        reason: m.reason,
        refId: res.bill.id,
        overrideReason: m.overrideReason ?? null,
      });
    }
  });

  return res;
}

export async function recordPurchaseInvoiceRepo(input: Parameters<typeof recordPurchaseInvoice>[1]) {
  if (getDataBackend() !== "supabase") {
    const state = getStore();
    const invoice = recordPurchaseInvoice(state, input);
    saveStore(state);
    return invoice;
  }

  const slice = await loadShopPharmacySlice(input.shopId);
  if (!slice) throw new Error("Shop not found");
  const { state } = slice;
  const prevBatchKeys = new Set((state.stockBatches || []).map((b) => b.id));
  const prevMovCount = (state.stockMovements || []).length;

  const invoice = recordPurchaseInvoice(state, input);
  const newInvoiceId = crypto.randomUUID();

  await getDb().transaction(async (tx) => {
    await tx.insert(purchaseInvoiceTable).values({
      id: newInvoiceId,
      shopId: input.shopId,
      supplierName: invoice.supplierName,
      invoiceNo: invoice.invoiceNo,
      invoiceDate: invoice.invoiceDate,
      lines: invoice.lines,
      totalCost: String(invoice.totalCost),
    });

    for (const b of state.stockBatches || []) {
      if (!isUuid(b.catalogItemId)) continue;
      if (prevBatchKeys.has(b.id)) {
        await tx
          .update(stockBatchTable)
          .set({
            quantity: b.quantity,
            purchaseRate: String(b.purchaseRate),
            mrp: b.mrp !== null ? String(b.mrp) : null,
            expiryDate: b.expiryDate,
            updatedAt: new Date(),
          })
          .where(eq(stockBatchTable.id, b.id));
      } else {
        await tx
          .insert(stockBatchTable)
          .values({
            shopId: b.shopId,
            catalogItemId: b.catalogItemId,
            batchNo: b.batchNo,
            expiryDate: b.expiryDate,
            quantity: b.quantity,
            purchaseRate: String(b.purchaseRate),
            mrp: b.mrp !== null ? String(b.mrp) : null,
          })
          .onConflictDoUpdate({
            target: [stockBatchTable.shopId, stockBatchTable.catalogItemId, stockBatchTable.batchNo],
            set: {
              quantity: b.quantity,
              purchaseRate: String(b.purchaseRate),
              mrp: b.mrp !== null ? String(b.mrp) : null,
              expiryDate: b.expiryDate,
              updatedAt: new Date(),
            },
          });
      }
    }

    for (const s of state.shopStock || []) {
      if (!isUuid(s.catalogItemId)) continue;
      await tx
        .insert(shopStockTable)
        .values({
          shopId: input.shopId,
          catalogItemId: s.catalogItemId,
          quantity: s.quantity,
          price: s.price !== null ? String(s.price) : null,
          source: s.source,
        })
        .onConflictDoUpdate({
          target: [shopStockTable.shopId, shopStockTable.catalogItemId],
          set: { quantity: s.quantity, price: s.price !== null ? String(s.price) : null, updatedAt: new Date() },
        });
    }

    for (const m of (state.stockMovements || []).slice(prevMovCount)) {
      if (!isUuid(m.catalogItemId)) continue;
      await tx.insert(stockMovementTable).values({
        shopId: m.shopId,
        catalogItemId: m.catalogItemId,
        batchId: isUuid(m.batchId) ? m.batchId : null,
        change: m.change,
        reason: m.reason,
        refId: newInvoiceId,
        overrideReason: m.overrideReason ?? null,
      });
    }
  });

  invoice.id = newInvoiceId;
  return invoice;
}

export async function previewStockImportRepo(
  shopId: string,
  rows: Record<string, string>[],
  mapping: ImportColumnMapping
) {
  if (getDataBackend() !== "supabase") {
    return previewStockImport(getStore(), rows, mapping);
  }
  const catalogItems = await listCatalogItems();
  const state = { catalogItems } as unknown as DatabaseState;
  return previewStockImport(state, rows, mapping);
}

export async function commitStockImportRepo(params: {
  shopId: string;
  matched: Parameters<typeof commitStockImport>[1]["matched"];
  unmatchedToSubmit: Parameters<typeof commitStockImport>[1]["unmatchedToSubmit"];
}) {
  if (getDataBackend() !== "supabase") {
    const state = getStore();
    const res = commitStockImport(state, params);
    saveStore(state);
    return res;
  }

  const slice = await loadShopPharmacySlice(params.shopId);
  if (!slice) throw new Error("Shop not found");
  const { state } = slice;
  const prevBatchKeys = new Set((state.stockBatches || []).map((b) => b.id));
  const prevMovCount = (state.stockMovements || []).length;

  const res = commitStockImport(state, params);

  await getDb().transaction(async (tx) => {
    for (const b of state.stockBatches || []) {
      if (!isUuid(b.catalogItemId)) continue;
      if (prevBatchKeys.has(b.id)) {
        await tx
          .update(stockBatchTable)
          .set({
            quantity: b.quantity,
            purchaseRate: String(b.purchaseRate),
            mrp: b.mrp !== null ? String(b.mrp) : null,
            expiryDate: b.expiryDate,
            updatedAt: new Date(),
          })
          .where(eq(stockBatchTable.id, b.id));
      } else {
        await tx
          .insert(stockBatchTable)
          .values({
            shopId: b.shopId,
            catalogItemId: b.catalogItemId,
            batchNo: b.batchNo,
            expiryDate: b.expiryDate,
            quantity: b.quantity,
            purchaseRate: String(b.purchaseRate),
            mrp: b.mrp !== null ? String(b.mrp) : null,
          })
          .onConflictDoUpdate({
            target: [stockBatchTable.shopId, stockBatchTable.catalogItemId, stockBatchTable.batchNo],
            set: {
              quantity: b.quantity,
              purchaseRate: String(b.purchaseRate),
              mrp: b.mrp !== null ? String(b.mrp) : null,
              expiryDate: b.expiryDate,
              updatedAt: new Date(),
            },
          });
      }
    }

    for (const s of state.shopStock || []) {
      if (!isUuid(s.catalogItemId)) continue;
      await tx
        .insert(shopStockTable)
        .values({
          shopId: params.shopId,
          catalogItemId: s.catalogItemId,
          quantity: s.quantity,
          price: s.price !== null ? String(s.price) : null,
          source: s.source,
        })
        .onConflictDoUpdate({
          target: [shopStockTable.shopId, shopStockTable.catalogItemId],
          set: { quantity: s.quantity, price: s.price !== null ? String(s.price) : null, updatedAt: new Date() },
        });
    }

    for (const m of (state.stockMovements || []).slice(prevMovCount)) {
      if (!isUuid(m.catalogItemId)) continue;
      await tx.insert(stockMovementTable).values({
        shopId: m.shopId,
        catalogItemId: m.catalogItemId,
        batchId: isUuid(m.batchId) ? m.batchId : null,
        change: m.change,
        reason: m.reason,
        refId: m.refId ?? null,
        overrideReason: m.overrideReason ?? null,
      });
    }

    for (const sub of state.catalogSubmissions || []) {
      await tx.insert(catalogSubmissionTable).values({
        shopId: sub.shopId,
        nameHi: sub.nameHi,
        nameEn: sub.nameEn,
        category: sub.category,
        sizeValue: String(sub.sizeValue),
        sizeUnit: sub.sizeUnit,
        barcode: sub.barcode ?? null,
        status: sub.status,
      });
    }
  });

  return res;
}

export async function findBillWithShopForPdfRepo(billId: string): Promise<{
  bill: Bill;
  shop: Shop;
  verifiedLicenseLabels: string[];
} | null> {
  if (getDataBackend() !== "supabase") {
    const state = getStore();
    const b = state.bills.find((x) => x.id === billId);
    if (!b) return null;
    const s = state.shops.find((x) => x.id === b.shopId);
    if (!s) return null;
    const verifiedLicenses = (state.shopDocuments || [])
      .filter((d) => d.shopId === s.id && Boolean(d.verifiedAt))
      .map((d) => `${d.title}: ${d.docNumber}`);
    return { bill: b, shop: s, verifiedLicenseLabels: verifiedLicenses };
  }

  if (!isUuid(billId)) return null;
  const db = getDb();
  const [bRow] = await db.select().from(billTable).where(eq(billTable.id, billId)).limit(1);
  if (!bRow) return null;
  const [shopObj, lineRows, docRows] = await Promise.all([
    findShopById(bRow.shopId),
    db.select().from(billLineTable).where(eq(billLineTable.billId, bRow.id)),
    db
      .select()
      .from(shopDocumentTable)
      .where(and(eq(shopDocumentTable.shopId, bRow.shopId), isNotNull(shopDocumentTable.verifiedAt))),
  ]);
  if (!shopObj) return null;
  const mappedBill: Bill = {
    id: bRow.id,
    shopId: bRow.shopId,
    invoiceNo: bRow.invoiceNo ?? undefined,
    status: bRow.status as Bill["status"],
    customerName: bRow.customerName,
    customerPhone: bRow.customerPhone,
    customerState: bRow.customerState,
    subtotal: Number(bRow.subtotal),
    cgstTotal: Number(bRow.cgstTotal),
    sgstTotal: Number(bRow.sgstTotal),
    igstTotal: Number(bRow.igstTotal),
    total: Number(bRow.total),
    totalInWords: bRow.totalInWords ?? undefined,
    payment: bRow.payment as Bill["payment"],
    lines: lineRows.map((l) => ({
      catalogItemId: l.catalogItemId,
      batchId: l.batchId,
      batchNo: l.batchNo,
      expiryDate: l.expiryDate,
      hsn: l.hsn,
      gstRate: Number(l.gstRate),
      cgst: Number(l.cgst),
      sgst: Number(l.sgst),
      igst: Number(l.igst),
      purchaseRate: l.purchaseRate ? Number(l.purchaseRate) : null,
      itemName: l.itemName,
      quantity: Number(l.quantity),
      unitPrice: Number(l.unitPrice),
      lineTotal: Number(l.lineTotal),
    })),
    returnedAt: bRow.returnedAt ? bRow.returnedAt.toISOString() : null,
    returnReason: bRow.returnReason,
    shareToken: bRow.shareToken ?? undefined,
    createdAt: bRow.createdAt.toISOString(),
  };
  return {
    bill: mappedBill,
    shop: shopObj,
    verifiedLicenseLabels: docRows.map((d) => `${d.title}: ${d.docNumber}`),
  };
}

export async function listScheduleH1RegisterRepo(shopId: string | null): Promise<ScheduleH1Entry[]> {
  if (getDataBackend() !== "supabase") {
    const state = getStore();
    return (state.scheduleH1Register || []).filter((r) => (shopId ? r.shopId === shopId : true));
  }
  const db = getDb();
  const rows = shopId
    ? await db
        .select()
        .from(scheduleH1RegisterTable)
        .where(eq(scheduleH1RegisterTable.shopId, shopId))
        .orderBy(desc(scheduleH1RegisterTable.dispensedOn))
    : await db
        .select()
        .from(scheduleH1RegisterTable)
        .orderBy(desc(scheduleH1RegisterTable.dispensedOn));
  return rows.map((h) => ({
    id: h.id,
    shopId: h.shopId,
    billId: h.billId,
    catalogItemId: h.catalogItemId,
    medicineName: h.medicineName,
    patientName: h.patientName,
    doctorName: h.doctorName,
    doctorRegNo: h.doctorRegNo,
    quantity: Number(h.quantity),
    dispensedOn: h.dispensedOn.toISOString(),
    retainUntil: h.retainUntil.toISOString(),
    createdAt: h.createdAt.toISOString(),
  }));
}
