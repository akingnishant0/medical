import crypto from "node:crypto";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { makeId, upsertShopStock } from "@/lib/store";
import { CLINIC_PHARMACY_RULES } from "@/config/compliance";
import { amountInWordsEn, computeGstSplit } from "@/lib/billing/core";
export { amountInWordsEn, computeGstSplit };
import type {
  Bill,
  BillLine,
  DatabaseState,
  PurchaseInvoice,
  PurchaseInvoiceLine,
  ScheduleH1Entry,
  Shop,
  StockBatch,
  StockMovement,
} from "@/lib/types";

export function pickFefoBatch(params: {
  batches: StockBatch[];
  shopId: string;
  catalogItemId: string;
  quantityNeeded: number;
  todayIso?: string;
}):
  | { ok: true; batch: StockBatch | null }
  | { ok: false; reason: "EXPIRED_BATCH_BLOCKED"; messageHi: string } {
  const today = params.todayIso || new Date().toISOString().slice(0, 10);
  const itemBatches = params.batches.filter(
    (b) => b.shopId === params.shopId && b.catalogItemId === params.catalogItemId && b.quantity > 0
  );
  if (itemBatches.length === 0) {
    return { ok: true, batch: null };
  }
  const nonExpired = itemBatches
    .filter((b) => b.expiryDate >= today)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  if (nonExpired.length === 0) {
    return {
      ok: false,
      reason: "EXPIRED_BATCH_BLOCKED",
      messageHi: "इस दवा का उपलब्ध बैच एक्सपायर हो चुका है — एक्सपायर्ड बैच की बिक्री बंद है।",
    };
  }
  return { ok: true, batch: nonExpired[0] };
}

export interface CreateBillInput {
  shopId: string;
  customerName?: string | null;
  customerPhone?: string | null;
  customerState?: string | null;
  payment: "cash" | "upi" | "khata";
  overrideReason?: string | null;
  doctorName?: string | null;
  doctorRegNo?: string | null;
  isOnlineOrder?: boolean;
  prescriptionId?: string | null;
  todayIso?: string;
  lines: Array<{
    catalogItemId: string | null;
    itemName: string;
    quantity: number;
    unitPrice: number;
    hsn?: string | null;
    gstRate?: number;
  }>;
}

