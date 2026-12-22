import { NextRequest, NextResponse } from "next/server";
import { getStore, saveStore } from "@/lib/store";
import { sanitizeText } from "@/lib/security";
import { getAuthenticatedShopSession } from "@/lib/session";
import { validateGstin } from "@/lib/compliance";
import {
  computeProfitReport,
  createPharmacyBill,
  getExpiryAlerts,
  recordPurchaseInvoice,
  returnOrCancelBill,
} from "@/lib/pharmacy/billing";
import {
  autoGuessImportMapping,
  commitStockImport,
  parseImportTable,
  previewStockImport,
  type ImportColumnMapping,
} from "@/lib/pharmacy/import";

export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  }
  const session = { ...auth.session, shopId: auth.shop.id };

  const state = getStore();
  const shop = state.shops.find((s) => s.id === session.shopId && s.status !== "deleted");
  if (!shop) return NextResponse.json({ error: "Shop not found" }, { status: 404 });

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

  return NextResponse.json({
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
  });
}

export async function POST(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  }
  const session = { ...auth.session, shopId: auth.shop.id };

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

  const state = getStore();
  const shop = state.shops.find((s) => s.id === session.shopId && s.status !== "deleted");
  if (!shop) return NextResponse.json({ error: "Shop not found" }, { status: 404 });

  const action = String(body.action || "");

  if (action === "save_gst_settings") {
    const gstin = String(body.gstin || "").trim().toUpperCase();
    if (gstin && !validateGstin(gstin)) {
      return NextResponse.json({ error: "सही 15 अंकों का GSTIN डालें।" }, { status: 400 });
    }
    shop.gstin = gstin || null;
    shop.state = sanitizeText(String(body.state || "Uttar Pradesh"), 60);
    shop.invoicePrefix = sanitizeText(String(body.invoicePrefix || "DY"), 12).toUpperCase() || "DY";
    shop.updatedAt = new Date().toISOString();
    saveStore(state);
    return NextResponse.json({ ok: true });
  }

  if (action === "create_bill") {
    const lines = (body.lines as Array<{
      catalogItemId: string | null;
      itemName: string;
      quantity: number;
      unitPrice: number;
      hsn?: string | null;
      gstRate?: number;
    }>) || [];
    if (lines.length === 0) {
      return NextResponse.json({ error: "बिल में कम से कम 1 सामान जोड़ें।" }, { status: 400 });
    }

    const result = createPharmacyBill(state, {
      shopId: shop.id,
      customerName: body.customerName ? sanitizeText(String(body.customerName), 80) : null,
      customerPhone: body.customerPhone ? sanitizeText(String(body.customerPhone), 20) : null,
      customerState: body.customerState ? sanitizeText(String(body.customerState), 60) : null,
      payment: (body.payment as "cash" | "upi" | "khata") || "cash",
      overrideReason: body.overrideReason ? sanitizeText(String(body.overrideReason), 200) : null,
      doctorName: body.doctorName ? sanitizeText(String(body.doctorName), 80) : null,
      doctorRegNo: body.doctorRegNo ? sanitizeText(String(body.doctorRegNo), 50) : null,
      isOnlineOrder: Boolean(body.isOnlineOrder),
      prescriptionId: body.prescriptionId ? String(body.prescriptionId) : null,
      lines,
    });

    if (!result.ok) {
      const status = result.code === "INSUFFICIENT_STOCK" ? 409 : 400;
      return NextResponse.json(result, { status });
    }
    saveStore(state);

    const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
    const pdfUrl = `${origin}/api/shop/pharmacy/bill-pdf?id=${result.bill.id}&token=${result.bill.shareToken}`;
    const whatsappShareUrl = result.bill.customerPhone
      ? `https://wa.me/${result.bill.customerPhone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(
          `नमस्ते ${result.bill.customerName || ""}, ${shop.name} का आपका बिल (${result.bill.invoiceNo}) ₹${result.bill.total}: ${pdfUrl}`
        )}`
      : `https://wa.me/?text=${encodeURIComponent(
          `${shop.name} का बिल (${result.bill.invoiceNo}) ₹${result.bill.total}: ${pdfUrl}`
        )}`;

    return NextResponse.json(
      {
        ok: true,
        bill: result.bill,
        h1Entries: result.h1Entries,
        pdfUrl,
        whatsappShareUrl,
      },
      { status: 201 }
    );
  }

  if (action === "return_bill") {
    const billId = String(body.billId || "");
    const reason = sanitizeText(String(body.reason || "ग्राहक वापसी"), 200);
    const res = returnOrCancelBill(state, { shopId: shop.id, billId, reason });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    saveStore(state);
    return NextResponse.json({ ok: true, bill: res.bill });
  }

  if (action === "purchase_entry") {
    const supplierName = sanitizeText(String(body.supplierName || ""), 100);
    const invoiceNo = sanitizeText(String(body.invoiceNo || ""), 50);
    const invoiceDate = String(body.invoiceDate || new Date().toISOString().slice(0, 10));
    const lines = (body.lines as Array<{
      catalogItemId: string;
      itemName: string;
      batchNo: string;
      expiryDate: string;
      quantity: number;
      purchaseRate: number;
      mrp: number | null;
    }>) || [];
    if (!supplierName || !invoiceNo || lines.length === 0) {
      return NextResponse.json({ error: "सप्लायर, इनवॉइस नंबर और आइटम भरें।" }, { status: 400 });
    }
    const invoice = recordPurchaseInvoice(state, {
      shopId: shop.id,
      supplierName,
      invoiceNo,
      invoiceDate,
      lines,
    });
    saveStore(state);
    return NextResponse.json({ ok: true, invoice }, { status: 201 });
  }

  if (action === "import_preview") {
    const csvText = String(body.csvText || "");
    const { headers, rows } = parseImportTable(csvText);
    if (headers.length === 0 || rows.length === 0) {
      return NextResponse.json({ error: "फ़ाइल खाली है या कॉलम नहीं मिले।" }, { status: 400 });
    }
    const mapping = (body.mapping as ImportColumnMapping | undefined) || autoGuessImportMapping(headers);
    const preview = previewStockImport(state, rows, mapping);
    return NextResponse.json({
      headers,
      mapping,
      matched: preview.matched,
      unmatched: preview.unmatched,
    });
  }

  if (action === "import_commit") {
    const matched = (body.matched as Parameters<typeof commitStockImport>[1]["matched"]) || [];
    const unmatchedToSubmit =
      (body.unmatchedToSubmit as Parameters<typeof commitStockImport>[1]["unmatchedToSubmit"]) || [];
    const res = commitStockImport(state, {
      shopId: shop.id,
      matched,
      unmatchedToSubmit,
    });
    saveStore(state);
    return NextResponse.json({ ok: true, ...res });
  }

  if (action === "confirm_prescription") {
    const rxId = String(body.prescriptionId || "");
    const rx = (state.prescriptionUploads || []).find(
      (p) => p.id === rxId && p.shopId === shop.id && !p.deletedAt
    );
    if (!rx) return NextResponse.json({ error: "पर्चा नहीं मिला।" }, { status: 404 });
    const nowIso = new Date().toISOString();
    rx.pharmacyConfirmedAt = nowIso;
    rx.pharmacyConfirmedBy = shop.pharmacistName || shop.ownerName;
    if (!state.prescriptionAccessLogs) state.prescriptionAccessLogs = [];
    state.prescriptionAccessLogs.push({
      id: `rxlog_${Date.now()}`,
      prescriptionId: rx.id,
      viewerRole: "shopkeeper",
      viewerId: shop.id,
      action: "confirm",
      createdAt: nowIso,
    });
    saveStore(state);
    return NextResponse.json({ ok: true, prescription: rx });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
