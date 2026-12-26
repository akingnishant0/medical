import { NextRequest, NextResponse } from "next/server";
import { deleteImportProfileRepo, importProfileTableExistsRepo, withPharmacyState } from "@/lib/repo/pharmacy";
import { sanitizeText } from "@/lib/security";
import { getAuthenticatedShopSession } from "@/lib/session";
import { validateGstin } from "@/lib/compliance";
import type { DatabaseState, Shop } from "@/lib/types";
import {
  computeProfitReport,
  createPharmacyBill,
  getExpiryAlerts,
  recordPurchaseInvoice,
  returnOrCancelBill,
} from "@/lib/pharmacy/billing";
import {
  commitStockImport,
  getStockUpdateStatus,
  normalizeExpiryDate,
  parseImportFile,
  parseImportSource,
  parseImportTable,
  previewStockImport,
  type ImportColumnMapping,
} from "@/lib/pharmacy/import";
import { MAX_IMPORT_FILE_BYTES, SpreadsheetError } from "@/lib/pharmacy/spreadsheet";
import {
  columnSamples,
  detectExpiryFormat,
  getShopImportProfile,
  mrpWarning,
  resolveImportMapping,
  saveImportProfile,
} from "@/lib/pharmacy/import-profile";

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
  if (auth.shop.status === "deleted") return NextResponse.json({ error: "Shop not found" }, { status: 404 });

  // Pharmacy data comes from Supabase on live (it used to be read from the file store only,
  // so bills, batches and the H1 register were lost on every deploy).
  try {
    const payload = await withPharmacyState(auth.shop, (state, shop) => buildPharmacyPayload(state, shop), { save: false });
    return NextResponse.json(payload);
  } catch (e) {
    return pharmacyDbError(e);
  }
}

function pharmacyDbError(e: unknown) {
  const msg = e instanceof Error ? e.message : "";
  if (/(column|relation) .* does not exist/i.test(msg)) {
    return NextResponse.json(
      { error: "डेटाबेस में फ़ार्मेसी टेबल पूरी नहीं हैं। एडमिन को medilist-pharmacy-stock-supabase.sql चलानी होगी।" },
      { status: 503 }
    );
  }
  throw e;
}

function buildPharmacyPayload(state: DatabaseState, shop: Shop) {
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
    stockUpdate: getStockUpdateStatus(state, shop.id),
    importProfile: (() => {
      const p = getShopImportProfile(state, shop.id);
      return p ? { headers: p.headers, mapping: p.mapping, expiryFormat: p.expiryFormat, source: p.source, confirmedAt: p.confirmedAt } : null;
    })(),
  };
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

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

  if (auth.shop.status === "deleted") return NextResponse.json({ error: "Shop not found" }, { status: 404 });
  const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;

  if (body.action === "reset_import_profile") {
    try {
      await deleteImportProfileRepo(auth.shop.id);
      return NextResponse.json({ ok: true });
    } catch (e) {
      return pharmacyDbError(e);
    }
  }

  try {
    // Each action runs on this shop's pharmacy data; changes are saved only when the action
    // succeeded (ok: true), in one transaction on Supabase.
    const out = await withPharmacyState(
      auth.shop,
      (state, shop) => handlePharmacyAction(state, shop, body, origin),
      { save: (r) => r.save }
    );
    const resBody = out.after ? out.after() : out.body;
    if (body.action === "import_commit" && out.status === 200) {
      // Before stock_import_profile's SQL is run the stock still saves, only the layout is not remembered.
      resBody.profileSaved = await importProfileTableExistsRepo().catch(() => false);
    }
    return NextResponse.json(resBody, { status: out.status });
  } catch (e) {
    return pharmacyDbError(e);
  }
}

type ActionResult = {
  status: number;
  body: Record<string, unknown>;
  save: boolean;
  /** Builds the response after saving: on Supabase new rows get their stored ids only then. */
  after?: () => Record<string, unknown>;
};
const ok = (body: Record<string, unknown>, status = 200): ActionResult => ({ status, body, save: true });
const fail = (body: Record<string, unknown>, status = 400): ActionResult => ({ status, body, save: false });