export function createPharmacyBill(
  state: DatabaseState,
  input: CreateBillInput
):
  | { ok: true; bill: Bill; h1Entries: ScheduleH1Entry[] }
  | {
      ok: false;
      code:
        | "INSUFFICIENT_STOCK"
        | "EXPIRED_BATCH_BLOCKED"
        | "H1_DETAILS_REQUIRED"
        | "PRESCRIPTION_REQUIRED";
      messageHi: string;
      warnings?: Array<{ catalogItemId: string | null; itemName: string; available: number; requested: number }>;
    } {
  if (!state.stockBatches) state.stockBatches = [];
  if (!state.stockMovements) state.stockMovements = [];
  if (!state.scheduleH1Register) state.scheduleH1Register = [];

  const shop = state.shops.find((s) => s.id === input.shopId);
  const shopState = shop?.state || "Uttar Pradesh";
  const todayIso = input.todayIso || new Date().toISOString().slice(0, 10);

  // 1. Validate stock, FEFO batches, expiry, H1 & prescription rules BEFORE mutating
  const stockWarnings: Array<{ catalogItemId: string | null; itemName: string; available: number; requested: number }> = [];
  const chosenBatches = new Map<number, StockBatch | null>();

  for (let i = 0; i < input.lines.length; i++) {
    const l = input.lines[i];
    const cat = l.catalogItemId ? state.catalogItems.find((c) => c.id === l.catalogItemId) : undefined;

    if (cat?.scheduleType && cat.scheduleType !== "none") {
      if (
        input.isOnlineOrder &&
        CLINIC_PHARMACY_RULES.requirePrescriptionForSchedules.includes(cat.scheduleType)
      ) {
        const rx = input.prescriptionId
          ? (state.prescriptionUploads || []).find(
              (p) => p.id === input.prescriptionId && p.shopId === input.shopId && !p.deletedAt
            )
          : undefined;
        if (!rx || !rx.pharmacyConfirmedAt) {
          return {
            ok: false,
            code: "PRESCRIPTION_REQUIRED",
            messageHi: "प्रिस्क्रिप्शन दवा की ऑनलाइन बिक्री से पहले फ़ार्मेसी द्वारा वैध पर्चे की पुष्टि ज़रूरी है।",
          };
        }
      }

      if (cat.scheduleType === "H1") {
        if (!input.customerName?.trim() || !input.doctorName?.trim() || !input.doctorRegNo?.trim()) {
          return {
            ok: false,
            code: "H1_DETAILS_REQUIRED",
            messageHi: "Schedule H1 दवा के लिए मरीज़ का नाम, डॉक्टर का नाम और रजिस्ट्रेशन नंबर अनिवार्य है।",
          };
        }
      }
    }

    if (l.catalogItemId) {
      const fefo = pickFefoBatch({
        batches: state.stockBatches,
        shopId: input.shopId,
        catalogItemId: l.catalogItemId,
        quantityNeeded: l.quantity,
        todayIso,
      });
      if (!fefo.ok) {
        return { ok: false, code: "EXPIRED_BATCH_BLOCKED", messageHi: fefo.messageHi };
      }
      chosenBatches.set(i, fefo.batch);

      const st = state.shopStock.find(
        (s) => s.shopId === input.shopId && s.catalogItemId === l.catalogItemId
      );
      if (st && st.quantity !== null && st.quantity < l.quantity) {
        stockWarnings.push({
          catalogItemId: l.catalogItemId,
          itemName: l.itemName,
          available: st.quantity,
          requested: l.quantity,
        });
      }
    } else {
      chosenBatches.set(i, null);
    }
  }

  if (stockWarnings.length > 0 && !input.overrideReason?.trim()) {
    return {
      ok: false,
      code: "INSUFFICIENT_STOCK",
      messageHi: "कुछ सामान का स्टॉक कम है। आगे बढ़ने के लिए ओवरराइड कारण लिखें।",
      warnings: stockWarnings,
    };
  }

  // 2. Build bill lines + GST split + deduct stock & batch + write audit movements
  const billId = makeId("bill");
  const prefix = (shop?.invoicePrefix || "DY").toUpperCase();
  const seq = state.bills.filter((b) => b.shopId === input.shopId).length + 1;
  const invoiceNo = `${prefix}-${String(seq).padStart(4, "0")}`;

  let subtotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  let grandTotal = 0;
  const billLines: BillLine[] = [];
  const h1Entries: ScheduleH1Entry[] = [];
  const nowIso = new Date().toISOString();

  for (let i = 0; i < input.lines.length; i++) {
    const l = input.lines[i];
    const cat = l.catalogItemId ? state.catalogItems.find((c) => c.id === l.catalogItemId) : undefined;
    const batch = chosenBatches.get(i) || null;
    const lineTotal = Number((l.quantity * l.unitPrice).toFixed(2));
    const gstRate = l.gstRate ?? cat?.gstRate ?? 0;
    const split = computeGstSplit({
      lineTotal,
      gstRate,
      shopState,
      customerState: input.customerState,
    });

    subtotal += split.taxable;
    cgstTotal += split.cgst;
    sgstTotal += split.sgst;
    igstTotal += split.igst;
    grandTotal += lineTotal;

    billLines.push({
      catalogItemId: l.catalogItemId,
      itemName: l.itemName,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      lineTotal,
      batchId: batch?.id || null,
      batchNo: batch?.batchNo || null,
      expiryDate: batch?.expiryDate || null,
      hsn: l.hsn ?? cat?.hsn ?? null,
      gstRate,
      cgst: split.cgst,
      sgst: split.sgst,
      igst: split.igst,
      purchaseRate: batch?.purchaseRate ?? null,
    });

    if (l.catalogItemId) {
      const st = state.shopStock.find(
        (s) => s.shopId === input.shopId && s.catalogItemId === l.catalogItemId
      );
      if (st && st.quantity !== null) {
        st.quantity = Math.max(0, st.quantity - l.quantity);
        st.updatedAt = nowIso;
        st.source = "bill";
      }
      if (batch) {
        batch.quantity = Math.max(0, batch.quantity - l.quantity);
        batch.updatedAt = nowIso;
      }
      const mv: StockMovement = {
        id: makeId("mov"),
        shopId: input.shopId,
        catalogItemId: l.catalogItemId,
        batchId: batch?.id || null,
        change: -l.quantity,
        reason: "bill",
        refId: billId,
        overrideReason: input.overrideReason || null,
        createdAt: nowIso,
      };
      state.stockMovements.push(mv);

      if (cat?.scheduleType === "H1") {
        const retain = new Date();
        retain.setUTCDate(retain.getUTCDate() + CLINIC_PHARMACY_RULES.h1RegisterRetentionDays);
        const h1: ScheduleH1Entry = {
          id: makeId("h1"),
          shopId: input.shopId,
          billId,
          catalogItemId: cat.id,
          medicineName: l.itemName,
          patientName: input.customerName!.trim(),
          doctorName: input.doctorName!.trim(),
          doctorRegNo: input.doctorRegNo!.trim(),
          quantity: l.quantity,
          dispensedOn: nowIso,
          retainUntil: retain.toISOString(),
          createdAt: nowIso,
        };
        state.scheduleH1Register.push(h1);
        h1Entries.push(h1);
      }
    }
  }

  const bill: Bill = {
    id: billId,
    shopId: input.shopId,
    invoiceNo,
    status: "completed",
    customerName: input.customerName || null,
    customerPhone: input.customerPhone || null,
    customerState: input.customerState || shopState,
    lines: billLines,
    subtotal: Number(subtotal.toFixed(2)),
    cgstTotal: Number(cgstTotal.toFixed(2)),
    sgstTotal: Number(sgstTotal.toFixed(2)),
    igstTotal: Number(igstTotal.toFixed(2)),
    total: Number(grandTotal.toFixed(2)),
    totalInWords: amountInWordsEn(grandTotal),
    payment: input.payment,
    returnedAt: null,
    returnReason: null,
    shareToken: crypto.randomBytes(8).toString("hex"),
    createdAt: nowIso,
  };
  state.bills.push(bill);

  if (input.payment === "khata" && input.customerName) {
    state.khataEntries.push({
      id: makeId("khata"),
      shopId: input.shopId,
      customerName: input.customerName,
      amount: bill.total,
      direction: "debit",
      note: `Bill ${invoiceNo}`,
      createdAt: nowIso,
    });
  }

  return { ok: true, bill, h1Entries };
}

