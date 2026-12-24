import { NextRequest, NextResponse } from "next/server";
import {
  commitStockImportRepo,
  confirmPrescriptionRepo,
  createPharmacyBillRepo,
  getPharmacyDashboardRepo,
  previewStockImportRepo,
  recordPurchaseInvoiceRepo,
  returnOrCancelBillRepo,
  saveShopGstSettingsRepo,
} from "@/lib/repo";
import { sanitizeText } from "@/lib/security";
import { getAuthenticatedShopSession } from "@/lib/session";
import { validateGstin } from "@/lib/compliance";
import {
  autoGuessImportMapping,
  parseImportTable,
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

  const data = await getPharmacyDashboardRepo(auth.shop.id);
  if (!data) return NextResponse.json({ error: "Shop not found" }, { status: 404 });
  return NextResponse.json(data);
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
  const shop = auth.shop;
  if (shop.status === "deleted") {
    return NextResponse.json({ error: "Shop not found" }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

  const action = String(body.action || "");

  if (action === "save_gst_settings") {
    const gstin = String(body.gstin || "").trim().toUpperCase();
    if (gstin && !validateGstin(gstin)) {
      return NextResponse.json({ error: "सही 15 अंकों का GSTIN डालें।" }, { status: 400 });
    }
    await saveShopGstSettingsRepo({
      shopId: shop.id,
      gstin: gstin || null,
      stateName: sanitizeText(String(body.state || "Uttar Pradesh"), 60),
      invoicePrefix: sanitizeText(String(body.invoicePrefix || "DY"), 12).toUpperCase() || "DY",
    });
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

    const result = await createPharmacyBillRepo({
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
    const res = await returnOrCancelBillRepo({ shopId: shop.id, billId, reason });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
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
    const invoice = await recordPurchaseInvoiceRepo({
      shopId: shop.id,
      supplierName,
      invoiceNo,
      invoiceDate,
      lines,
    });
    return NextResponse.json({ ok: true, invoice }, { status: 201 });
  }

  if (action === "import_preview") {
    const csvText = String(body.csvText || "");
    const { headers, rows } = parseImportTable(csvText);
    if (headers.length === 0 || rows.length === 0) {
      return NextResponse.json({ error: "फ़ाइल खाली है या कॉलम नहीं मिले।" }, { status: 400 });
    }
    const mapping = (body.mapping as ImportColumnMapping | undefined) || autoGuessImportMapping(headers);
    const preview = await previewStockImportRepo(shop.id, rows, mapping);
    return NextResponse.json({
      headers,
      mapping,
      matched: preview.matched,
      unmatched: preview.unmatched,
    });
  }

  if (action === "import_commit") {
    const matched = (body.matched as Parameters<typeof commitStockImportRepo>[0]["matched"]) || [];
    const unmatchedToSubmit =
      (body.unmatchedToSubmit as Parameters<typeof commitStockImportRepo>[0]["unmatchedToSubmit"]) || [];
    const res = await commitStockImportRepo({
      shopId: shop.id,
      matched,
      unmatchedToSubmit,
    });
    return NextResponse.json({ ok: true, ...res });
  }

  if (action === "confirm_prescription") {
    const rxId = String(body.prescriptionId || "");
    const rx = await confirmPrescriptionRepo({
      prescriptionId: rxId,
      shopId: shop.id,
      confirmedBy: shop.pharmacistName || shop.ownerName,
    });
    if (!rx) return NextResponse.json({ error: "पर्चा नहीं मिला।" }, { status: 404 });
    return NextResponse.json({ ok: true, prescription: rx });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