function handlePharmacyAction(
  state: DatabaseState,
  shop: Shop,
  body: Record<string, unknown>,
  origin: string
): ActionResult {
  const action = String(body.action || "");

  if (action === "save_gst_settings") {
    const gstin = String(body.gstin || "").trim().toUpperCase();
    if (gstin && !validateGstin(gstin)) {
      return fail({ error: "सही 15 अंकों का GSTIN डालें।" }, 400);
    }
    shop.gstin = gstin || null;
    shop.state = sanitizeText(String(body.state || "Uttar Pradesh"), 60);
    shop.invoicePrefix = sanitizeText(String(body.invoicePrefix || "DY"), 12).toUpperCase() || "DY";
    shop.updatedAt = new Date().toISOString();
    return ok({ ok: true });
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
      return fail({ error: "बिल में कम से कम 1 सामान जोड़ें।" }, 400);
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
      return fail(result as unknown as Record<string, unknown>, status);
    }

    const bill = result.bill;
    const h1Entries = result.h1Entries;
    const respond = () => {
      const pdfUrl = `${origin}/api/shop/pharmacy/bill-pdf?id=${bill.id}&token=${bill.shareToken}`;
      const whatsappShareUrl = bill.customerPhone
        ? `https://wa.me/${bill.customerPhone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(
            `नमस्ते ${bill.customerName || ""}, ${shop.name} का आपका बिल (${bill.invoiceNo}) ₹${bill.total}: ${pdfUrl}`
          )}`
        : `https://wa.me/?text=${encodeURIComponent(`${shop.name} का बिल (${bill.invoiceNo}) ₹${bill.total}: ${pdfUrl}`)}`;
      return { ok: true, bill, h1Entries, pdfUrl, whatsappShareUrl };
    };
    return { status: 201, body: {}, save: true, after: respond };
  }

  if (action === "return_bill") {
    const billId = String(body.billId || "");
    const reason = sanitizeText(String(body.reason || "ग्राहक वापसी"), 200);
    const res = returnOrCancelBill(state, { shopId: shop.id, billId, reason });
    if (!res.ok) return fail({ error: res.error }, 400);
    return ok({ ok: true, bill: res.bill });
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
      return fail({ error: "सप्लायर, इनवॉइस नंबर और आइटम भरें।" }, 400);
    }
    const invoice = recordPurchaseInvoice(state, {
      shopId: shop.id,
      supplierName,
      invoiceNo,
      invoiceDate,
      lines,
    });
    return ok({ ok: true, invoice }, 201);
  }

  if (action === "import_preview" || action === "import_commit") {
    const table = readImportTable(body);
    if ("error" in table) return fail({ error: table.error }, 400);
    const { headers, rows, fileName } = table;
    if (headers.length === 0 || rows.length === 0) {
      return fail({ error: "फ़ाइल खाली है या कॉलम नहीं मिले।" }, 400);
    }
    const resolved = resolveImportMapping({
      headers,
      profile: getShopImportProfile(state, shop.id),
      chosen: cleanMapping(body.mapping, headers),
    });
    const mapping = resolved.mapping;
    if (!mapping.itemName || !mapping.quantity) {
      return fail({ error: "दवा के नाम और मात्रा वाला कॉलम चुनें।", headers, mapping }, 400);
    }
    const preview = previewStockImport(state, rows, mapping);
    const source = parseImportSource(body.source);
    const priceWarning = mrpWarning(rows, mapping);

    if (action === "import_preview") {
      return {
        status: 200,
        save: false,
        body: {
          headers,
          mapping,
          mappingSource: resolved.mappingSource,
          confidence: resolved.confidence,
          needsConfirm: resolved.needsConfirm,
          uncertainFields: resolved.uncertainFields,
          samples: columnSamples(rows, headers),
          mrpWarning: priceWarning,
          fileName,
          totalRows: rows.length,
          issueCount: preview.issueCount,
          matched: preview.matched,
          unmatched: preview.unmatched,
        },
      };
    }

    // A new layout is saved only after the shop has looked at the columns (above all MRP) once.
    if (resolved.needsConfirm && body.confirmColumns !== true) {
      return fail(
        {
          error: "पहले कॉलम जाँचकर पुष्टि करें (ख़ासकर MRP वाला कॉलम), फिर सेव करें।",
          code: "CONFIRM_COLUMNS",
          headers,
          mapping,
        },
        409
      );
    }

    // Commit re-reads the same file on the server, so only what the preview showed is saved.
    const res = commitStockImport(state, {
      shopId: shop.id,
      matched: preview.matched,
      unmatchedToSubmit: body.submitUnmatched === false ? [] : preview.unmatched,
      source,
      fileName,
      replaceBatches: true,
      rowsTotal: preview.matched.length + preview.unmatched.length,
      issueCount: preview.issueCount,
    });
    // Remember this shop's layout: next upload asks nothing, export uses the same columns.
    const expiryFormat = mapping.expiryDate
      ? detectExpiryFormat(rows.map((r) => r[mapping.expiryDate!] || "").filter(Boolean))
      : null;
    const profile = saveImportProfile(state, { shopId: shop.id, headers, mapping, expiryFormat, source });
    return ok({ ok: true, ...res, profileHeaders: profile.headers });
  }

  if (action === "manual_stock") {
    const catalogItemId = String(body.catalogItemId || "");
    const item = state.catalogItems.find((c) => c.id === catalogItemId);
    if (!item) return fail({ error: "दवा चुनें।" }, 400);
    const quantity = Number(body.quantity);
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > 1_000_000) {
      return fail({ error: "सही मात्रा डालें (0 या उससे ज़्यादा)।" }, 400);
    }
    const batchNo = sanitizeText(String(body.batchNo || ""), 40);
    const expRaw = String(body.expiryDate || "").trim();
    const expiryDate = expRaw ? normalizeExpiryDate(expRaw) : "";
    if (expRaw && !expiryDate) return fail({ error: "एक्सपायरी सही नहीं है (जैसे 12/2027 या 2027-12-31)।" }, 400);
    const hasBatch = state.stockBatches?.some(
      (b) => b.shopId === shop.id && b.catalogItemId === item.id && b.batchNo.toLowerCase() === batchNo.toLowerCase()
    );
    if (batchNo && !expiryDate && !hasBatch) {
      return fail({ error: "नए बैच के लिए एक्सपायरी डालें।" }, 400);
    }
    const mrp = body.mrp === undefined || body.mrp === null || body.mrp === "" ? null : Number(body.mrp);
    const rate = body.rate === undefined || body.rate === null || body.rate === "" ? 0 : Number(body.rate);
    const res = commitStockImport(state, {
      shopId: shop.id,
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
    const stock = state.shopStock.find((s) => s.shopId === shop.id && s.catalogItemId === item.id);
    return ok({ ok: true, log: res.log, quantity: stock?.quantity ?? null });
  }

  if (action === "confirm_prescription") {
    const rxId = String(body.prescriptionId || "");
    const rx = (state.prescriptionUploads || []).find(
      (p) => p.id === rxId && p.shopId === shop.id && !p.deletedAt
    );
    if (!rx) return fail({ error: "पर्चा नहीं मिला।" }, 404);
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
    return ok({ ok: true, prescription: rx });
  }

  return fail({ error: "Unknown action" });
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