export function returnOrCancelBill(
  state: DatabaseState,
  params: { shopId: string; billId: string; reason: string; status?: "returned" | "cancelled" }
): { ok: true; bill: Bill } | { ok: false; error: string } {
  const bill = state.bills.find((b) => b.id === params.billId && b.shopId === params.shopId);
  if (!bill) return { ok: false, error: "बिल नहीं मिला।" };
  if (bill.status && bill.status !== "completed") {
    return { ok: false, error: "यह बिल पहले ही वापस/रद्द हो चुका है।" };
  }

  if (!state.stockBatches) state.stockBatches = [];
  if (!state.stockMovements) state.stockMovements = [];
  const nowIso = new Date().toISOString();

  for (const l of bill.lines) {
    if (!l.catalogItemId) continue;
    const st = state.shopStock.find(
      (s) => s.shopId === params.shopId && s.catalogItemId === l.catalogItemId
    );
    if (st) {
      st.quantity = (st.quantity ?? 0) + l.quantity;
      st.updatedAt = nowIso;
      st.source = "bill";
    }
    if (l.batchId) {
      const batch = state.stockBatches.find((b) => b.id === l.batchId);
      if (batch) {
        batch.quantity += l.quantity;
        batch.updatedAt = nowIso;
      }
    }
    state.stockMovements.push({
      id: makeId("mov"),
      shopId: params.shopId,
      catalogItemId: l.catalogItemId,
      batchId: l.batchId || null,
      change: l.quantity,
      reason: "return",
      refId: bill.id,
      overrideReason: params.reason,
      createdAt: nowIso,
    });
  }

  bill.status = params.status || "returned";
  bill.returnedAt = nowIso;
  bill.returnReason = params.reason;
  return { ok: true, bill };
}

