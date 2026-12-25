import { NextRequest, NextResponse } from "next/server";
import {
  confirmPrescriptionRepo,
  createPharmacyBillRepo,
  getPharmacyDashboardRepo,
  recordPurchaseInvoiceRepo,
  returnOrCancelBillRepo,
  saveShopGstSettingsRepo,
} from "@/lib/repo";
import { sanitizeText } from "@/lib/security";
import { getAuthenticatedShopSession } from "@/lib/session";
import { validateGstin } from "@/lib/compliance";
import {
  autoGuessImportMapping,
  commitStockImport,
  normalizeExpiryDate,
  parseImportFile,
  parseImportSource,
  parseImportTable,
  previewStockImport,
  type ImportColumnMapping,
} from "@/lib/pharmacy/import";
import { MAX_IMPORT_FILE_BYTES, SpreadsheetError } from "@/lib/pharmacy/spreadsheet";
import { getStockUpdateStatusRepo, withPharmacyState } from "@/lib/repo/pharmacy-stock";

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
  // Weekly stock "last updated"; the panel still opens if this one read fails.
  const stockUpdate = await getStockUpdateStatusRepo(auth.shop.id).catch(() => null);
  return NextResponse.json({ ...data, stockUpdate });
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

  if (action === "import_preview" || action === "import_commit") {
    const table = readImportTable(body);
    if ("error" in table) return NextResponse.json({ error: table.error }, { status: 400 });
    const { headers, rows, fileName } = table;
    if (headers.length === 0 || rows.length === 0) {
      return NextResponse.json({ error: "फ़ाइल खाली है या कॉलम नहीं मिले।" }, { status: 400 });
    }
    const mapping = cleanMapping(body.mapping, headers) || autoGuessImportMapping(headers);
    if (!mapping.itemName || !mapping.quantity) {
      return NextResponse.json({ error: "दवा के नाम और मात्रा वाला कॉलम चुनें।", headers, mapping }, { status: 400 });
    }
    const source = parseImportSource(body.source);
    const commit = action === "import_commit";

    // Commit re-reads the same file on the server, so only what the preview showed is saved.
    const out = await withPharmacyState(
      shop,
      (state, liveShop) => {
        const preview = previewStockImport(state, rows, mapping);
        if (!commit) {
          return {
            headers,
            mapping,
            fileName,
            totalRows: rows.length,
            issueCount: preview.issueCount,
            matched: preview.matched,
            unmatched: preview.unmatched,
          } as Record<string, unknown>;
        }
        const res = commitStockImport(state, {
          shopId: liveShop.id,
          matched: preview.matched,
          unmatchedToSubmit: body.submitUnmatched === false ? [] : preview.unmatched,
          source,
          fileName,
          replaceBatches: true,
          rowsTotal: preview.matched.length + preview.unmatched.length,
          issueCount: preview.issueCount,
        });
        return { ok: true, ...res } as Record<string, unknown>;
      },
      { save: commit }
    );
    return NextResponse.json(out);
  }

  if (action === "manual_stock") {
    const catalogItemId = String(body.catalogItemId || "");
    const quantity = Number(body.quantity);
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > 1_000_000) {
      return NextResponse.json({ error: "सही मात्रा डालें (0 या उससे ज़्यादा)।" }, { status: 400 });
    }
    const batchNo = sanitizeText(String(body.batchNo || ""), 40);
    const expRaw = String(body.expiryDate || "").trim();
    const expiryDate = expRaw ? normalizeExpiryDate(expRaw) : "";
    if (expRaw && !expiryDate) {
      return NextResponse.json({ error: "एक्सपायरी सही नहीं है (जैसे 12/2027 या 2027-12-31)।" }, { status: 400 });
    }
    const mrp = body.mrp === undefined || body.mrp === null || body.mrp === "" ? null : Number(body.mrp);
    const rate = body.rate === undefined || body.rate === null || body.rate === "" ? 0 : Number(body.rate);

    const out = await withPharmacyState(
      shop,
      (state, liveShop) => {
        const item = state.catalogItems.find((c) => c.id === catalogItemId);
        if (!item) return { status: 400, body: { error: "दवा चुनें।" } };
        const hasBatch = state.stockBatches?.some(
          (b) => b.shopId === liveShop.id && b.catalogItemId === item.id && b.batchNo.toLowerCase() === batchNo.toLowerCase()
        );
        if (batchNo && !expiryDate && !hasBatch) return { status: 400, body: { error: "नए बैच के लिए एक्सपायरी डालें।" } };
        const res = commitStockImport(state, {
          shopId: liveShop.id,
          source: "manual",
          replaceBatches: false,
          rowsTotal: 1,
          matched: [
            {
              rowIndex: 1,
              itemName: item.nameHi,
              batchNo,
              expiryDate,
              quantity: Math.round(quantity),
              mrp: mrp !== null && Number.isFinite(mrp) ? mrp : null,
              rate: Number.isFinite(rate) ? rate : 0,
              barcode: null,
              matchedCatalogItemId: item.id,
              matchedLabel: item.nameHi,
            },
          ],
        });
        const stock = state.shopStock.find((x) => x.shopId === liveShop.id && x.catalogItemId === item.id);
        return { status: 200, body: { ok: true, log: res.log, quantity: stock?.quantity ?? null } };
      },
      { save: (r) => r.status === 200 }
    );
    return NextResponse.json(out.body, { status: out.status });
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

/**
 * The stock file from the request: a file sent as base64 (Excel .xlsx, CSV, TSV, or the HTML
 * ".xls" some software saves), or pasted CSV text.
 */
function readImportTable(
  body: Record<string, unknown>
): { headers: string[]; rows: Record<string, string>[]; fileName: string | null } | { error: string } {
  const fileName = body.fileName ? sanitizeText(String(body.fileName), 200) : null;
  const b64 = typeof body.fileBase64 === "string" ? body.fileBase64.replace(/^data:[^,]*,/, "") : "";
  if (b64) {
    if (b64.length > Math.ceil((MAX_IMPORT_FILE_BYTES * 4) / 3) + 8) {
      return { error: "फ़ाइल 3 MB से बड़ी है। कृपया छोटी फ़ाइल या CSV भेजें।" };
    }
    try {
      const parsed = parseImportFile(Buffer.from(b64, "base64"), fileName || "");
      return { headers: parsed.headers, rows: parsed.rows, fileName };
    } catch (e) {
      if (e instanceof SpreadsheetError) return { error: e.message };
      return { error: "फ़ाइल पढ़ी नहीं जा सकी। Excel (.xlsx) या CSV फ़ाइल डालें।" };
    }
  }
  const csvText = String(body.csvText || "");
  if (csvText.length > MAX_IMPORT_FILE_BYTES) return { error: "फ़ाइल 3 MB से बड़ी है।" };
  const { headers, rows } = parseImportTable(csvText);
  return { headers, rows, fileName };
}

/** A column choice from the preview screen, kept only if every chosen column is in the file. */
function cleanMapping(raw: unknown, headers: string[]): ImportColumnMapping | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const pick = (k: string) => {
    const v = typeof r[k] === "string" ? (r[k] as string) : "";
    return v && headers.includes(v) ? v : undefined;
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