export function recordPurchaseInvoice(
  state: DatabaseState,
  params: {
    shopId: string;
    supplierName: string;
    invoiceNo: string;
    invoiceDate: string;
    lines: PurchaseInvoiceLine[];
  }
): PurchaseInvoice {
  if (!state.stockBatches) state.stockBatches = [];
  if (!state.stockMovements) state.stockMovements = [];
  if (!state.purchaseInvoices) state.purchaseInvoices = [];

  const nowIso = new Date().toISOString();
  const invId = makeId("pur");
  let totalCost = 0;

  for (const l of params.lines) {
    totalCost += l.quantity * l.purchaseRate;

    let batch = state.stockBatches.find(
      (b) =>
        b.shopId === params.shopId &&
        b.catalogItemId === l.catalogItemId &&
        b.batchNo.toLowerCase() === l.batchNo.toLowerCase()
    );
    if (batch) {
      batch.quantity += l.quantity;
      batch.purchaseRate = l.purchaseRate;
      batch.mrp = l.mrp ?? batch.mrp;
      batch.expiryDate = l.expiryDate;
      batch.updatedAt = nowIso;
    } else {
      batch = {
        id: makeId("bat"),
        shopId: params.shopId,
        catalogItemId: l.catalogItemId,
        batchNo: l.batchNo,
        expiryDate: l.expiryDate,
        quantity: l.quantity,
        purchaseRate: l.purchaseRate,
        mrp: l.mrp,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      state.stockBatches.push(batch);
    }

    const existingStock = state.shopStock.find(
      (s) => s.shopId === params.shopId && s.catalogItemId === l.catalogItemId
    );
    const nextQty = (existingStock?.quantity ?? 0) + l.quantity;
    upsertShopStock(state, params.shopId, l.catalogItemId, nextQty, "admin", l.mrp ?? existingStock?.price);

    state.stockMovements.push({
      id: makeId("mov"),
      shopId: params.shopId,
      catalogItemId: l.catalogItemId,
      batchId: batch.id,
      change: l.quantity,
      reason: "purchase",
      refId: invId,
      createdAt: nowIso,
    });
  }

  const inv: PurchaseInvoice = {
    id: invId,
    shopId: params.shopId,
    supplierName: params.supplierName,
    invoiceNo: params.invoiceNo,
    invoiceDate: params.invoiceDate,
    lines: params.lines,
    totalCost: Number(totalCost.toFixed(2)),
    createdAt: nowIso,
  };
  state.purchaseInvoices.push(inv);
  return inv;
}

export function getExpiryAlerts(state: DatabaseState, shopId: string, todayIso?: string) {
  const todayMs = new Date(`${todayIso || new Date().toISOString().slice(0, 10)}T00:00:00Z`).getTime();
  const batches = (state.stockBatches || []).filter((b) => b.shopId === shopId && b.quantity > 0);
  const enrich = (b: StockBatch, daysLeft: number) => {
    const cat = state.catalogItems.find((c) => c.id === b.catalogItemId);
    return {
      ...b,
      itemName: cat?.nameHi || b.catalogItemId,
      daysLeft,
    };
  };

  const expired: ReturnType<typeof enrich>[] = [];
  const within30Days: ReturnType<typeof enrich>[] = [];
  const within60Days: ReturnType<typeof enrich>[] = [];
  const within90Days: ReturnType<typeof enrich>[] = [];

  for (const b of batches) {
    const expMs = new Date(`${b.expiryDate}T00:00:00Z`).getTime();
    const daysLeft = Math.ceil((expMs - todayMs) / (1000 * 60 * 60 * 24));
    if (daysLeft < 0) expired.push(enrich(b, daysLeft));
    else if (daysLeft <= 30) within30Days.push(enrich(b, daysLeft));
    else if (daysLeft <= 60) within60Days.push(enrich(b, daysLeft));
    else if (daysLeft <= 90) within90Days.push(enrich(b, daysLeft));
  }
  return { expired, within30Days, within60Days, within90Days };
}

export function computeProfitReport(state: DatabaseState, shopId: string) {
  const bills = state.bills.filter((b) => b.shopId === shopId && (b.status || "completed") === "completed");
  const byDay = new Map<string, { revenue: number; cost: number; profit: number }>();
  const byMonth = new Map<string, { revenue: number; cost: number; profit: number }>();

  for (const b of bills) {
    const day = b.createdAt.slice(0, 10);
    const month = b.createdAt.slice(0, 7);
    const cost = b.lines.reduce((sum, l) => sum + (l.purchaseRate ?? 0) * l.quantity, 0);
    const rev = b.total;

    const d = byDay.get(day) || { revenue: 0, cost: 0, profit: 0 };
    d.revenue += rev;
    d.cost += cost;
    d.profit = Number((d.revenue - d.cost).toFixed(2));
    byDay.set(day, d);

    const m = byMonth.get(month) || { revenue: 0, cost: 0, profit: 0 };
    m.revenue += rev;
    m.cost += cost;
    m.profit = Number((m.revenue - m.cost).toFixed(2));
    byMonth.set(month, m);
  }

  return {
    daily: Array.from(byDay.entries()).map(([date, v]) => ({ date, ...v })),
    monthly: Array.from(byMonth.entries()).map(([month, v]) => ({ month, ...v })),
  };
}

export async function generateGstBillPdf(params: {
  bill: Bill;
  shop: Shop;
  verifiedLicenseLabels: string[];
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  let y = 795;
  const draw = (text: string, size = 10, isBold = false, x = 44) => {
    const safe = text.replace(/[^\x20-\x7E]/g, " ");
    page.drawText(safe, {
      x,
      y,
      size,
      font: isBold ? bold : regular,
      color: rgb(0.08, 0.14, 0.3),
    });
    y -= size + 6;
  };

  draw("TAX INVOICE / GST BILL", 16, true);
  draw(`${params.shop.name} (${params.shop.state || "Uttar Pradesh"})`, 12, true);
  draw(`Address: ${params.shop.address}`, 9);
  if (params.shop.gstin) draw(`GSTIN: ${params.shop.gstin}`, 9, true);
  if (params.shop.pharmacistName) {
    draw(`Pharmacist: ${params.shop.pharmacistName} (Reg: ${params.shop.pharmacistRegNo || "-"})`, 9);
  }
  if (params.verifiedLicenseLabels.length > 0) {
    draw(`Verified Licences: ${params.verifiedLicenseLabels.join(" | ")}`, 8);
  }
  y -= 6;
  draw(`Invoice No: ${params.bill.invoiceNo || params.bill.id}   Date: ${params.bill.createdAt.slice(0, 10)}`, 10, true);
  if (params.bill.customerName) {
    draw(`Customer: ${params.bill.customerName} (${params.bill.customerState || params.shop.state || "UP"})`, 9);
  }
  y -= 8;
  draw("Item | Batch | Exp | HSN | Qty | Rate | GST% | Total", 9, true);

  for (const l of params.bill.lines) {
    draw(
      `${l.itemName} | ${l.batchNo || "-"} | ${l.expiryDate || "-"} | ${l.hsn || "-"} | ${l.quantity} | Rs.${l.unitPrice} | ${l.gstRate ?? 0}% | Rs.${l.lineTotal}`,
      8.5
    );
  }

  y -= 10;
  draw(`Taxable Subtotal: Rs.${params.bill.subtotal ?? params.bill.total}`, 10);
  draw(`CGST: Rs.${params.bill.cgstTotal ?? 0}   SGST: Rs.${params.bill.sgstTotal ?? 0}   IGST: Rs.${params.bill.igstTotal ?? 0}`, 10);
  draw(`Grand Total: Rs.${params.bill.total} (${params.bill.payment.toUpperCase()})`, 12, true);
  if (params.bill.totalInWords) {
    draw(`In Words: ${params.bill.totalInWords}`, 9, true);
  }

  return doc.save();
}
