import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  resetStoreForTests,
  createSeedState,
  createBillAndDecrementStock,
  getFreshWholesaleRates,
} from "../src/lib/store";
import {
  parseShoppingList,
  parseStockUpdate,
  parseBillMessage,
  parseWholesaleRates,
  resolveWholesaleRateQuery,
} from "../src/lib/ai";
import { parseCatalogCsv } from "../src/lib/csv";
import { toCoarseAreaCell } from "../src/lib/geo";
import {
  verifyWhatsappSignature,
  getSessionSecret,
  createSessionToken,
} from "../src/lib/security";
import { transcribeVoiceNote, hasGarbledEncoding } from "../src/lib/stt";
import { handleIncomingWhatsappMessage } from "../src/lib/whatsapp/engine";
import { GET as wholesalerDashboardGet, POST as wholesalerDashboardPost } from "../src/app/api/wholesaler/dashboard/route";
import { GET as shopManageGet } from "../src/app/api/shop/manage/route";
import { POST as morningCronPost } from "../src/app/api/cron/morning-briefing/route";
import {
  parseWholesaleOrderIntent,
  compareWholesalersForOrder,
  createConfirmedWholesaleOrders,
} from "../src/lib/wholesale";
import { buildShopStockBriefing, ensureShopSlug, getShopRedirectTarget, buildComplianceReminders } from "../src/lib/store";
import { generateShopQrPng, generateShopQrPdf } from "../src/lib/qr";
import { getDnsInstructions, isValidDomainName } from "../src/lib/domains/vercel";
import { isPrivateSensitiveDocument, getPublicDocumentsForShop } from "../src/lib/documents";
import { getSuggestedLicensesForCategory, isMedicalShopCategory } from "../src/config/compliance";
import { GET as qrRedirectGet } from "../src/app/q/[shopId]/route";
import { GET as docFileGet } from "../src/app/api/documents/[id]/file/route";
import { POST as otpPost } from "../src/app/api/vendor/otp/route";
import { POST as paymentPost } from "../src/app/api/shop/payment/route";
import { GET as shopDocsGet, POST as shopDocsPost } from "../src/app/api/shop/documents/route";
import { GET as adminDocsGet, POST as adminDocsPost } from "../src/app/api/admin/documents/route";
import { POST as adminPwResetPost } from "../src/app/api/admin/password-reset/route";
import { GET as adminAuditLogsGet } from "../src/app/api/admin/audit-logs/route";
import { POST as shopManagePost } from "../src/app/api/shop/manage/route";
import { getOtpChallenge } from "../src/lib/repo";
import { GET as publicShopGet } from "../src/app/api/s/[slug]/route";
import { isAdminTestOtpEnabled, recordAdminTestOtp, listAdminTestOtps } from "../src/lib/otp";
import { POST as adminQueuesPost } from "../src/app/api/admin/queues/route";
import {
  validateGstin,
  validateFssai,
  validateUtr,
  buildUpiPaymentLink,
  evaluateShopVisibility,
  freeTrialEndDate,
  COMPLIANCE_RULES,
} from "../src/lib/compliance";
import { KNOWN_AREAS, resolveAreaOrPincode } from "../src/lib/geo";
import { UP_DISTRICTS, UP_DIVISIONS, isValidUpPincode, findUpDistrict, findUpDistrictCandidates } from "../src/data/up-districts";
import { GET as upLocationsGet } from "../src/app/api/locations/up/route";
import { GET as serviceRequestGet, POST as serviceRequestPost } from "../src/app/api/services/request/route";
import { POST as privacyPost } from "../src/app/api/privacy/route";
import { POST as buyerOtpPost } from "../src/app/api/buyer/otp/route";
import { POST as buyerAuthPost } from "../src/app/api/buyer/auth/route";
import { POST as vendorAuthPost } from "../src/app/api/vendor/auth/route";
import { GET as shopSessionGet } from "../src/app/api/shop/session/route";
import { filterCatalogForShopCategory } from "../src/lib/categories";
import { getBusinessProfile } from "../src/config/business-profiles";
import { GET as vendorOtpGet } from "../src/app/api/vendor/otp/route";
import { msg91OtpProvider } from "../src/lib/otp";
import { POST as vendorOnboardPost } from "../src/app/api/vendor/onboard/route";
import { GET as adminOtpTestGet, POST as adminOtpTestPost } from "../src/app/api/admin/otp-test/route";
import {
  createPharmacyBill,
  returnOrCancelBill,
  recordPurchaseInvoice,
  computeGstSplit,
  computeProfitReport,
  getExpiryAlerts,
} from "../src/lib/pharmacy/billing";
import {
  parseImportTable,
  autoGuessImportMapping,
  previewStockImport,
  commitStockImport,
} from "../src/lib/pharmacy/import";
import { GET as doctorsGet, POST as doctorsPost, PATCH as doctorsPatch } from "../src/app/api/doctors/route";
import {
  GET as rxGet,
  POST as rxPost,
  DELETE as rxDelete,
} from "../src/app/api/prescriptions/route";
import { GET as h1ExportGet } from "../src/app/api/shop/pharmacy/h1-export/route";
import { GET as buyerSessionGet } from "../src/app/api/buyer/session/route";
import { GET as listsGet, POST as listsPost } from "../src/app/api/lists/route";
import { GET as shopListsGet, PATCH as shopListsPatch } from "../src/app/api/shop/lists/route";
import { getDataBackend } from "../src/db";
import { getPrivateStorage } from "../src/lib/storage";
import {
  findNearbyShops,
  upsertShopStockRepo,
  listShopStock,
  createPaymentSubmissionRepo,
} from "../src/lib/repo";
import { getOtpProvider, mockOtpProvider, checkOtpSendRateLimit, OTP_CONFIG } from "../src/lib/otp";
import { getStore } from "../src/lib/store";
import {
  INDIA_STATES,
  getEnabledStates,
  getStateByCode,
  isValidPincodeForState,
  findDistrictAcrossIndia,
} from "../src/data/india-states";
import { MAIN_BUSINESS_CATEGORIES } from "../src/data/marketplace";
import { NextRequest } from "next/server";
import crypto from "node:crypto";

describe("Medical Core Tests", () => {
  beforeEach(() => {
    resetStoreForTests(createSeedState());
  });

  it("parses voice billing with khata ('उधार में लिखो') and decrements shop_stock accurately", async () => {
    const state = createSeedState();
    const shopId = "shop_medcare";
    const dolo = state.catalogItems.find((c) => c.barcode === "8901425000100")!;
    const beforeQty = state.shopStock.find(
      (s) => s.shopId === shopId && s.catalogItemId === dolo.id
    )!.quantity!;

    const parsedBill = await parseBillMessage("दो डोलो, एक ORS, उधार में लिखो रमेश जी", state.catalogItems);

    assert.equal(parsedBill.isKhata, true);
    assert.equal(parsedBill.payment, "khata");
    assert.equal(parsedBill.customerName, "रमेश जी");
    assert.equal(parsedBill.lines.length, 2);

    const { bill, khataEntry, decremented } = createBillAndDecrementStock(state, {
      shopId,
      customerName: parsedBill.customerName,
      payment: parsedBill.payment,
      lines: parsedBill.lines,
    });

    assert.equal(bill.payment, "khata");
    assert.ok(khataEntry !== null);
    assert.equal(khataEntry!.amount, bill.total);
    assert.equal(khataEntry!.direction, "debit");

    const afterQty = state.shopStock.find(
      (s) => s.shopId === shopId && s.catalogItemId === dolo.id
    )!.quantity!;
    assert.equal(afterQty, beforeQty - 2);
    assert.ok(decremented.some((d) => d.catalogItemId === dolo.id && d.after === beforeQty - 2));
  });

  it("clamps decremented stock at zero and preserves null ('count unknown')", () => {
    const state = createSeedState();
    const shopId = "shop_medcare";
    const dolo = state.catalogItems.find((c) => c.barcode === "8901425000100")!;
    const ors = state.catalogItems.find((c) => c.barcode === "8901425000103")!;
    // null means "in stock, count unknown"
    state.shopStock.find((s) => s.shopId === shopId && s.catalogItemId === ors.id)!.quantity = null;

    createBillAndDecrementStock(state, {
      shopId,
      payment: "cash",
      lines: [
        { catalogItemId: dolo.id, itemName: dolo.nameHi, quantity: 999, unitPrice: 33 },
        { catalogItemId: ors.id, itemName: ors.nameHi, quantity: 2, unitPrice: 22 },
      ],
    });

    assert.equal(
      state.shopStock.find((s) => s.shopId === shopId && s.catalogItemId === dolo.id)!.quantity,
      0
    );
    // null means "in stock, count unknown" — must remain null
    assert.equal(
      state.shopStock.find((s) => s.shopId === shopId && s.catalogItemId === ors.id)!.quantity,
      null
    );
  });

  it("hides stale wholesale rates older than 2 days", () => {
    const state = createSeedState();
    const dolo = state.catalogItems.find((c) => c.barcode === "8901425000100")!;
    const fresh = getFreshWholesaleRates(state, dolo.id);

    // Seed contains a 4-day-old stale rate of ₹250 that MUST be hidden!
    assert.ok(fresh.length >= 1);
    assert.ok(!fresh.some((r) => r.id === "wr_stale_1"));
    assert.equal(fresh[0].rate, 270);
  });

  it("parses wholesaler rate list text into structured rates", async () => {
    const state = createSeedState();
    const rates = await parseWholesaleRates("डोलो 650 बॉक्स 270, क्रोसिन पत्ता 22, ORS पेटी 900", state.catalogItems);
    assert.equal(rates.length, 3);
    assert.equal(rates[0].rate, 270);
    assert.equal(rates[0].catalogItemId, state.catalogItems.find((c) => c.barcode === "8901425000100")!.id);
    assert.equal(rates[1].rate, 22);
    assert.equal(rates[2].rate, 900);
    assert.equal(rates[2].packSize, "पेटी");
  });

  it("parses Devanagari CSV rows with quoted pipe-separated aliases", () => {
    const csv = `barcode,brand,name_hi,name_en,category,size_value,size_unit,mrp,image_url,is_loose,aliases
8909999000011,Test,टेस्ट मसाला,Test Masala,Spices,100,g,50,,false,"masala|मसाला|test"`;
    const { items, errors } = parseCatalogCsv(csv);
    assert.equal(errors.length, 0);
    assert.equal(items.length, 1);
    assert.equal(items[0].nameHi, "टेस्ट मसाला");
    assert.ok(items[0].aliases.includes("मसाला"));
  });

  it("logs only coarse grid cell (DPDP Act) and validates WhatsApp HMAC signature", () => {
    const cell = toCoarseAreaCell({ lat: 28.5677123, lng: 77.2433987 }, "Lajpat Nagar");
    assert.equal(cell, "lajpat-nagar:28.57,77.24");

    process.env.WHATSAPP_APP_SECRET = "test-secret-123";
    const body = JSON.stringify({ hello: "world" });
    const sig =
      "sha256=" + crypto.createHmac("sha256", "test-secret-123").update(body).digest("hex");
    assert.equal(verifyWhatsappSignature(body, sig), true);
    assert.equal(verifyWhatsappSignature(body, "sha256=0000"), false);
    delete process.env.WHATSAPP_APP_SECRET;
  });

  it("Bug 4: no hardcoded admin credentials and ADMIN_SESSION_SECRET fails closed in production", () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevSecret = process.env.ADMIN_SESSION_SECRET;
    const prevEmail = process.env.ADMIN_EMAIL;
    const prevPass = process.env.ADMIN_PASSWORD;

    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
    const state = createSeedState();
    assert.equal(state.adminUsers.length, 0);

    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.ADMIN_SESSION_SECRET;
    assert.throws(() => getSessionSecret(), /ADMIN_SESSION_SECRET/);

    process.env.ADMIN_SESSION_SECRET = "super-secure-production-secret-12345";
    assert.equal(getSessionSecret(), "super-secure-production-secret-12345");

    (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
    if (prevSecret !== undefined) process.env.ADMIN_SESSION_SECRET = prevSecret;
    else delete process.env.ADMIN_SESSION_SECRET;
    if (prevEmail !== undefined) process.env.ADMIN_EMAIL = prevEmail;
    if (prevPass !== undefined) process.env.ADMIN_PASSWORD = prevPass;
  });

  it("Feature 1 & Cron: builds stock briefing (out/low/left) and sends morning WhatsApp briefing with CRON_SECRET", async () => {
    const state = createSeedState();
    const shop = state.shops.find((s) => s.id === "shop_medcare")!;
    shop.morningCheckinTime = "10:00";
    shop.lowStockThreshold = 10;
    // Set one item to 0 (out) and confirm Digene (6) is low
    const dolo = state.catalogItems.find((c) => c.barcode === "8901425000100")!;
    state.shopStock.find((s) => s.shopId === shop.id && s.catalogItemId === dolo.id)!.quantity = 0;

    const briefing = buildShopStockBriefing(state, shop);
    assert.equal(briefing.openingTime, "10:00");
    assert.ok(briefing.outOfStock.some((x) => x.nameHi.includes("डोलो")));
    assert.ok(briefing.lowStock.length >= 1);
    assert.match(briefing.summaryHi, /10:00/);
    assert.match(briefing.summaryHi, /खत्म/);
    assert.match(briefing.summaryHi, /कम हो रहा है/);

    // Verify cron rejects unauthenticated request
    process.env.CRON_SECRET = "test-cron-secret-xyz";
    const unauth = new NextRequest("http://localhost:3000/api/cron/morning-briefing?force=true", {
      method: "POST",
    });
    const unauthRes = await morningCronPost(unauth);
    assert.equal(unauthRes.status, 401);

    // Verify cron sends WhatsApp message at opening time even when browser is closed
    resetStoreForTests(state);
    const authed = new NextRequest(
      "http://localhost:3000/api/cron/morning-briefing?time=10:00",
      {
        method: "POST",
        headers: { Authorization: "Bearer test-cron-secret-xyz" },
      }
    );
    const authedRes = await morningCronPost(authed);
    assert.equal(authedRes.status, 200);
    const body = (await authedRes.json()) as {
      sentCount: number;
      sent: Array<{ mode: "text" | "template" }>;
    };
    assert.equal(body.sentCount, 1);
    // No inbound message in last 24h -> MUST use approved WhatsApp template mode
    assert.equal(body.sent[0].mode, "template");
    delete process.env.CRON_SECRET;
  });

  it("Feature 3 & 5: enforces separate roles (shopkeeper vs wholesaler) and lets wholesaler accept/reject order", async () => {
    const state = createSeedState();
    const shop = state.shops.find((s) => s.id === "shop_lifeline")!;
    const dolo = state.catalogItems.find((c) => c.barcode === "8901425000100")!;
    const comparison = compareWholesalersForOrder(state, shop, [
      { catalogItemId: dolo.id, quantity: 2 },
    ]);
    const [order] = createConfirmedWholesaleOrders(state, shop.id, "single", comparison);
    resetStoreForTests(state);

    const shopToken = createSessionToken({
      userId: shop.id,
      email: shop.phone,
      name: shop.ownerName,
      role: "shopkeeper",
      shopId: shop.id,
    });
    const wsToken = createSessionToken({
      userId: order.wholesalerId,
      email: "919822000001",
      name: "गुप्ता फ़ार्मा",
      role: "wholesaler",
      wholesalerId: order.wholesalerId,
    });

    // Cross-role isolation: shopkeeper CANNOT access wholesaler dashboard
    const badWsReq = new NextRequest("http://localhost:3000/api/wholesaler/dashboard", {
      headers: { cookie: `dy_wholesaler_session=${shopToken}` },
    });
    assert.equal((await wholesalerDashboardGet(badWsReq)).status, 401);

    // Cross-role isolation: wholesaler CANNOT access shopkeeper manage API
    const badShopReq = new NextRequest("http://localhost:3000/api/shop/manage", {
      headers: { cookie: `dy_shop_session=${wsToken}` },
    });
    assert.equal((await shopManageGet(badShopReq)).status, 401);

    // Wholesaler sees order and accepts it
    const wsGetReq = new NextRequest("http://localhost:3000/api/wholesaler/dashboard", {
      headers: { cookie: `dy_wholesaler_session=${wsToken}` },
    });
    const wsGetRes = await wholesalerDashboardGet(wsGetReq);
    assert.equal(wsGetRes.status, 200);
    const wsData = (await wsGetRes.json()) as { orders: Array<{ id: string; status: string }> };
    assert.ok(wsData.orders.some((o) => o.id === order.id));

    const decideReq = new NextRequest("http://localhost:3000/api/wholesaler/dashboard", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: `dy_wholesaler_session=${wsToken}`,
      },
      body: JSON.stringify({
        action: "decide_order",
        orderId: order.id,
        decision: "accepted",
      }),
    });
    assert.equal((await wholesalerDashboardPost(decideReq)).status, 200);
    assert.equal(state.wholesaleOrders.find((o) => o.id === order.id)!.status, "accepted");
  });

  it("Shop Page & Permanent QR: unique slug, /q redirect follows custom domain change, and valid PNG/PDF QR", async () => {
    const state = createSeedState();
    const shop = state.shops.find((s) => s.id === "shop_medcare")!;
    const slug = ensureShopSlug(state, shop);
    assert.equal(slug, "sharma-medical-store");

    // Default permanent QR redirects to /s/<slug>
    resetStoreForTests(state);
    const req1 = new NextRequest("http://localhost:3000/q/shop_medcare");
    const res1 = await qrRedirectGet(req1, { params: Promise.resolve({ shopId: "shop_medcare" }) });
    assert.equal(res1.status, 307);
    assert.match(res1.headers.get("location") || "", /\/s\/sharma-medical-store$/);

    // After custom domain is verified, same printed QR redirects to custom domain!
    shop.customDomain = "sharmamedical.in";
    shop.domainStatus = "verified";
    assert.equal(getShopRedirectTarget(state, shop, "http://localhost:3000"), "https://sharmamedical.in");

    const png = await generateShopQrPng("http://localhost:3000/q/shop_medcare");
    assert.equal(png[0], 0x89);
    assert.equal(png[1], 0x50); // 'P'
    assert.equal(png[2], 0x4e); // 'N'
    assert.equal(png[3], 0x47); // 'G'

    const pdf = await generateShopQrPdf({
      shopName: shop.name,
      permanentUrl: "http://localhost:3000/q/shop_medcare",
      shopSlug: slug,
    });
    const pdfHeader = Buffer.from(pdf.slice(0, 5)).toString("ascii");
    assert.equal(pdfHeader, "%PDF-");
  });

  it("Custom Domain DNS: validates domain format and generates Hindi CNAME/A instructions", () => {
    assert.equal(isValidDomainName("guptakirana.in"), true);
    assert.equal(isValidDomainName("shop.guptakirana.in"), true);
    assert.equal(isValidDomainName("not a domain"), false);

    const apex = getDnsInstructions("guptakirana.in");
    assert.equal(apex.aHost, "@");
    assert.ok(apex.instructionsHi.some((l) => l.includes("A रिकॉर्ड")));

    const sub = getDnsInstructions("shop.guptakirana.in");
    assert.equal(sub.cnameHost, "shop");
    assert.ok(sub.instructionsHi.some((l) => l.includes("CNAME")));
  });

  it("Compliance, Medical & Privacy: config suggestions, blocks Aadhaar/PAN publicly, verified vs submitted labels, and 30d/7d reminders", async () => {
    const medSuggestions = getSuggestedLicensesForCategory("Medical");
    assert.ok(medSuggestions.some((s) => s.docType === "drug_license"));
    assert.ok(medSuggestions.some((s) => s.docType === "pharmacist_reg"));
    assert.equal(isMedicalShopCategory("Medical"), true);

    // Private sensitive IDs (Aadhaar & PAN) MUST be blocked even if flagged isPublic=true
    assert.equal(isPrivateSensitiveDocument({ docType: "aadhaar", title: "Aadhaar Card", docNumber: "1234 5678 9012" }), true);
    assert.equal(isPrivateSensitiveDocument({ docType: "other", title: "Owner PAN", docNumber: "ABCDE1234F" }), true);
    assert.equal(isPrivateSensitiveDocument({ docType: "fssai", title: "FSSAI", docNumber: "23321001001234" }), false);

    const state = createSeedState();
    const docs = [
      ...state.shopDocuments!.filter((d) => d.shopId === "shop_lifeline"),
      {
        id: "doc_bad_aadhaar",
        shopId: "shop_lifeline",
        docType: "aadhaar",
        title: "आधार कार्ड",
        docNumber: "1234 5678 9012",
        issuingAuthority: "UIDAI",
        issuedOn: null,
        validTill: null,
        filePath: "secret.pdf",
        mimeType: "application/pdf",
        isPublic: true, // Attempted public flag — MUST still be blocked!
        verifiedAt: null,
        verifiedBy: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
    const pub = getPublicDocumentsForShop(docs);
    assert.equal(pub.some((d) => d.id === "doc_bad_aadhaar"), false);
    assert.equal(pub.find((d) => d.id === "doc_lifeline_dl")!.statusLabelHi, "सत्यापित");

    const medPub = getPublicDocumentsForShop(state.shopDocuments!.filter((d) => d.shopId === "shop_medcare"));
    assert.equal(medPub[0].statusLabelHi, "दुकानदार द्वारा दिया गया");

    // Gated file endpoint returns 403 for unauthenticated sensitive Aadhaar doc
    state.shopDocuments!.push(docs[docs.length - 1]);
    resetStoreForTests(state);
    const fileReq = new NextRequest("http://localhost:3000/api/documents/doc_bad_aadhaar/file");
    const fileRes = await docFileGet(fileReq, { params: Promise.resolve({ id: "doc_bad_aadhaar" }) });
    assert.equal(fileRes.status, 403);

    // 30-day expiry reminder (Lifeline drug licence expires in 20 days)
    const lifelineReminders = buildComplianceReminders(state, state.shops.find((s) => s.id === "shop_lifeline")!);
    assert.equal(lifelineReminders.expiringDocs.length, 1);
    assert.ok(lifelineReminders.messagesHi.some((m) => /समाप्त हो रहा है/.test(m)));

    // 7-day medical weekly stock reminder (Sharma Medical stock updated 9 days ago)
    const nineDaysAgo = new Date(Date.now() - 9 * 24 * 60 * 60 * 1000).toISOString();
    state.shopStock.filter((st) => st.shopId === "shop_medcare").forEach((st) => (st.updatedAt = nineDaysAgo));
    const medReminders = buildComplianceReminders(state, state.shops.find((s) => s.id === "shop_medcare")!);
    assert.equal(medReminders.isMedical, true);
    assert.equal(medReminders.medicalStockStale, true);
    assert.ok(medReminders.medicalStockDaysOld! >= 7);
    assert.ok(medReminders.messagesHi.some((m) => m.includes("7 दिन")));
  });

  it("Sambhal Pilot OTP: 6-digit hashed OTP, 5-min expiry, and 5 wrong attempts lock", async () => {
    resetStoreForTests(createSeedState());
    const sendReq = new NextRequest("http://localhost:3000/api/vendor/otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send", phone: "9897001122", role: "shopkeeper" }),
    });
    const sendRes = await otpPost(sendReq);
    assert.equal(sendRes.status, 200);
    const sentData = (await sendRes.json()) as { devPreviewOtp?: string };
    assert.match(sentData.devPreviewOtp || "", /^\d{6}$/);

    // 5 wrong attempts MUST lock the challenge with 423 Locked
    for (let i = 0; i < 4; i++) {
      const badReq = new NextRequest("http://localhost:3000/api/vendor/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", phone: "9897001122", role: "shopkeeper", otp: "000000" }),
      });
      assert.equal((await otpPost(badReq)).status, 401);
    }
    const fifthReq = new NextRequest("http://localhost:3000/api/vendor/otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", phone: "9897001122", role: "shopkeeper", otp: "000000" }),
    });
    assert.equal((await otpPost(fifthReq)).status, 423);
  });

  it("Sambhal Pilot ₹99 UPI Flow: verify FIRST then pay, reject duplicate UTR, admin approve => active +1mo, 7d grace hiding", async () => {
    const state = createSeedState();
    const pendingShop = state.shops.find((s) => s.id === "shop_lifeline")!;
    pendingShop.planStatus = "pending_verification";
    pendingShop.paidUntil = null;
    resetStoreForTests(state);

    const shopToken = createSessionToken({
      userId: pendingShop.id,
      email: pendingShop.phone,
      name: pendingShop.ownerName,
      role: "shopkeeper",
      shopId: pendingShop.id,
    });
    const adminToken = createSessionToken({
      userId: "adm_1",
      email: "admin@test.local",
      name: "Admin",
      role: "admin",
    });

    // Cannot pay BEFORE admin verification!
    const earlyPay = new NextRequest("http://localhost:3000/api/shop/payment", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: `dy_shop_session=${shopToken}` },
      body: JSON.stringify({ utr: "123456789012" }),
    });
    assert.equal((await paymentPost(earlyPay)).status, 403);

    // Admin approves verification -> live on the free first month (no payment up front)
    const verifyReq = new NextRequest("http://localhost:3000/api/admin/queues", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${adminToken}` },
      body: JSON.stringify({ action: "verify_shop", shopId: pendingShop.id, decision: "approve" }),
    });
    assert.equal((await adminQueuesPost(verifyReq)).status, 200);
    const verifiedShop = getStore().shops.find((s) => s.id === pendingShop.id)!;
    assert.equal(verifiedShop.planStatus, "active");
    assert.equal(verifiedShop.status, "active");
    assert.equal(verifiedShop.paidUntil, freeTrialEndDate());
    assert.equal(
      (verifiedShop.onboardingChecklist as unknown as { freeTrialUntil?: string }).freeTrialUntil,
      verifiedShop.paidUntil
    );
    assert.equal(evaluateShopVisibility(verifiedShop).publiclyVisible, true);

    // Paying during the free month keeps the shop live
    const payReq = new NextRequest("http://localhost:3000/api/shop/payment", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: `dy_shop_session=${shopToken}` },
      body: JSON.stringify({ utr: "123456789012" }),
    });
    const payRes = await paymentPost(payReq);
    assert.equal(payRes.status, 200);
    const payJson = (await payRes.json()) as { submission: { id: string }; planStatus: string };
    assert.equal(payJson.planStatus, "active");
    assert.equal(getStore().shops.find((s) => s.id === pendingShop.id)!.planStatus, "active");

    // A second approval never gives a second free month
    verifiedShop.paidUntil = "2020-01-01";
    assert.equal((await adminQueuesPost(new NextRequest("http://localhost:3000/api/admin/queues", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${adminToken}` },
      body: JSON.stringify({ action: "verify_shop", shopId: pendingShop.id, decision: "approve" }),
    }))).status, 200);
    assert.equal(getStore().shops.find((s) => s.id === pendingShop.id)!.planStatus, "verified_awaiting_payment");

    // Duplicate UTR MUST be rejected (409)
    pendingShop.planStatus = "verified_awaiting_payment";
    const dupReq = new NextRequest("http://localhost:3000/api/shop/payment", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: `dy_shop_session=${shopToken}` },
      body: JSON.stringify({ utr: "123456789012" }),
    });
    assert.equal((await paymentPost(dupReq)).status, 409);

    // Admin approves payment -> active + paidUntil +1 month
    const approvePayReq = new NextRequest("http://localhost:3000/api/admin/queues", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${adminToken}` },
      body: JSON.stringify({ action: "review_payment", paymentId: payJson.submission.id, decision: "approve" }),
    });
    assert.equal((await adminQueuesPost(approvePayReq)).status, 200);
    assert.equal(pendingShop.planStatus, "active");
    assert.ok(pendingShop.paidUntil);

    // Check 7-day grace window visibility
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const expiredVis = evaluateShopVisibility({ status: "active", planStatus: "active", paidUntil: tenDaysAgo });
    assert.equal(expiredVis.publiclyVisible, false);
    assert.match(expiredVis.unavailableReasonHi || "", /उपलब्ध नहीं/);

    const link = buildUpiPaymentLink({ shopId: pendingShop.id, amount: 99, upiId: "dukaanyaar@upi" });
    assert.match(link || "", /^upi:\/\/pay\?pa=dukaanyaar%40upi/);
    assert.match(link || "", /am=99/);
  });

  it("Sambhal Pilot Compliance & Geo: Sambhal 244302, GSTIN/FSSAI/UTR validators, UP FSDA rules & yesterday sales briefing", () => {
    assert.ok(KNOWN_AREAS.some((a) => a.pincode === "244302" && a.slug === "sambhal"));
    assert.equal(validateGstin("09ABCDE1234F1Z5"), true);
    assert.equal(validateGstin("INVALID"), false);
    assert.equal(validateFssai("23321001001234"), true);
    assert.equal(validateFssai("12345"), false);
    assert.equal(validateUtr("123456789012"), true);
    assert.equal(validateUtr("1234"), false);
    assert.equal(COMPLIANCE_RULES.upFsdaMedical.allowOnlineMedicineOrdering, false);
    assert.equal(COMPLIANCE_RULES.upFsdaMedical.weeklyStockMaxAgeDays, 7);

    // Morning briefing includes yesterday's sales total
    const state = createSeedState();
    const shop = state.shops.find((s) => s.id === "shop_medcare")!;
    const yesterday = new Date();
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    state.bills.push({
      id: "bill_yest_1",
      shopId: shop.id,
      customerName: null,
      customerPhone: null,
      lines: [],
      total: 450,
      payment: "cash",
      createdAt: yesterday.toISOString(),
    });
    const briefing = buildShopStockBriefing(state, shop);
    assert.equal(briefing.yesterdaySalesTotal, 450);
    assert.match(briefing.summaryHi, /कल की बिक्री: ₹450/);
  });

  it("All-UP Readiness: includes all 75 districts, 18 divisions, valid UP pincodes/coords, Hindi/alias lookup & API", async () => {
    assert.equal(UP_DISTRICTS.length, 75);
    assert.equal(UP_DIVISIONS.length, 18);

    const uniqueSlugs = new Set(UP_DISTRICTS.map((d) => d.slug));
    assert.equal(uniqueSlugs.size, 75);

    for (const d of UP_DISTRICTS) {
      assert.ok(d.nameHi.length > 0 && d.nameEn.length > 0);
      assert.equal(isValidUpPincode(d.pincode), true, `Invalid UP pincode for ${d.nameEn}: ${d.pincode}`);
      // UP bounding box check
      assert.ok(d.lat >= 23.5 && d.lat <= 30.5, `Out of UP lat for ${d.nameEn}: ${d.lat}`);
      assert.ok(d.lng >= 77.0 && d.lng <= 84.8, `Out of UP lng for ${d.nameEn}: ${d.lng}`);
    }

    assert.equal(resolveAreaOrPincode("वाराणसी").slug, "varanasi");
    assert.equal(resolveAreaOrPincode("बनारस").slug, "varanasi");
    assert.equal(resolveAreaOrPincode("नोएडा").slug, "gautam-buddha-nagar");
    assert.equal(resolveAreaOrPincode("प्रयागराज").slug, "prayagraj");
    assert.equal(resolveAreaOrPincode("संभल").slug, "sambhal");
    assert.equal(resolveAreaOrPincode("208001").slug, "kanpur-nagar");
    assert.equal(resolveAreaOrPincode("226001").slug, "lucknow");

    const apiReq = new NextRequest("http://localhost:3000/api/locations/up?q=lucknow");
    const apiRes = await upLocationsGet(apiReq);
    assert.equal(apiRes.status, 200);
    const apiData = (await apiRes.json()) as { totalDistricts: number; districts: Array<{ slug: string }> };
    assert.equal(apiData.totalDistricts, 75);
    assert.ok(apiData.districts.some((d) => d.slug === "lucknow"));
  });

  it("Security: Service request GET requires admin auth, handles malformed JSON & supports DPDP deletion", async () => {
    // Seed a service request
    const postReq = new NextRequest("http://localhost:3000/api/services/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        serviceId: "electrician",
        customerName: "सुरेश वर्मा",
        customerPhone: "9897005678",
        district: "Sambhal",
        locality: "चंदौसी रोड",
      }),
    });
    const postRes = await serviceRequestPost(postReq);
    assert.equal(postRes.status, 201);

    // Unauthenticated GET must fail with 401 (no PII leak)
    const unauthReq = new NextRequest("http://localhost:3000/api/services/request");
    const unauthRes = await serviceRequestGet(unauthReq);
    assert.equal(unauthRes.status, 401);

    // Admin GET returns persisted requests
    const adminToken = createSessionToken({
      userId: "admin_1",
      email: "admin@test.local",
      name: "Admin",
      role: "admin",
    });
    const authReq = new NextRequest("http://localhost:3000/api/services/request", {
      headers: { cookie: `dy_admin_session=${adminToken}` },
    });
    const authRes = await serviceRequestGet(authReq);
    assert.equal(authRes.status, 200);
    const listData = (await authRes.json()) as { count: number; requests: Array<{ customerPhone: string }> };
    assert.ok(listData.count >= 1);
    assert.ok(listData.requests.some((r) => r.customerPhone === "919897005678"));

    // Malformed JSON returns 400
    const badReq = new NextRequest("http://localhost:3000/api/services/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    const badRes = await serviceRequestPost(badReq);
    assert.equal(badRes.status, 400);

    // DPDP deletion removes matching buyer service requests (requires buyer or admin auth)
    const buyerDelCookie = `dy_buyer_session=${createSessionToken({
      userId: "buyer_srv",
      email: "919897005678",
      name: "Buyer",
      role: "buyer",
      buyerId: "buyer_srv",
    })}`;
    const delReq = new NextRequest("http://localhost:3000/api/privacy", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: buyerDelCookie },
      body: JSON.stringify({
        action: "delete",
        userType: "buyer",
        identifier: "9897005678",
      }),
    });
    const delRes = await privacyPost(delReq);
    assert.equal(delRes.status, 200);
    assert.equal(
      (getStore().serviceRequests || []).some((r) => r.customerPhone === "919897005678"),
      false
    );
  });

  it("Security: OTP fails closed in production, rejects unknown providers, cleans up failed challenge & persists rate limits", async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevProvider = process.env.OTP_PROVIDER;
    const envObj = process.env as Record<string, string | undefined>;

    try {
      // Production rejects mock OTP provider
      envObj.NODE_ENV = "production";
      envObj.OTP_PROVIDER = "mock";
      assert.throws(() => getOtpProvider(), /Mock OTP provider is disabled in production/);
      await assert.rejects(
        () => mockOtpProvider.sendOtp({ phone: "919897001122", otp: "123456", purpose: "shopkeeper_login" }),
        /Mock OTP provider is disabled in production/
      );

      // Unknown provider throws instead of falling back to mock
      envObj.OTP_PROVIDER = "unconfigured_sms";
      assert.throws(() => getOtpProvider(), /not implemented or configured/);

      // API route returns 503 and deletes challenge when provider fails (tested under test backend)
      envObj.NODE_ENV = "test";
      const failReq = new NextRequest("http://localhost:3000/api/vendor/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10" },
        body: JSON.stringify({ action: "send", phone: "9897009999", role: "shopkeeper" }),
      });
      const failRes = await otpPost(failReq);
      assert.equal(failRes.status, 503);
      assert.equal(
        (getStore().otpChallenges || []).some((c) => c.phone === "919897009999"),
        false
      );

      // Malformed JSON returns 400
      const badJsonReq = new NextRequest("http://localhost:3000/api/vendor/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not-json",
      });
      const badJsonRes = await otpPost(badJsonReq);
      assert.equal(badJsonRes.status, 400);
    } finally {
      if (prevEnv !== undefined) envObj.NODE_ENV = prevEnv;
      else delete envObj.NODE_ENV;
      if (prevProvider !== undefined) envObj.OTP_PROVIDER = prevProvider;
      else delete envObj.OTP_PROVIDER;
    }

    // Store-backed rate limit enforces per-phone cap
    const buckets: Record<string, number[]> = {};
    for (let i = 0; i < OTP_CONFIG.rateLimitPerPhone; i++) {
      assert.equal(checkOtpSendRateLimit("9897007777", "10.0.0.1", buckets).allowed, true);
    }
    assert.equal(checkOtpSendRateLimit("9897007777", "10.0.0.1", buckets).allowed, false);
  });

  it("UP PIN Resolution: never silently guesses ambiguous 3-digit prefix (244xxx) and supports Sambhal town PINs", async () => {
    // Exact known PINs resolve cleanly
    assert.equal(findUpDistrict("244302")?.slug, "sambhal");
    assert.equal(findUpDistrict("244412")?.slug, "sambhal");

    // Ambiguous 3-digit prefix (244xxx spans Moradabad, Sambhal, Amroha, Rampur)
    const amb = findUpDistrictCandidates("244999");
    assert.equal(amb.exact, undefined);
    assert.equal(amb.ambiguous, true);
    assert.ok(amb.candidates.length >= 4);
    assert.ok(amb.candidates.some((d) => d.slug === "sambhal"));
    assert.ok(amb.candidates.some((d) => d.slug === "moradabad"));
    assert.equal(findUpDistrict("244999"), undefined);

    // API returns ambiguous + candidates and rejects non-UP PINs
    const apiRes = await upLocationsGet(
      new NextRequest("http://localhost:3000/api/locations/up?pincode=244999")
    );
    assert.equal(apiRes.status, 200);
    const apiJson = (await apiRes.json()) as { exact: null; ambiguous: boolean; candidates: Array<{ slug: string }> };
    assert.equal(apiJson.exact, null);
    assert.equal(apiJson.ambiguous, true);
    assert.ok(apiJson.candidates.length >= 4);

    const badPinRes = await upLocationsGet(
      new NextRequest("http://localhost:3000/api/locations/up?pincode=110001")
    );
    assert.equal(badPinRes.status, 400);
  });

  it("Customer Login & Packing Lists: buyer OTP login, send list to shop, isolation, shop status workflow & DPDP delete", async () => {
    // 1. Unauthenticated POST/GET on /api/lists must fail with 401
    const unauthPost = await listsPost(
      new NextRequest("http://localhost:3000/api/lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shopId: "shop_lifeline", rawList: "2 मैगी, 1kg चीनी" }),
      })
    );
    assert.equal(unauthPost.status, 401);
    const unauthGet = await listsGet(new NextRequest("http://localhost:3000/api/lists"));
    assert.equal(unauthGet.status, 401);

    // 2. Customer sends & verifies OTP
    const sendRes = await buyerOtpPost(
      new NextRequest("http://localhost:3000/api/buyer/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.1.2.3" },
        body: JSON.stringify({ action: "send", phone: "9897012345" }),
      })
    );
    assert.equal(sendRes.status, 200);
    const sendJson = (await sendRes.json()) as { devPreviewOtp?: string };
    assert.ok(sendJson.devPreviewOtp && sendJson.devPreviewOtp.length === 6);

    const verifyRes = await buyerOtpPost(
      new NextRequest("http://localhost:3000/api/buyer/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          phone: "9897012345",
          otp: sendJson.devPreviewOtp,
          name: "अमित शर्मा",
        }),
      })
    );
    assert.equal(verifyRes.status, 200);
    const cookieHeader = verifyRes.headers.get("set-cookie") || "";
    const match = cookieHeader.match(/dy_buyer_session=([^;]+)/);
    assert.ok(match, "dy_buyer_session cookie should be set");
    const buyerCookie = `dy_buyer_session=${match[1]}`;

    // Verify buyer session endpoint
    const sessRes = await buyerSessionGet(
      new NextRequest("http://localhost:3000/api/buyer/session", { headers: { cookie: buyerCookie } })
    );
    const sessJson = (await sessRes.json()) as { authenticated: boolean; buyer: { name: string } };
    assert.equal(sessJson.authenticated, true);
    assert.equal(sessJson.buyer.name, "अमित शर्मा");

    // 3. Buyer sends packing list to shop_lifeline
    const createRes = await listsPost(
      new NextRequest("http://localhost:3000/api/lists", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: buyerCookie },
        body: JSON.stringify({
          shopId: "shop_lifeline",
          rawList: "2 मैगी, 1kg चीनी, अमूल दूध",
          fulfillment: "pickup",
          eta: "20 मिनट में",
        }),
      })
    );
    assert.equal(createRes.status, 201);
    const createJson = (await createRes.json()) as { ok: boolean; order: { id: string; status: string } };
    assert.equal(createJson.ok, true);
    assert.equal(createJson.order.status, "sent");

    // 4. Isolation: another buyer cannot see अमित's list
    const stForOther = getStore();
    stForOther.buyers.push({
      id: "buyer_other",
      phone: "919897099999",
      name: "Other",
      consentAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });
    const otherBuyerCookie = `dy_buyer_session=${createSessionToken({
      userId: "buyer_other",
      email: "919897099999",
      name: "Other",
      role: "buyer",
      buyerId: "buyer_other",
    })}`;
    const otherGet = await listsGet(
      new NextRequest("http://localhost:3000/api/lists", { headers: { cookie: otherBuyerCookie } })
    );
    const otherJson = (await otherGet.json()) as { lists: Array<{ id: string }> };
    assert.equal(otherJson.lists.length, 0);

    // 5. Shopkeeper receives list & updates status to packing -> ready
    const shopUnauth = await shopListsGet(new NextRequest("http://localhost:3000/api/shop/lists"));
    assert.equal(shopUnauth.status, 401);

    const shopCookie = `dy_shop_session=${createSessionToken({
      userId: "shop_lifeline",
      email: "919800000001",
      name: "Gupta Ji",
      role: "shopkeeper",
      shopId: "shop_lifeline",
    })}`;
    const shopGet = await shopListsGet(
      new NextRequest("http://localhost:3000/api/shop/lists", { headers: { cookie: shopCookie } })
    );
    assert.equal(shopGet.status, 200);
    const shopListJson = (await shopGet.json()) as { lists: Array<{ id: string; rawList: string }> };
    assert.ok(shopListJson.lists.some((l) => l.id === createJson.order.id));

    const patchRes = await shopListsPatch(
      new NextRequest("http://localhost:3000/api/shop/lists", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: shopCookie },
        body: JSON.stringify({
          listId: createJson.order.id,
          status: "ready",
          shopNote: "सामान पैक है, आ जाइए!",
        }),
      })
    );
    assert.equal(patchRes.status, 200);

    // Buyer sees updated status & shop reply
    const buyerAfter = await listsGet(
      new NextRequest("http://localhost:3000/api/lists", { headers: { cookie: buyerCookie } })
    );
    const buyerAfterJson = (await buyerAfter.json()) as {
      lists: Array<{ id: string; status: string; shopNote: string }>;
    };
    assert.equal(buyerAfterJson.lists[0].status, "ready");
    assert.equal(buyerAfterJson.lists[0].shopNote, "सामान पैक है, आ जाइए!");

    // 6. DPDP deletion removes buyer's packing lists (requires buyer or admin auth)
    const buyerListCookie = `dy_buyer_session=${createSessionToken({
      userId: "buyer_list",
      email: "919897012345",
      name: "Buyer",
      role: "buyer",
      buyerId: "buyer_list",
    })}`;
    const delRes = await privacyPost(
      new NextRequest("http://localhost:3000/api/privacy", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: buyerListCookie },
        body: JSON.stringify({
          action: "delete",
          userType: "buyer",
          identifier: "9897012345",
        }),
      })
    );
    assert.equal(delRes.status, 200);
    assert.equal(
      (getStore().customerListOrders || []).some((l) => l.id === createJson.order.id),
      false
    );
  });

  it("WhatsApp OTP Provider: fails closed without credentials, sends Meta template when configured, cleans up on API error", async () => {
    const prevProvider = process.env.OTP_PROVIDER;
    const prevToken = process.env.WHATSAPP_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const prevTpl = process.env.WHATSAPP_OTP_TEMPLATE_NAME;
    const origFetch = globalThis.fetch;

    try {
      process.env.OTP_PROVIDER = "whatsapp";
      delete process.env.WHATSAPP_TOKEN;
      delete process.env.WHATSAPP_PHONE_NUMBER_ID;

      // Fails closed when credentials are missing
      assert.throws(() => getOtpProvider(), /WHATSAPP_TOKEN/);

      // Configured WhatsApp OTP sends Meta Cloud API template & hides devPreviewOtp
      process.env.WHATSAPP_TOKEN = "test-wa-token";
      process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";
      process.env.WHATSAPP_OTP_TEMPLATE_NAME = "dy_auth_otp";

      let capturedUrl = "";
      let capturedBody = "";
      globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
        capturedUrl = String(url);
        capturedBody = String(init?.body || "");
        return new Response(JSON.stringify({ messages: [{ id: "wamid.test" }] }), { status: 200 });
      }) as typeof fetch;

      const okRes = await buyerOtpPost(
        new NextRequest("http://localhost:3000/api/buyer/otp", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.9.9.1" },
          body: JSON.stringify({ action: "send", phone: "9897088888" }),
        })
      );
      assert.equal(okRes.status, 200);
      const okJson = (await okRes.json()) as { provider: string; devPreviewOtp?: string };
      assert.equal(okJson.provider, "whatsapp");
      assert.equal(okJson.devPreviewOtp, undefined);
      assert.match(capturedUrl, /graph\.facebook\.com\/v21\.0\/1234567890\/messages/);
      assert.match(capturedBody, /dy_auth_otp/);
      assert.match(capturedBody, /919897088888/);

      // Meta Graph API error -> 503 and deletes challenge
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ error: { message: "Template not found" } }), { status: 400 })) as typeof fetch;

      const failRes = await buyerOtpPost(
        new NextRequest("http://localhost:3000/api/buyer/otp", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.9.9.2" },
          body: JSON.stringify({ action: "send", phone: "9897077777" }),
        })
      );
      assert.equal(failRes.status, 503);
      assert.equal(
        (getStore().otpChallenges || []).some((c) => c.phone === "919897077777"),
        false
      );
    } finally {
      globalThis.fetch = origFetch;
      if (prevProvider !== undefined) process.env.OTP_PROVIDER = prevProvider;
      else delete process.env.OTP_PROVIDER;
      if (prevToken !== undefined) process.env.WHATSAPP_TOKEN = prevToken;
      else delete process.env.WHATSAPP_TOKEN;
      if (prevPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      if (prevTpl !== undefined) process.env.WHATSAPP_OTP_TEMPLATE_NAME = prevTpl;
      else delete process.env.WHATSAPP_OTP_TEMPLATE_NAME;
    }
  });

  it("Repository & Production Guards: refuses DATA_BACKEND=json in production, selects Supabase storage, and tests repo CRUD", async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevBackend = process.env.DATA_BACKEND;
    const prevStorage = process.env.STORAGE_PROVIDER;
    const envObj = process.env as Record<string, string | undefined>;

    try {
      // Dev defaults to json
      envObj.NODE_ENV = "test";
      envObj.DATA_BACKEND = "json";
      assert.equal(getDataBackend(), "json");
      assert.equal(getPrivateStorage().name, "local");

      // Production MUST refuse DATA_BACKEND=json
      envObj.NODE_ENV = "production";
      envObj.DATA_BACKEND = "json";
      assert.throws(() => getDataBackend(), /DATA_BACKEND=json is disabled in production/);

      // DATA_BACKEND=supabase is accepted in production and selects supabase storage
      envObj.DATA_BACKEND = "supabase";
      assert.equal(getDataBackend(), "supabase");
      assert.equal(getPrivateStorage().name, "supabase");
    } finally {
      if (prevEnv !== undefined) envObj.NODE_ENV = prevEnv;
      else delete envObj.NODE_ENV;
      if (prevBackend !== undefined) envObj.DATA_BACKEND = prevBackend;
      else delete envObj.DATA_BACKEND;
      if (prevStorage !== undefined) envObj.STORAGE_PROVIDER = prevStorage;
      else delete envObj.STORAGE_PROVIDER;
    }

    // Repository layer works cleanly in json mode
    const nearby = await findNearbyShops({ lat: 28.5844, lng: 78.5718, radiusKm: 500 });
    assert.ok(nearby.length >= 1);

    await upsertShopStockRepo({
      shopId: "shop_lifeline",
      catalogItemId: "cat_maggi_70",
      quantity: 42,
      price: 14,
      source: "admin",
    });
    const stock = await listShopStock("shop_lifeline");
    assert.ok(stock.some((s) => s.catalogItemId === "cat_maggi_70" && s.quantity === 42));

    // Unique UTR enforcement via repository
    const utr = "998877665544";
    const firstPay = await createPaymentSubmissionRepo({
      shopId: "shop_lifeline",
      amountInr: 99,
      upiUtr: utr,
      screenshotPath: null,
    });
    assert.equal(firstPay.ok, true);
    const dupPay = await createPaymentSubmissionRepo({
      shopId: "shop_lifeline",
      amountInr: 99,
      upiUtr: utr,
      screenshotPath: null,
    });
    assert.equal(dupPay.ok, false);
  });

  it("Direct Email + Password Auth: buyer & vendor register, login, wrong password 401, and forgot password reset", async () => {
    // 1. Buyer registration (name + phone + email + password) without OTP
    const bReg = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.1" },
        body: JSON.stringify({
          action: "register",
          name: "रोहित शर्मा",
          phone: "9897112233",
          email: "rohit@example.com",
          password: "secretPassword1",
        }),
      })
    );
    assert.equal(bReg.status, 201);
    assert.match(bReg.headers.get("set-cookie") || "", /dy_buyer_session=/);

    // 2. Wrong password returns 401
    const bBad = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.2" },
        body: JSON.stringify({ action: "login", email: "rohit@example.com", password: "wrong" }),
      })
    );
    assert.equal(bBad.status, 401);

    // 3. 2-step OTP password reset: wrong OTP rejected, valid OTP resets password
    const bResetReq = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.3" },
        body: JSON.stringify({
          action: "reset_request",
          email: "rohit@example.com",
        }),
      })
    );
    assert.equal(bResetReq.status, 200);
    const bResetReqJson = (await bResetReq.json()) as { ok?: boolean; devPreviewOtp?: string };
    assert.equal(bResetReqJson.ok, true);
    assert.match(bResetReqJson.devPreviewOtp || "", /^\d{6}$/);

    const bResetBad = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.3" },
        body: JSON.stringify({
          action: "reset_confirm",
          email: "rohit@example.com",
          otp: "000000",
          newPassword: "newSecret99",
        }),
      })
    );
    assert.equal(bResetBad.status, 400);

    const bResetOk = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.4" },
        body: JSON.stringify({
          action: "reset_confirm",
          email: "rohit@example.com",
          otp: bResetReqJson.devPreviewOtp,
          newPassword: "newSecret99",
        }),
      })
    );
    assert.equal(bResetOk.status, 200);

    // Login succeeds with new password
    const bLoginOk = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.5" },
        body: JSON.stringify({ action: "login", email: "rohit@example.com", password: "newSecret99" }),
      })
    );
    assert.equal(bLoginOk.status, 200);

    // 4. Shopkeeper register -> onboard -> login -> forgot password
    const vReg = await vendorAuthPost(
      new NextRequest("http://localhost:3000/api/vendor/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.6" },
        body: JSON.stringify({
          action: "register",
          role: "shopkeeper",
          name: "संजय गुप्ता",
          phone: "9897334455",
          email: "sanjay@shop.test",
          password: "shopPass123",
        }),
      })
    );
    assert.equal(vReg.status, 200);
    const pendingCookie = (vReg.headers.get("set-cookie") || "").match(/dy_vendor_pending=([^;]+)/)?.[1];
    assert.ok(pendingCookie);

    const onboardRes = await vendorOnboardPost(
      new NextRequest("http://localhost:3000/api/vendor/onboard", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `dy_vendor_pending=${pendingCookie}`,
        },
        body: JSON.stringify({
          role: "shopkeeper",
          phone: "9897334455",
          name: "गुप्ता किराना संभल",
          ownerName: "संजय गुप्ता",
          category: "Kirana",
          address: "मेन बाज़ार, संभल",
          area: "Sambhal",
          pincode: "244302",
        }),
      })
    );
    assert.equal(onboardRes.status, 200);

    const vLogin = await vendorAuthPost(
      new NextRequest("http://localhost:3000/api/vendor/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.7" },
        body: JSON.stringify({
          action: "login",
          role: "shopkeeper",
          email: "sanjay@shop.test",
          password: "shopPass123",
        }),
      })
    );
    assert.equal(vLogin.status, 200);
    const vSetCookie = vLogin.headers.get("set-cookie") || "";
    assert.match(vSetCookie, /dy_shop_session=/);
    assert.match(vSetCookie, /dy_buyer_session=;/);

    const shopCookie = vSetCookie.match(/dy_shop_session=([^;]+)/)?.[1];
    assert.ok(shopCookie);
    const shopSessRes = await shopSessionGet(
      new NextRequest("http://localhost:3000/api/shop/session", {
        headers: { cookie: `dy_shop_session=${shopCookie}` },
      })
    );
    assert.equal(shopSessRes.status, 200);
    const shopSessData = (await shopSessRes.json()) as { authenticated?: boolean; shop?: { name?: string } };
    assert.equal(shopSessData.authenticated, true);
    assert.equal(shopSessData.shop?.name, "गुप्ता किराना संभल");

    // Logging back in as buyer clears vendor cookies
    const bReLogin = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.8" },
        body: JSON.stringify({ action: "login", email: "rohit@example.com", password: "newSecret99" }),
      })
    );
    assert.equal(bReLogin.status, 200);
    assert.match(bReLogin.headers.get("set-cookie") || "", /dy_shop_session=;/);
  });

  it("Admin OTP Test Viewer: requires admin auth (401 unauth), hides OTP from public API, shows in /api/admin/otp-test", async () => {
    const unauth = await adminOtpTestGet(new NextRequest("http://localhost:3000/api/admin/otp-test"));
    assert.equal(unauth.status, 401);

    const adminCookie = `dy_admin_session=${createSessionToken({
      userId: "admin_1",
      email: "admin@test.local",
      name: "Admin",
      role: "admin",
    })}`;

    const prevProvider = process.env.OTP_PROVIDER;
    const prevEnable = process.env.ENABLE_ADMIN_TEST_OTP;
    try {
      process.env.OTP_PROVIDER = "admin_test";
      process.env.ENABLE_ADMIN_TEST_OTP = "true";

      // Public OTP send hides devPreviewOtp
      const pubSend = await otpPost(
        new NextRequest("http://localhost:3000/api/vendor/otp", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.7.7.1" },
          body: JSON.stringify({ action: "send", phone: "9897556677", role: "shopkeeper" }),
        })
      );
      assert.equal(pubSend.status, 200);
      const pubJson = (await pubSend.json()) as { provider: string; devPreviewOtp?: string };
      assert.equal(pubJson.provider, "admin_test");
      assert.equal(pubJson.devPreviewOtp, undefined);

      // Admin viewer sees the generated OTP
      const admGet = await adminOtpTestGet(
        new NextRequest("http://localhost:3000/api/admin/otp-test", { headers: { cookie: adminCookie } })
      );
      assert.equal(admGet.status, 200);
      const admJson = (await admGet.json()) as { entries: Array<{ phone: string; otp: string }> };
      assert.ok(admJson.entries.some((e) => e.phone === "919897556677" && e.otp.length === 6));

      // Admin can also generate a test OTP directly
      const admPost = await adminOtpTestPost(
        new NextRequest("http://localhost:3000/api/admin/otp-test", {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie: adminCookie },
          body: JSON.stringify({ phone: "9897665544", role: "buyer" }),
        })
      );
      assert.equal(admPost.status, 200);
      const admPostJson = (await admPost.json()) as { ok: boolean; otp: string };
      assert.equal(admPostJson.ok, true);
      assert.equal(admPostJson.otp.length, 6);
    } finally {
      if (prevProvider !== undefined) process.env.OTP_PROVIDER = prevProvider;
      else delete process.env.OTP_PROVIDER;
      if (prevEnable !== undefined) process.env.ENABLE_ADMIN_TEST_OTP = prevEnable;
      else delete process.env.ENABLE_ADMIN_TEST_OTP;
    }
  });

  it("Pharmacy Billing: stock deduction, insufficient warning + override, bill return, FEFO, expired block, GST split, purchase & profit", () => {
    const state = resetStoreForTests(createSeedState());
    const shop = state.shops[0];
    const itemA = state.catalogItems[0];
    const itemB = state.catalogItems[1];
    shop.state = "Uttar Pradesh";

    // Record purchase with 2 batches (earlier & later expiry) + 1 expired batch for another item
    recordPurchaseInvoice(state, {
      shopId: shop.id,
      supplierName: "Khandelwal Pharma",
      invoiceNo: "KP-101",
      invoiceDate: "2026-12-20",
      lines: [
        {
          catalogItemId: itemA.id,
          itemName: itemA.nameHi,
          batchNo: "B-LATE",
          expiryDate: "2028-06-30",
          quantity: 5,
          purchaseRate: 10,
          mrp: 14,
        },
        {
          catalogItemId: itemA.id,
          itemName: itemA.nameHi,
          batchNo: "B-EARLY",
          expiryDate: "2027-03-31",
          quantity: 4,
          purchaseRate: 10,
          mrp: 14,
        },
      ],
    });

    // Expired-only batch blocks sale
    state.stockBatches!.push({
      id: "bat_expired_only",
      shopId: shop.id,
      catalogItemId: itemB.id,
      batchNo: "B-EXP",
      expiryDate: "2020-01-01",
      quantity: 3,
      purchaseRate: 40,
      mrp: 56,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const expRes = createPharmacyBill(state, {
      shopId: shop.id,
      payment: "cash",
      todayIso: "2026-12-20",
      lines: [{ catalogItemId: itemB.id, itemName: itemB.nameHi, quantity: 1, unitPrice: 56 }],
    });
    assert.equal(expRes.ok, false);
    if (!expRes.ok) assert.equal(expRes.code, "EXPIRED_BATCH_BLOCKED");

    // FEFO picks B-EARLY first, deducts stock, logs movement
    const billRes = createPharmacyBill(state, {
      shopId: shop.id,
      payment: "cash",
      todayIso: "2026-12-20",
      lines: [{ catalogItemId: itemA.id, itemName: itemA.nameHi, quantity: 2, unitPrice: 14, gstRate: 12 }],
    });
    assert.equal(billRes.ok, true);
    if (billRes.ok) {
      assert.equal(billRes.bill.lines[0].batchNo, "B-EARLY");
      assert.ok((state.stockMovements || []).some((m) => m.reason === "bill" && m.change === -2));
    }

    // Never go below zero silently: warns without overrideReason, succeeds with overrideReason
    const stBefore = state.shopStock.find((s) => s.shopId === shop.id && s.catalogItemId === itemA.id)!;
    const tooMuch = stBefore.quantity! + 10;
    const warnRes = createPharmacyBill(state, {
      shopId: shop.id,
      payment: "cash",
      todayIso: "2026-12-20",
      lines: [{ catalogItemId: itemA.id, itemName: itemA.nameHi, quantity: tooMuch, unitPrice: 14 }],
    });
    assert.equal(warnRes.ok, false);
    if (!warnRes.ok) assert.equal(warnRes.code, "INSUFFICIENT_STOCK");

    const overrideRes = createPharmacyBill(state, {
      shopId: shop.id,
      payment: "cash",
      todayIso: "2026-12-20",
      overrideReason: "गिनती अपडेट बाकी",
      lines: [{ catalogItemId: itemA.id, itemName: itemA.nameHi, quantity: tooMuch, unitPrice: 14 }],
    });
    assert.equal(overrideRes.ok, true);

    // Return bill restores stock & logs return movement
    if (billRes.ok) {
      const qtyBeforeReturn = stBefore.quantity!;
      const ret = returnOrCancelBill(state, { shopId: shop.id, billId: billRes.bill.id, reason: "वापसी" });
      assert.equal(ret.ok, true);
      assert.equal(stBefore.quantity, qtyBeforeReturn + 2);
      assert.ok((state.stockMovements || []).some((m) => m.reason === "return" && m.refId === billRes.bill.id));
    }

    // GST split: intra-state CGST+SGST vs inter-state IGST
    const intra = computeGstSplit({ lineTotal: 112, gstRate: 12, shopState: "Uttar Pradesh", customerState: "Uttar Pradesh" });
    assert.equal(intra.cgst, 6);
    assert.equal(intra.sgst, 6);
    assert.equal(intra.igst, 0);
    const inter = computeGstSplit({ lineTotal: 112, gstRate: 12, shopState: "Uttar Pradesh", customerState: "Delhi" });
    assert.equal(inter.cgst, 0);
    assert.equal(inter.sgst, 0);
    assert.equal(inter.igst, 12);

    // Profit report & expiry alerts
    const profit = computeProfitReport(state, shop.id);
    assert.ok(profit.daily.length >= 1);
    const alerts = getExpiryAlerts(state, shop.id, "2026-12-20");
    assert.ok(alerts.expired.length >= 1);
  });

  it("Stock Import Mapper: auto-maps Marg/Tally CSV, re-import updates without duplicates & submits unmatched", () => {
    const state = resetStoreForTests(createSeedState());
    const item0 = state.catalogItems[0];
    const csv = [
      "Item Name,Batch No,Exp Date,Qty,MRP,Pur Rate",
      `${item0.nameEn},M01,2028-01-31,15,14,11`,
      "Unknown Syrup 100ml,U01,2027-09-30,10,95,70",
    ].join("\n");

    const parsed = parseImportTable(csv);
    const mapping = autoGuessImportMapping(parsed.headers);
    assert.equal(mapping.itemName, "Item Name");
    assert.equal(mapping.batchNo, "Batch No");
    assert.equal(mapping.quantity, "Qty");

    const preview = previewStockImport(state, parsed.rows, mapping);
    assert.equal(preview.matched.length, 1);
    assert.equal(preview.unmatched.length, 1);

    const res1 = commitStockImport(state, {
      shopId: "shop_lifeline",
      matched: preview.matched,
      unmatchedToSubmit: preview.unmatched,
    });
    assert.equal(res1.updatedCount, 1);
    assert.equal(res1.submittedCatalogCount, 1);

    // Re-import updates quantity without creating duplicate shop_stock rows
    const countBefore = state.shopStock.filter((s) => s.shopId === "shop_lifeline" && s.catalogItemId === preview.matched[0].matchedCatalogItemId).length;
    preview.matched[0].quantity = 30;
    commitStockImport(state, { shopId: "shop_lifeline", matched: preview.matched });
    const countAfter = state.shopStock.filter((s) => s.shopId === "shop_lifeline" && s.catalogItemId === preview.matched[0].matchedCatalogItemId).length;
    assert.equal(countBefore, 1);
    assert.equal(countAfter, 1);
    assert.equal(
      state.shopStock.find((s) => s.shopId === "shop_lifeline" && s.catalogItemId === preview.matched[0].matchedCatalogItemId)?.quantity,
      30
    );
  });

  it("Pharmacy Legal & DPDP: Schedule H1 register + export, verified-only Doctor reg no & prescription access control", async () => {
    process.env.FEATURE_PRESCRIPTIONS = "true";
    process.env.FEATURE_DOCTOR_DIRECTORY = "true";
    process.env.FEATURE_H1_REGISTER = "true";
    try {
    const state = resetStoreForTests(createSeedState());
    const cat = state.catalogItems[0];
    cat.scheduleType = "H1";

    // H1 requires patient + doctor + doctorRegNo
    const h1Fail = createPharmacyBill(state, {
      shopId: "shop_lifeline",
      payment: "cash",
      lines: [{ catalogItemId: cat.id, itemName: cat.nameHi, quantity: 1, unitPrice: 14 }],
    });
    assert.equal(h1Fail.ok, false);
    if (!h1Fail.ok) assert.equal(h1Fail.code, "H1_DETAILS_REQUIRED");

    const h1Ok = createPharmacyBill(state, {
      shopId: "shop_lifeline",
      payment: "cash",
      customerName: "रमेश मरीज",
      doctorName: "डॉ. ए के शर्मा",
      doctorRegNo: "UPMC-44219",
      lines: [{ catalogItemId: cat.id, itemName: cat.nameHi, quantity: 1, unitPrice: 14 }],
    });
    assert.equal(h1Ok.ok, true);
    if (h1Ok.ok) assert.equal(h1Ok.h1Entries.length, 1);

    const shopCookie = `dy_shop_session=${createSessionToken({
      userId: "shop_lifeline",
      email: "shop@test",
      name: "Gupta",
      role: "shopkeeper",
      shopId: "shop_lifeline",
    })}`;
    const h1CsvRes = await h1ExportGet(
      new NextRequest("http://localhost:3000/api/shop/pharmacy/h1-export", { headers: { cookie: shopCookie } })
    );
    assert.equal(h1CsvRes.status, 200);
    const h1CsvText = await h1CsvRes.text();
    assert.match(h1CsvText, /UPMC-44219/);

    // Doctor/Clinic: registration number hidden publicly until admin verifies
    const docCreate = await doctorsPost(
      new NextRequest("http://localhost:3000/api/doctors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doctorName: "Dr. Meera",
          qualification: "MBBS",
          registrationNo: "NMC-99881",
          councilName: "UPMC",
          clinicAddress: "Main Road",
          state: "Uttar Pradesh",
          establishmentRegNo: "UP-CLINIC-77",
        }),
      })
    );
    assert.equal(docCreate.status, 201);
    const pubBefore = (await (await doctorsGet(new NextRequest("http://localhost:3000/api/doctors"))).json()) as {
      doctors: Array<{ id: string; doctorName: string; registrationNo: string | null; verified: boolean }>;
    };
    const meeraBefore = pubBefore.doctors.find((d) => d.doctorName === "Dr. Meera");
    assert.ok(meeraBefore);
    assert.equal(meeraBefore.verified, false);
    assert.equal(meeraBefore.registrationNo, null);

    const admCookie = `dy_admin_session=${createSessionToken({
      userId: "adm1",
      email: "a@t.com",
      name: "Admin",
      role: "admin",
    })}`;
    await doctorsPatch(
      new NextRequest("http://localhost:3000/api/doctors", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: admCookie },
        body: JSON.stringify({ id: meeraBefore.id, decision: "verified" }),
      })
    );
    const pubAfter = (await (await doctorsGet(new NextRequest("http://localhost:3000/api/doctors"))).json()) as {
      doctors: Array<{ id: string; doctorName: string; registrationNo: string | null; verified: boolean }>;
    };
    const meeraAfter = pubAfter.doctors.find((d) => d.id === meeraBefore.id);
    assert.ok(meeraAfter);
    assert.equal(meeraAfter.verified, true);
    assert.equal(meeraAfter.registrationNo, "NMC-99881");

    // Prescription: requires consent, blocks other pharmacy (403), logs access & allows customer delete
    const stB1 = getStore();
    stB1.buyers.push({
      id: "b1",
      phone: "919897077777",
      name: "Buyer",
      email: "b@t.com",
      consentAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });
    const buyerCookie = `dy_buyer_session=${createSessionToken({
      userId: "b1",
      email: "b@t.com",
      name: "Buyer",
      role: "buyer",
      buyerId: "b1",
    })}`;
    const noConsent = await rxPost(
      new NextRequest("http://localhost:3000/api/prescriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: buyerCookie },
        body: JSON.stringify({ shopId: "shop_lifeline", patientName: "Amit", consent: false }),
      })
    );
    assert.equal(noConsent.status, 400);

    const rxOk = await rxPost(
      new NextRequest("http://localhost:3000/api/prescriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: buyerCookie },
        body: JSON.stringify({
          shopId: "shop_lifeline",
          patientName: "Amit",
          consent: true,
          fileName: "rx.jpg",
          contentBase64: Buffer.from("rx-bytes").toString("base64"),
        }),
      })
    );
    assert.equal(rxOk.status, 201);
    const rxJson = (await rxOk.json()) as { prescription: { id: string } };

    // Other pharmacy gets 403
    const stRx = getStore();
    stRx.shops.push({
      ...stRx.shops[0],
      id: "shop_other",
      slug: "shop-other",
      name: "Other Medical",
      phone: "919897088888",
      email: "o@t.com",
    });
    const otherShopCookie = `dy_shop_session=${createSessionToken({
      userId: "shop_other",
      email: "o@t.com",
      name: "Other",
      role: "shopkeeper",
      shopId: "shop_other",
    })}`;
    const rxForbidden = await rxGet(
      new NextRequest(`http://localhost:3000/api/prescriptions?id=${rxJson.prescription.id}`, {
        headers: { cookie: otherShopCookie },
      })
    );
    assert.equal(rxForbidden.status, 403);

    // Target pharmacy can view and access log records it
    const rxView = await rxGet(
      new NextRequest(`http://localhost:3000/api/prescriptions?id=${rxJson.prescription.id}`, {
        headers: { cookie: shopCookie },
      })
    );
    assert.equal(rxView.status, 200);
    const rxViewJson = (await rxView.json()) as { accessLogs: Array<{ viewerRole: string; action: string }> };
    assert.ok(rxViewJson.accessLogs.some((l) => l.viewerRole === "shopkeeper" && l.action === "view"));

    // Customer can delete prescription
    const rxDel = await rxDelete(
      new NextRequest(`http://localhost:3000/api/prescriptions?id=${rxJson.prescription.id}`, {
        method: "DELETE",
        headers: { cookie: buyerCookie },
      })
    );
    assert.equal(rxDel.status, 200);
    } finally {
      delete process.env.FEATURE_PRESCRIPTIONS;
      delete process.env.FEATURE_DOCTOR_DIRECTORY;
      delete process.env.FEATURE_H1_REGISTER;
    }
  });

  it("Medical Catalog Scoping: Medical shops see Medical/Health items and hide non-medical items", () => {
    const store = getStore();
    const withGrocery = [
      ...store.catalogItems,
      { ...store.catalogItems[0], id: "cat_noodles_test", category: "Instant Food", nameEn: "Test Noodles" },
    ];
    const medScoped = filterCatalogForShopCategory(withGrocery, "Medical");
    assert.ok(medScoped.some((c) => c.category === "Medical" && c.nameEn.includes("Dolo")));
    assert.ok(!medScoped.some((c) => c.category === "Instant Food"));

    const allScoped = filterCatalogForShopCategory(withGrocery, "Medical", { showAll: true });
    assert.ok(allScoped.some((c) => c.category === "Instant Food"));
    // The shipped demo catalog holds only medical and health items.
    assert.ok(store.catalogItems.every((c) => c.category === "Medical" || c.category === "Health & Hygiene"));
  });

  it("Mobile OTP Login: 10-min TTL, MSG91 fail-closed, OTP_PROVIDER=none in prod shows जल्द आ रहा है, and link_phone enforces uniqueness", async () => {
    assert.equal(OTP_CONFIG.ttlMs, 10 * 60 * 1000);
    await assert.rejects(() => msg91OtpProvider.sendOtp({ phone: "9897001122", otp: "123456", purpose: "test" }));

    const prevEnv = process.env.NODE_ENV;
    const prevProv = process.env.OTP_PROVIDER;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      process.env.OTP_PROVIDER = "none";
      const statusRes = await vendorOtpGet();
      const statusJson = (await statusRes.json()) as { available: boolean; labelHi: string };
      assert.equal(statusJson.available, false);
      assert.equal(statusJson.labelHi, "जल्द आ रहा है");
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
      if (prevProv === undefined) delete process.env.OTP_PROVIDER;
      else process.env.OTP_PROVIDER = prevProv;
    }

    // Link mobile number to existing email account after OTP check; one mobile = one vendor account
    const st = getStore();
    const shop1 = st.shops[0];
    const shop2 = st.shops[1];
    const tok1 = createSessionToken({
      userId: shop1.id,
      email: shop1.phone,
      name: shop1.ownerName,
      role: "shopkeeper",
      shopId: shop1.id,
    });

    const sendLink = await otpPost(
      new NextRequest("http://localhost:3000/api/vendor/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.12.1.1" },
        body: JSON.stringify({ action: "send", role: "shopkeeper", phone: "9897776655" }),
      })
    );
    const sendJson = (await sendLink.json()) as { devPreviewOtp?: string };
    assert.ok(sendJson.devPreviewOtp);

    const linkOk = await otpPost(
      new NextRequest("http://localhost:3000/api/vendor/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_shop_session=${tok1}` },
        body: JSON.stringify({
          action: "link_phone",
          role: "shopkeeper",
          phone: "9897776655",
          otp: sendJson.devPreviewOtp,
        }),
      })
    );
    assert.equal(linkOk.status, 200);
    assert.equal(getStore().shops.find((s) => s.id === shop1.id)?.phone, "919897776655");

    // Trying to link shop1's phone to shop2 returns 409
    const tok2 = createSessionToken({
      userId: shop2.id,
      email: shop2.phone,
      name: shop2.ownerName,
      role: "shopkeeper",
      shopId: shop2.id,
    });
    const sendDup = await otpPost(
      new NextRequest("http://localhost:3000/api/vendor/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.12.1.2" },
        body: JSON.stringify({ action: "send", role: "shopkeeper", phone: "9897776655" }),
      })
    );
    const dupJson = (await sendDup.json()) as { devPreviewOtp?: string };
    const linkDup = await otpPost(
      new NextRequest("http://localhost:3000/api/vendor/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_shop_session=${tok2}` },
        body: JSON.stringify({
          action: "link_phone",
          role: "shopkeeper",
          phone: "9897776655",
          otp: dupJson.devPreviewOtp,
        }),
      })
    );
    assert.equal(linkDup.status, 409);
  });

  it("Pilot Blocker 1: payment, shop documents, admin documents use repo layer (no getStore/saveStore) & pharmacist photo works", async () => {
    // Source-scan check: these routes must not import getStore or saveStore
    for (const rel of [
      "src/app/api/shop/payment/route.ts",
      "src/app/api/shop/documents/route.ts",
      "src/app/api/admin/documents/route.ts",
    ]) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      assert.ok(!/\bgetStore\b/.test(src), `${rel} must not use getStore`);
      assert.ok(!/\bsaveStore\b/.test(src), `${rel} must not use saveStore`);
    }

    const state = getStore();
    const medShop = state.shops.find((s) => s.category === "Medical") || state.shops[0];
    medShop.category = "Medical";
    medShop.status = "active";
    medShop.planStatus = "active";
    const shopTok = createSessionToken({
      userId: medShop.id,
      email: medShop.phone,
      name: medShop.ownerName,
      role: "shopkeeper",
      shopId: medShop.id,
    });
    const opsTok = createSessionToken({
      userId: "ops_1",
      email: "ops@dukaanyaar.in",
      name: "Ops User",
      role: "ops",
    });
    const adminTok = createSessionToken({
      userId: "adm_1",
      email: "admin@dukaanyaar.in",
      name: "Admin User",
      role: "admin",
    });

    // Reject invalid pharmacist photo mime type
    const badPhotoForm = new FormData();
    badPhotoForm.append("action", "upload_pharmacist_photo");
    badPhotoForm.append("pharmacistPhoto", new File([new Uint8Array([1, 2, 3])], "bad.txt", { type: "text/plain" }));
    const badPhotoRes = await shopDocsPost(
      new NextRequest("http://localhost:3000/api/shop/documents", {
        method: "POST",
        headers: { cookie: `dy_shop_session=${shopTok}` },
        body: badPhotoForm,
      })
    );
    assert.equal(badPhotoRes.status, 400);

    // Valid pharmacist photo upload
    const okPhotoForm = new FormData();
    okPhotoForm.append("action", "upload_pharmacist_photo");
    okPhotoForm.append("pharmacistPhoto", new File([new Uint8Array([0xff, 0xd8, 0xff])], "ph.jpg", { type: "image/jpeg" }));
    const okPhotoRes = await shopDocsPost(
      new NextRequest("http://localhost:3000/api/shop/documents", {
        method: "POST",
        headers: { cookie: `dy_shop_session=${shopTok}` },
        body: okPhotoForm,
      })
    );
    assert.equal(okPhotoRes.status, 200);
    const okPhotoJson = (await okPhotoRes.json()) as { pharmacistPhotoUrl?: string };
    assert.ok(okPhotoJson.pharmacistPhotoUrl);

    // Public shop API returns pharmacistPhotoUrl for live shop
    const pubRes = await publicShopGet(
      new NextRequest(`http://localhost:3000/api/s/${medShop.slug || medShop.id}`),
      { params: Promise.resolve({ slug: medShop.slug || medShop.id }) }
    );
    assert.equal(pubRes.status, 200);
    const pubJson = (await pubRes.json()) as { medicalInfo?: { pharmacistPhotoUrl?: string } };
    assert.ok(pubJson.medicalInfo?.pharmacistPhotoUrl);

    // Upload document & verify filePath is NOT returned to browser
    const docForm = new FormData();
    docForm.append("docType", "drug_licence");
    docForm.append("title", "Drug Licence Form 20");
    docForm.append("docNumber", "UP-SBL-2026-999");
    docForm.append("isPublic", "true");
    docForm.append("file", new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "dl.pdf", { type: "application/pdf" }));
    const upDocRes = await shopDocsPost(
      new NextRequest("http://localhost:3000/api/shop/documents", {
        method: "POST",
        headers: { cookie: `dy_shop_session=${shopTok}` },
        body: docForm,
      })
    );
    assert.equal(upDocRes.status, 200);
    const upDocJson = (await upDocRes.json()) as { document: { id: string; filePath?: string; fileUrl?: string } };
    assert.equal(upDocJson.document.filePath, undefined);
    assert.ok(upDocJson.document.fileUrl?.includes(upDocJson.document.id));

    // Only admin role can verify documents (ops gets 403)
    const opsVerify = await adminDocsPost(
      new NextRequest("http://localhost:3000/api/admin/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${opsTok}` },
        body: JSON.stringify({ docId: upDocJson.document.id, verified: true }),
      })
    );
    assert.equal(opsVerify.status, 403);

    const admVerify = await adminDocsPost(
      new NextRequest("http://localhost:3000/api/admin/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${adminTok}` },
        body: JSON.stringify({ docId: upDocJson.document.id, verified: true }),
      })
    );
    assert.equal(admVerify.status, 200);

    // Shopkeeper GET documents never exposes filePath
    const listDocsRes = await shopDocsGet(
      new NextRequest("http://localhost:3000/api/shop/documents", {
        headers: { cookie: `dy_shop_session=${shopTok}` },
      })
    );
    assert.equal(listDocsRes.status, 200);
    const listDocsJson = (await listDocsRes.json()) as { documents: Array<{ filePath?: string }> };
    assert.ok(listDocsJson.documents.every((d) => d.filePath === undefined));

    const admListRes = await adminDocsGet(
      new NextRequest("http://localhost:3000/api/admin/documents", {
        headers: { cookie: `dy_admin_session=${adminTok}` },
      })
    );
    assert.equal(admListRes.status, 200);
    const admListJson = (await admListRes.json()) as { documents: Array<{ filePath?: string }> };
    assert.ok(admListJson.documents.every((d) => d.filePath === undefined));
  });

  it("Pilot Blocker 2: 2-step OTP password reset, 5-attempt lock, prod fail-closed, session invalidation & admin reset", async () => {
    // Register buyer & get session cookie
    const bReg = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.9.9.1" },
        body: JSON.stringify({
          action: "register",
          name: "अमित वर्मा",
          phone: "9897556677",
          email: "amit@reset.test",
          password: "oldPassword1",
        }),
      })
    );
    assert.equal(bReg.status, 201);
    const oldBuyerCookie = (bReg.headers.get("set-cookie") || "").match(/dy_buyer_session=([^;]+)/)?.[1];
    assert.ok(oldBuyerCookie);

    // Neutral response for unknown email (no enumeration)
    const unknownReq = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.9.9.2" },
        body: JSON.stringify({ action: "reset_request", email: "nobody@unknown.test" }),
      })
    );
    assert.equal(unknownReq.status, 200);
    const unknownJson = (await unknownReq.json()) as { ok?: boolean; devPreviewOtp?: string };
    assert.equal(unknownJson.ok, true);
    assert.equal(unknownJson.devPreviewOtp, undefined);

    // Production fail-closed when OTP_PROVIDER is mock/empty
    const prevNodeEnv = process.env.NODE_ENV;
    const prevOtpProvider = process.env.OTP_PROVIDER;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.OTP_PROVIDER;
      const prodFailRes = await vendorAuthPost(
        new NextRequest("http://localhost:3000/api/vendor/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.9.9.3" },
          body: JSON.stringify({ action: "reset_request", role: "shopkeeper", email: "amit@reset.test" }),
        })
      );
      assert.equal(prodFailRes.status, 503);
      const prodFailJson = (await prodFailRes.json()) as { error?: string };
      assert.equal(prodFailJson.error, "पासवर्ड रीसेट अभी उपलब्ध नहीं है, मेडिकल टीम से संपर्क करें");
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      if (prevOtpProvider === undefined) delete process.env.OTP_PROVIDER;
      else process.env.OTP_PROVIDER = prevOtpProvider;
    }

    // 5 wrong OTP attempts lock the reset challenge for 15 minutes
    const reqOtp = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.9.9.4" },
        body: JSON.stringify({ action: "reset_request", email: "amit@reset.test" }),
      })
    );
    assert.equal(reqOtp.status, 200);
    const reqOtpJson = (await reqOtp.json()) as { devPreviewOtp?: string };
    assert.ok(reqOtpJson.devPreviewOtp);

    for (let i = 0; i < 4; i++) {
      const badTry = await buyerAuthPost(
        new NextRequest("http://localhost:3000/api/buyer/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.9.9.4" },
          body: JSON.stringify({
            action: "reset_confirm",
            email: "amit@reset.test",
            otp: "111111",
            newPassword: "newPassword99",
          }),
        })
      );
      assert.equal(badTry.status, 400);
    }
    const fifthTry = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.9.9.4" },
        body: JSON.stringify({
          action: "reset_confirm",
          email: "amit@reset.test",
          otp: "111111",
          newPassword: "newPassword99",
        }),
      })
    );
    // Neutral 400 response even on 5th wrong attempt (no account/lock leak)
    assert.equal(fifthTry.status, 400);
    const lockedChallenge = await getOtpChallenge("9897556677", "buyer");
    assert.ok(lockedChallenge?.lockedUntil);

    // Admin-only password reset sets temp password, forces change & invalidates old sessions
    const opsTok = createSessionToken({ userId: "ops_1", email: "ops@dy.in", name: "Ops", role: "ops" });
    const adminTok = createSessionToken({ userId: "adm_1", email: "admin@dy.in", name: "Admin", role: "admin" });

    const opsReset = await adminPwResetPost(
      new NextRequest("http://localhost:3000/api/admin/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${opsTok}` },
        body: JSON.stringify({ targetType: "buyer", email: "amit@reset.test" }),
      })
    );
    assert.equal(opsReset.status, 403);

    const admReset = await adminPwResetPost(
      new NextRequest("http://localhost:3000/api/admin/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${adminTok}` },
        body: JSON.stringify({ targetType: "buyer", email: "amit@reset.test" }),
      })
    );
    assert.equal(admReset.status, 200);
    const admResetJson = (await admReset.json()) as { tempPassword?: string; mustChangePassword?: boolean };
    assert.ok(admResetJson.tempPassword);
    assert.equal(admResetJson.mustChangePassword, true);

    // Old session cookie issued before passwordChangedAt is now rejected!
    const oldSessRes = await buyerSessionGet(
      new NextRequest("http://localhost:3000/api/buyer/session", {
        headers: { cookie: `dy_buyer_session=${oldBuyerCookie}` },
      })
    );
    assert.equal(oldSessRes.status, 200);
    const oldSessJson = (await oldSessRes.json()) as { authenticated?: boolean };
    assert.equal(oldSessJson.authenticated, false);
  });

  it("Pilot Blocker 3: Admin Test OTP is strictly disabled in production and enabled only in dev or preview opt-in", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevVercelEnv = process.env.VERCEL_ENV;
    const prevEnable = process.env.ENABLE_ADMIN_TEST_OTP;
    const prevSecret = process.env.ADMIN_SESSION_SECRET;
    try {
      process.env.ADMIN_SESSION_SECRET = "test-secret-minimum-16-chars";

      // Dev/test -> enabled
      (process.env as Record<string, string | undefined>).NODE_ENV = "test";
      delete process.env.VERCEL_ENV;
      delete process.env.ENABLE_ADMIN_TEST_OTP;
      assert.equal(isAdminTestOtpEnabled(), true);

      // Production without VERCEL_ENV -> disabled even if ENABLE_ADMIN_TEST_OTP=true
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.VERCEL_ENV;
      process.env.ENABLE_ADMIN_TEST_OTP = "true";
      assert.equal(isAdminTestOtpEnabled(), false);

      // Production with VERCEL_ENV=production -> disabled even if ENABLE_ADMIN_TEST_OTP=true
      process.env.VERCEL_ENV = "production";
      process.env.ENABLE_ADMIN_TEST_OTP = "true";
      assert.equal(isAdminTestOtpEnabled(), false);

      // recordAdminTestOtp stores nothing in prod
      recordAdminTestOtp({ phone: "9897001122", purpose: "shopkeeper", otp: "123456" });
      assert.equal(listAdminTestOtps().length, 0);

      // GET & POST /api/admin/otp-test return 403 in production
      const adminTok = createSessionToken({ userId: "adm_1", email: "admin@dy.in", name: "Admin", role: "admin" });
      const getProd = await adminOtpTestGet(
        new NextRequest("http://localhost:3000/api/admin/otp-test", {
          headers: { cookie: `dy_admin_session=${adminTok}` },
        })
      );
      assert.equal(getProd.status, 403);

      const postProd = await adminOtpTestPost(
        new NextRequest("http://localhost:3000/api/admin/otp-test", {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${adminTok}` },
          body: JSON.stringify({ phone: "9897001122", role: "shopkeeper" }),
        })
      );
      assert.equal(postProd.status, 403);

      // Preview with ENABLE_ADMIN_TEST_OTP=true -> enabled
      process.env.VERCEL_ENV = "preview";
      process.env.ENABLE_ADMIN_TEST_OTP = "true";
      assert.equal(isAdminTestOtpEnabled(), true);

      // Preview without ENABLE_ADMIN_TEST_OTP=true -> disabled
      delete process.env.ENABLE_ADMIN_TEST_OTP;
      assert.equal(isAdminTestOtpEnabled(), false);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = prevVercelEnv;
      if (prevEnable === undefined) delete process.env.ENABLE_ADMIN_TEST_OTP;
      else process.env.ENABLE_ADMIN_TEST_OTP = prevEnable;
      if (prevSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
      else process.env.ADMIN_SESSION_SECRET = prevSecret;
    }
  });

  it("Pilot Followup 1: old session cookie returns 401 on all authenticated read/write routes after password reset", async () => {
    // Register & onboard a shopkeeper
    const reg = await vendorAuthPost(
      new NextRequest("http://localhost:3000/api/vendor/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.1.1" },
        body: JSON.stringify({
          action: "register",
          role: "shopkeeper",
          name: "रमेश किराना",
          phone: "9897121212",
          email: "ramesh@followup.test",
          password: "strongPass12",
        }),
      })
    );
    assert.equal(reg.status, 200);
    const pendingCookie = (reg.headers.get("set-cookie") || "").match(/dy_vendor_pending=([^;]+)/)?.[1];
    assert.ok(pendingCookie);

    const onb = await vendorOnboardPost(
      new NextRequest("http://localhost:3000/api/vendor/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_vendor_pending=${pendingCookie}` },
        body: JSON.stringify({
          role: "shopkeeper",
          phone: "9897121212",
          name: "रमेश स्टोर",
          ownerName: "रमेश किराना",
          category: "Kirana",
          address: "सदर बाज़ार, संभल",
          area: "Sambhal",
          pincode: "244302",
        }),
      })
    );
    assert.equal(onb.status, 200);
    const oldShopCookie = (onb.headers.get("set-cookie") || "").match(/dy_shop_session=([^;]+)/)?.[1];
    assert.ok(oldShopCookie);

    // Before reset: old session works on /api/shop/manage
    const preRead = await shopManageGet(
      new NextRequest("http://localhost:3000/api/shop/manage", {
        headers: { cookie: `dy_shop_session=${oldShopCookie}` },
      })
    );
    assert.equal(preRead.status, 200);

    // Admin resets password
    const adminTok = createSessionToken({ userId: "adm_1", email: "admin@dy.in", name: "Admin", role: "admin" });
    const resetRes = await adminPwResetPost(
      new NextRequest("http://localhost:3000/api/admin/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${adminTok}` },
        body: JSON.stringify({ targetType: "shopkeeper", email: "ramesh@followup.test" }),
      })
    );
    assert.equal(resetRes.status, 200);

    // After reset: old session cookie returns 401 on both read and write routes!
    const postRead = await shopManageGet(
      new NextRequest("http://localhost:3000/api/shop/manage", {
        headers: { cookie: `dy_shop_session=${oldShopCookie}` },
      })
    );
    assert.equal(postRead.status, 401);

    const postWrite = await shopManagePost(
      new NextRequest("http://localhost:3000/api/shop/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_shop_session=${oldShopCookie}` },
        body: JSON.stringify({ openingHours: "09:00-21:00" }),
      })
    );
    assert.equal(postWrite.status, 401);

    const postDocs = await shopDocsGet(
      new NextRequest("http://localhost:3000/api/shop/documents", {
        headers: { cookie: `dy_shop_session=${oldShopCookie}` },
      })
    );
    assert.equal(postDocs.status, 401);
  });

  it("Pilot Followup 2: admin_audit_log records password reset, shop verify, UTR approve/reject, and document verify", async () => {
    const state = getStore();
    const shop = state.shops[0];
    const adminTok = createSessionToken({ userId: "adm_1", email: "admin@dy.in", name: "Admin", role: "admin" });

    // 1. Verify approve
    const vApprove = await adminQueuesPost(
      new NextRequest("http://localhost:3000/api/admin/queues", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${adminTok}` },
        body: JSON.stringify({ action: "verify_shop", shopId: shop.id, decision: "approve" }),
      })
    );
    assert.equal(vApprove.status, 200);

    // 2. UTR reject
    state.paymentSubmissions = [
      {
        id: "pay_audit_1",
        shopId: shop.id,
        amount: 99,
        utr: "999888777666",
        screenshotPath: null,
        screenshotMimeType: null,
        status: "pending",
        reviewedBy: null,
        reviewedAt: null,
        rejectionReason: null,
        createdAt: new Date().toISOString(),
      },
    ];
    const utrRej = await adminQueuesPost(
      new NextRequest("http://localhost:3000/api/admin/queues", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${adminTok}` },
        body: JSON.stringify({
          action: "review_payment",
          paymentId: "pay_audit_1",
          decision: "reject",
          reason: "Blur screenshot",
        }),
      })
    );
    assert.equal(utrRej.status, 200);

    // 3. Document verify
    state.shopDocuments = [
      {
        id: "doc_audit_1",
        shopId: shop.id,
        docType: "gst",
        title: "GST Certificate",
        docNumber: "09ABCDE1234F1Z5",
        issuingAuthority: "GST",
        issuedOn: null,
        validTill: null,
        filePath: null,
        mimeType: null,
        isPublic: true,
        verifiedAt: null,
        verifiedBy: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
    const docVer = await adminDocsPost(
      new NextRequest("http://localhost:3000/api/admin/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${adminTok}` },
        body: JSON.stringify({ docId: "doc_audit_1", verified: true }),
      })
    );
    assert.equal(docVer.status, 200);

    const auditRes = await adminAuditLogsGet(
      new NextRequest("http://localhost:3000/api/admin/audit-logs", {
        headers: { cookie: `dy_admin_session=${adminTok}` },
      })
    );
    assert.equal(auditRes.status, 200);
    const auditJson = (await auditRes.json()) as {
      auditLogs: Array<{ action: string; targetType: string; targetId: string }>;
    };
    const actions = auditJson.auditLogs.map((l) => l.action);
    assert.ok(actions.includes("verification_approve"));
    assert.ok(actions.includes("utr_reject"));
    assert.ok(actions.includes("document_verify"));
  });

  it("Pilot Followup 3: 8-char min password enforced & locked/unknown accounts return identical neutral reset responses", async () => {
    // 7-char password rejected on buyer register, vendor register, reset_confirm, and admin tempPassword
    const shortBuyer = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.2.1" },
        body: JSON.stringify({
          action: "register",
          name: "Test User",
          phone: "9897654321",
          email: "short@test.in",
          password: "1234567",
        }),
      })
    );
    assert.equal(shortBuyer.status, 400);

    const shortVendor = await vendorAuthPost(
      new NextRequest("http://localhost:3000/api/vendor/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.2.2" },
        body: JSON.stringify({
          action: "register",
          role: "shopkeeper",
          name: "Test Shop",
          phone: "9897654322",
          email: "shortv@test.in",
          password: "1234567",
        }),
      })
    );
    assert.equal(shortVendor.status, 400);

    const shortConfirm = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.2.3" },
        body: JSON.stringify({
          action: "reset_confirm",
          email: "short@test.in",
          otp: "123456",
          newPassword: "1234567",
        }),
      })
    );
    assert.equal(shortConfirm.status, 400);

    const adminTok = createSessionToken({ userId: "adm_1", email: "admin@dy.in", name: "Admin", role: "admin" });
    const shortAdmin = await adminPwResetPost(
      new NextRequest("http://localhost:3000/api/admin/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `dy_admin_session=${adminTok}` },
        body: JSON.stringify({ targetType: "buyer", email: "short@test.in", tempPassword: "1234567" }),
      })
    );
    assert.equal(shortAdmin.status, 400);

    // Register valid 8-char buyer, lock reset challenge, and compare neutral responses vs unknown email
    const okBuyer = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.2.4" },
        body: JSON.stringify({
          action: "register",
          name: "Neutral Check",
          phone: "9897654399",
          email: "neutral@test.in",
          password: "eightChr",
        }),
      })
    );
    assert.equal(okBuyer.status, 201);

    await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.2.4" },
        body: JSON.stringify({ action: "reset_request", email: "neutral@test.in" }),
      })
    );
    for (let i = 0; i < 5; i++) {
      await buyerAuthPost(
        new NextRequest("http://localhost:3000/api/buyer/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.2.4" },
          body: JSON.stringify({
            action: "reset_confirm",
            email: "neutral@test.in",
            otp: "000000",
            newPassword: "newEightChr",
          }),
        })
      );
    }

    const reqUnknown = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.2.5" },
        body: JSON.stringify({ action: "reset_request", email: "doesnotexist@test.in" }),
      })
    );
    const reqLocked = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.2.6" },
        body: JSON.stringify({ action: "reset_request", email: "neutral@test.in" }),
      })
    );
    assert.equal(reqUnknown.status, reqLocked.status);
    assert.deepEqual(await reqUnknown.json(), await reqLocked.json());

    const confUnknown = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.2.5" },
        body: JSON.stringify({
          action: "reset_confirm",
          email: "doesnotexist@test.in",
          otp: "000000",
          newPassword: "newEightChr",
        }),
      })
    );
    const confLocked = await buyerAuthPost(
      new NextRequest("http://localhost:3000/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.2.6" },
        body: JSON.stringify({
          action: "reset_confirm",
          email: "neutral@test.in",
          otp: "000000",
          newPassword: "newEightChr",
        }),
      })
    );
    assert.equal(confUnknown.status, confLocked.status);
    assert.deepEqual(await confUnknown.json(), await confLocked.json());
  });

  it("Category APIs: blockedWords rejected on save, privateFields hidden on /api/s/[slug], and feature flags default false", async () => {
    const { getFeatureFlags } = await import("../src/lib/features");
    const flags = getFeatureFlags();
    assert.equal(flags.FEATURE_HEALTH_APPOINTMENTS, false);
    assert.equal(flags.FEATURE_PRESCRIPTIONS, false);
    assert.equal(flags.FEATURE_H1_REGISTER, false);

    const { createShop } = await import("../src/lib/repo");
    const { createSessionToken } = await import("../src/lib/security");
    const { POST: managePost } = await import("../src/app/api/shop/manage/route");
    const { GET: publicShopGet } = await import("../src/app/api/s/[slug]/route");
    const { POST: publicInquiryPost } = await import("../src/app/api/inquiries/route");

    const ambulanceShop = await createShop({
      slug: `ambulance-test-${Date.now()}`,
      name: "टेस्ट एम्बुलेंस सेवा",
      ownerName: "सुरेश",
      phone: "919897111222",
      category: "Ambulance",
      categoryId: "ambulance",
      address: "NH-9",
      area: "Sambhal",
      pincode: "244302",
      location: { lat: 28.58, lng: 78.57 },
      openingHours: "00:00-23:59",
      homeDelivery: false,
      deliveryRadiusKm: 0,
      status: "active",
      planStatus: "active",
      onboardingChecklist: {
        created: true,
        consent: true,
        fastMovers: false,
        firstStockUpdate: false,
        qrPrinted: false,
      },
      morningCheckinTime: "08:00",
      consentAt: new Date().toISOString(),
      profile: {
        operatorType: "private",
        available24x7: true,
        driverPhone: "919897000999",
      },
    });

    const pubRes = await publicShopGet(new NextRequest(`http://localhost:3000/api/s/${ambulanceShop.slug}`), {
      params: Promise.resolve({ slug: ambulanceShop.slug! }),
    });
    assert.equal(pubRes.status, 200);
    const pubJson = (await pubRes.json()) as { shop: { profile: Record<string, unknown> } };
    assert.equal("driverPhone" in pubJson.shop.profile, false);

    // Health shop blockedWords rejection on save
    const clinicShop = await createShop({
      slug: `clinic-test-${Date.now()}`,
      name: "टेस्ट क्लिनिक",
      ownerName: "डॉ. वर्मा",
      phone: "919897111333",
      category: "Doctor / Clinic",
      categoryId: "health",
      address: "मेन रोड",
      area: "Sambhal",
      pincode: "244302",
      location: { lat: 28.58, lng: 78.57 },
      openingHours: "09:00-20:00",
      homeDelivery: false,
      deliveryRadiusKm: 0,
      status: "active",
      planStatus: "active",
      onboardingChecklist: {
        created: true,
        consent: true,
        fastMovers: false,
        firstStockUpdate: false,
        qrPrinted: false,
      },
      morningCheckinTime: "09:00",
      consentAt: new Date().toISOString(),
    });
    const token = createSessionToken({
      userId: clinicShop.id,
      email: clinicShop.phone,
      name: clinicShop.ownerName,
      role: "shopkeeper",
      shopId: clinicShop.id,
    });
    const badRes = await managePost(
      new NextRequest("http://localhost:3000/api/shop/manage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `dy_shop_session=${token}`,
        },
        body: JSON.stringify({
          action: "update_category_profile",
          profile: {
            facilityType: "clinic",
            doctors: [
              {
                name: "डॉ. वर्मा",
                qualification: "MBBS",
                speciality: "पक्का इलाज",
                regNo: "UP123",
                council: "UPMC",
                opdDays: "सोम-शनि",
                opdTime: "10-2",
                fee: 200,
              },
            ],
          },
        }),
      })
    );
    assert.equal(badRes.status, 400);

    // Public inquiry endpoint: appointment is 403 when flag is off, 201 when callback/flag on
    const gatedInqRes = await publicInquiryPost(
      new NextRequest("http://localhost:3000/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.20.30.40" },
        body: JSON.stringify({
          shopId: clinicShop.id,
          kind: "appointment",
          contactName: "रमेश",
          contactPhone: "9897001199",
          preferredTime: "सुबह 11 बजे",
        }),
      })
    );
    assert.equal(gatedInqRes.status, 403);

    const inqRes = await publicInquiryPost(
      new NextRequest("http://localhost:3000/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.20.30.40" },
        body: JSON.stringify({
          shopId: clinicShop.id,
          kind: "callback",
          contactName: "रमेश",
          contactPhone: "9897001199",
          preferredTime: "सुबह 11 बजे",
        }),
      })
    );
    assert.equal(inqRes.status, 201);
  });

  it("Booking Engine: IST midnight edge, availability rules, forbidden columns, gates, honeypot/consent/hash, waText & reviews", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const {
      getNowInIST,
      computeSlotAvailability,
      computeWindowAvailability,
      canBook,
    } = await import("../src/lib/bookings/availability");
    const { buildBookingWhatsappAction } = await import("../src/lib/bookings/helpers");
    const { hashBookingToken } = await import("../src/lib/repo/bookings");
    const { getCategoryConfig } = await import("../src/config/categories");

    // 1. IST midnight edge: 2026-12-20T18:45:00Z == 2026-12-21 00:15 IST
    const ist = getNowInIST(new Date("2026-12-20T18:45:00Z"));
    assert.equal(ist.dateStr, "2026-12-21");
    assert.equal(ist.minutesSinceMidnight, 15);

    // 2. Slot availability: leave, closed weekday, cutoff, full capacity
    const slotDays = computeSlotAvailability({
      schedule: {
        bookingEnabled: true,
        weekdays: [1, 2, 3, 4, 5],
        sessions: [{ start: "10:00", end: "11:00" }],
        slotMinutes: 30,
        maxPerSlot: 1,
        bookingWindowDays: 4,
        sameDayCutoffMinutes: 30,
        leaveDates: ["2026-12-22"],
      },
      existingBookings: [
        { bookingDate: "2026-12-21", slotStart: "10:00", status: "confirmed", resourceId: "doc_1" },
      ],
      resourceId: "doc_1",
      nowUtc: new Date("2026-12-21T03:00:00Z"), // 08:30 IST
    });
    assert.equal(slotDays[0].date, "2026-12-21");
    assert.equal(slotDays[0].slots[0].full, true);
    assert.equal(slotDays[0].slots[1].full, false);
    assert.equal(slotDays[1].status, "leave");

    // 3. Window availability
    const winDays = computeWindowAvailability({
      schedule: {
        windows: [{ label: "सुबह 9–12", start: "09:00", end: "12:00" }],
        maxJobsPerWindow: 2,
        workDays: [1, 2, 3, 4, 5, 6],
        holidays: ["2026-12-22"],
        bookingWindowDays: 3,
      },
      existingBookings: [],
      nowUtc: new Date("2026-12-21T02:00:00Z"), // 07:30 IST
    });
    assert.equal(winDays[0].windows[0].remaining, 2);
    assert.equal(winDays[1].status, "leave");

    // 4. Forbidden columns check on 20261221000200_shop_bookings.sql (ignoring SQL comments)
    const migSql = fs
      .readFileSync(path.join(process.cwd(), "supabase/migrations/20261221000200_shop_bookings.sql"), "utf8")
      .replace(/--.*$/gm, "")
      .toLowerCase();
    for (const forbidden of [
      "symptoms",
      "illness",
      "diagnosis",
      "reports",
      "prescription",
      "aadhaar",
      "house_address",
      " age ",
      " gender ",
      " photo ",
    ]) {
      assert.equal(migSql.includes(forbidden), false, `Forbidden column/term "${forbidden}" found in booking migration`);
    }

    // 5. canBook gates
    const healthCfg = getCategoryConfig("health");
    const gateOff = canBook({
      shop: { status: "active", planStatus: "active", categoryId: "health", profile: { bookingEnabled: true } },
      spec: healthCfg.bookingSpec,
      resource: { bookingEnabled: true },
      flags: { FEATURE_HEALTH_APPOINTMENTS: false, FEATURE_DOCTOR_DIRECTORY: true },
      verifiedDocTypes: ["establishment_reg"],
    });
    assert.equal(gateOff.allowed, false);

    const gateNoEst = canBook({
      shop: { status: "active", planStatus: "active", categoryId: "health", profile: { bookingEnabled: true } },
      spec: healthCfg.bookingSpec,
      resource: { bookingEnabled: true },
      flags: { FEATURE_HEALTH_APPOINTMENTS: true, FEATURE_DOCTOR_DIRECTORY: true },
      verifiedDocTypes: [],
    });
    assert.equal(gateNoEst.allowed, false);

    // 6. API flow: gates off -> 403, honeypot -> 400, consent -> 400, valid booking -> token hashed, review flow & clean waText
    const { createShop, createShopDocumentRepo, listShopBookingsRepo } = await import("../src/lib/repo");
    const { createSessionToken } = await import("../src/lib/security");
    const { POST: bookingPost } = await import("../src/app/api/bookings/route");
    const { GET: statusGet, POST: statusPost } = await import("../src/app/api/bookings/status/route");
    const { PATCH: shopBookingPatch } = await import("../src/app/api/shop/bookings/[id]/route");
    const { GET: publicShopGet } = await import("../src/app/api/s/[slug]/route");
    const { GET: shopsListGet } = await import("../src/app/api/shops/route");

    const hosp = await createShop({
      slug: `hosp-bk-${Date.now()}`,
      name: "सिटी हॉस्पिटल",
      ownerName: "डॉ. राज",
      phone: "919897222333",
      category: "Hospital / Nursing Home",
      categoryId: "health",
      address: "मेन रोड",
      area: "Sambhal",
      pincode: "244302",
      location: { lat: 28.58, lng: 78.57 },
      openingHours: "00:00-23:59",
      homeDelivery: false,
      deliveryRadiusKm: 0,
      status: "active",
      planStatus: "active",
      onboardingChecklist: { created: true, consent: true, fastMovers: false, firstStockUpdate: false, qrPrinted: false },
      morningCheckinTime: "08:00",
      consentAt: new Date().toISOString(),
      profile: {
        facilityType: "hospital",
        bookingEnabled: true,
        doctors: [
          {
            id: "doc_raj",
            name: "डॉ. राज",
            qualification: "MD",
            speciality: "General",
            regNo: "UPMC-1",
            council: "UPMC",
            opdDays: "Mon-Sat",
            opdTime: "09:00-23:00",
            fee: 300,
            bookingEnabled: true,
            weekdays: [0, 1, 2, 3, 4, 5, 6],
            sessions: [{ start: "00:00", end: "23:59" }],
            slotMinutes: 30,
            maxPerSlot: 2,
            bookingWindowDays: 7,
            sameDayCutoffMinutes: 0,
            leaveDates: [],
          },
        ],
      },
    });
    await createShopDocumentRepo({
      shopId: hosp.id,
      docType: "establishment_reg",
      title: "CMO Reg",
      docNumber: "CMO-1",
      issuingAuthority: "CMO",
      issuedOn: "2026-01-01",
      validTill: null,
      filePath: "",
      mimeType: "application/pdf",
      isPublic: true,
      verifiedAt: new Date().toISOString(),
      verifiedBy: "admin",
    });

    // Gate off: FEATURE_DOCTOR_DIRECTORY=false strips doctors on /api/s/[slug]
    delete process.env.FEATURE_HEALTH_APPOINTMENTS;
    delete process.env.FEATURE_DOCTOR_DIRECTORY;
    const gatedPub = await publicShopGet(new NextRequest(`http://localhost:3000/api/s/${hosp.slug}`), {
      params: Promise.resolve({ slug: hosp.slug! }),
    });
    const gatedPubJson = (await gatedPub.json()) as { shop: { profile: Record<string, unknown> } };
    assert.equal("doctors" in gatedPubJson.shop.profile, false);

    // /api/shops never leaks booking/review rows
    const shopsRes = await shopsListGet(new NextRequest("http://localhost:3000/api/shops?category=all"));
    const shopsJson = (await shopsRes.json()) as { shops: Array<Record<string, unknown>> };
    const foundHosp = shopsJson.shops.find((s) => s.id === hosp.id);
    assert.ok(foundHosp);
    assert.equal("shopBookings" in foundHosp, false);
    assert.equal(foundHosp.reviewsCount, 0);
    assert.equal(foundHosp.rating, null);

    // Enable flags for booking API test
    process.env.FEATURE_HEALTH_APPOINTMENTS = "true";
    process.env.FEATURE_DOCTOR_DIRECTORY = "true";
    try {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      // Honeypot rejected
      const spamRes = await bookingPost(
        new NextRequest("http://localhost:3000/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.30.1.1" },
          body: JSON.stringify({
            shopId: hosp.id,
            resourceId: "doc_raj",
            bookingDate: tomorrow,
            slotStart: "10:00",
            contactName: "स्पैम बॉट",
            contactPhone: "9897001122",
            consent: true,
            website: "https://spam.example",
          }),
        })
      );
      assert.equal(spamRes.status, 400);

      // Consent=false rejected
      const noConsentRes = await bookingPost(
        new NextRequest("http://localhost:3000/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.30.1.2" },
          body: JSON.stringify({
            shopId: hosp.id,
            resourceId: "doc_raj",
            bookingDate: tomorrow,
            slotStart: "10:00",
            contactName: "रमेश कुमार",
            contactPhone: "9897001122",
            consent: false,
          }),
        })
      );
      assert.equal(noConsentRes.status, 400);

      // Valid booking
      const okRes = await bookingPost(
        new NextRequest("http://localhost:3000/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.30.1.3" },
          body: JSON.stringify({
            shopId: hosp.id,
            resourceId: "doc_raj",
            bookingDate: tomorrow,
            slotStart: "10:00",
            contactName: "रमेश कुमार",
            contactPhone: "9897001122",
            bookedFor: "self",
            consent: true,
            consentVersion: "appt-v1-2026-12",
          }),
        })
      );
      assert.equal(okRes.status, 201);
      const okJson = (await okRes.json()) as { id: string; statusUrl: string };
      const rawToken = okJson.statusUrl.replace("/b/", "");

      // Token stored only as SHA-256 hash
      const storedList = await listShopBookingsRepo(hosp.id);
      const stored = storedList.find((b) => b.id === okJson.id);
      assert.ok(stored);
      assert.notEqual(stored.statusTokenHash, rawToken);
      assert.equal(stored.statusTokenHash, hashBookingToken(rawToken));

      // Status GET works
      const stRes = await statusGet(new NextRequest(`http://localhost:3000/api/bookings/status?token=${rawToken}`));
      assert.equal(stRes.status, 200);

      // Review blocked before completed
      const earlyRev = await statusPost(
        new NextRequest("http://localhost:3000/api/bookings/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "review", token: rawToken, rating: 5, comment: "अच्छा" }),
        })
      );
      assert.equal(earlyRev.status, 403);

      // Shopkeeper confirms & completes; waText contains no notes/health words
      const shopTok = createSessionToken({
        userId: hosp.id,
        email: hosp.phone,
        name: hosp.ownerName,
        role: "shopkeeper",
        shopId: hosp.id,
      });
      const confRes = await shopBookingPatch(
        new NextRequest(`http://localhost:3000/api/shop/bookings/${okJson.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", cookie: `dy_shop_session=${shopTok}` },
          body: JSON.stringify({ action: "confirm", note: "प्राइवेट नोट बुखार" }),
        }),
        { params: Promise.resolve({ id: okJson.id }) }
      );
      assert.equal(confRes.status, 200);
      const confJson = (await confRes.json()) as { waText: string };
      assert.ok(confJson.waText.includes("पक्का है"));
      assert.equal(confJson.waText.includes("प्राइवेट नोट"), false);
      assert.equal(confJson.waText.includes("बुखार"), false);

      const compRes = await shopBookingPatch(
        new NextRequest(`http://localhost:3000/api/shop/bookings/${okJson.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", cookie: `dy_shop_session=${shopTok}` },
          body: JSON.stringify({ action: "complete" }),
        }),
        { params: Promise.resolve({ id: okJson.id }) }
      );
      assert.equal(compRes.status, 200);

      // Phone/link in review rejected
      const badRev = await statusPost(
        new NextRequest("http://localhost:3000/api/bookings/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "review", token: rawToken, rating: 5, comment: "कॉल करें 9897001122" }),
        })
      );
      assert.equal(badRev.status, 400);

      // Valid review succeeds
      const goodRev = await statusPost(
        new NextRequest("http://localhost:3000/api/bookings/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "review", token: rawToken, rating: 5, comment: "बहुत अच्छी सेवा" }),
        })
      );
      assert.equal(goodRev.status, 201);

      const wa = buildBookingWhatsappAction({
        shop: { name: hosp.name, slug: hosp.slug, categoryId: "health" },
        booking: stored,
        action: "confirm",
        statusUrl: "https://dukaanyaar.in/s/hosp",
      });
      assert.ok(wa.waUrl.startsWith("https://wa.me/91"));
    } finally {
      delete process.env.FEATURE_HEALTH_APPOINTMENTS;
      delete process.env.FEATURE_DOCTOR_DIRECTORY;
    }
  });

  it("Hospital Appointments: slots engine IST midnight/leave/full, every gate false -> 404/403, forbidden columns, honeypot/consent/hash, rate limits & clean waText", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { getAvailableSlots, canBookAppointments } = await import("../src/lib/appointments/slots");
    const { hashAppointmentToken } = await import("../src/lib/repo/appointments");
    const { createShop, createShopDocumentRepo, listShopAppointmentsRepo } = await import("../src/lib/repo");
    const { createSessionToken } = await import("../src/lib/security");
    const { GET: slotsGet } = await import("../src/app/api/s/[slug]/appointment-slots/route");
    const { POST: apptPost } = await import("../src/app/api/appointments/route");
    const { GET: apptStatusGet } = await import("../src/app/api/appointments/status/route");
    const { POST: apptCancelPost } = await import("../src/app/api/appointments/cancel/route");
    const { PATCH: shopApptPatch } = await import("../src/app/api/shop/appointments/[id]/route");
    const { GET: publicShopGet } = await import("../src/app/api/s/[slug]/route");
    const { GET: shopsListGet } = await import("../src/app/api/shops/route");

    // 1. Forbidden columns test on 20261221000250_health_appointments.sql
    const migSql = fs
      .readFileSync(path.join(process.cwd(), "supabase/migrations/20261221000250_health_appointments.sql"), "utf8")
      .replace(/--.*$/gm, "")
      .toLowerCase();
    for (const col of ["symptoms", "illness", "diagnosis", "reports", "prescription", "aadhaar", " age ", " gender ", " photo "]) {
      assert.equal(migSql.includes(col), false, `Forbidden column "${col}" found in health_appointments migration`);
    }

    // 2. Slot engine: IST midnight edge + leave day + full slot
    const slots = getAvailableSlots({
      doctor: {
        id: "d1",
        bookingEnabled: true,
        opdWeekdays: [1, 2, 3, 4, 5],
        sessions: [{ start: "10:00", end: "11:00" }],
        slotMinutes: 30,
        maxPerSlot: 1,
        bookingWindowDays: 4,
        sameDayCutoffMinutes: 60,
        leaveDates: ["2026-12-22"],
      },
      fromDate: "2026-12-21",
      days: 3,
      now: new Date("2026-12-20T18:45:00Z"), // 2026-12-21 00:15 IST
      bookedCounts: { "2026-12-21|10:00": 1 },
    });
    assert.equal(slots[0].date, "2026-12-21");
    assert.equal(slots[0].slots[0].full, true); // 10:00 full
    assert.equal(slots[0].slots[1].full, false); // 10:30 available
    assert.equal(slots[1].status, "leave"); // 2026-12-22 leave

    // 3. Setup hospital
    const hosp = await createShop({
      slug: `hosp-appt-${Date.now()}`,
      name: "आरोग्य अस्पताल",
      ownerName: "डॉ. नेहा",
      phone: "919897444555",
      category: "Hospital / Nursing Home",
      categoryId: "health",
      address: "स्टेशन रोड",
      area: "Sambhal",
      pincode: "244302",
      location: { lat: 28.58, lng: 78.57 },
      openingHours: "00:00-23:59",
      homeDelivery: false,
      deliveryRadiusKm: 0,
      status: "active",
      planStatus: "active",
      onboardingChecklist: { created: true, consent: true, fastMovers: false, firstStockUpdate: false, qrPrinted: false },
      morningCheckinTime: "08:00",
      consentAt: new Date().toISOString(),
      profile: {
        facilityType: "hospital",
        appointmentsEnabled: true,
        doctors: [
          {
            id: "doc_neha",
            name: "डॉ. नेहा",
            qualification: "MD",
            speciality: "General",
            regNo: "UPMC-99",
            council: "UPMC",
            opdDays: "Mon-Sun",
            opdTime: "09:00-23:00",
            fee: 300,
            bookingEnabled: true,
            opdWeekdays: [0, 1, 2, 3, 4, 5, 6],
            sessions: [{ start: "00:00", end: "23:59" }],
            slotMinutes: 30,
            maxPerSlot: 2,
            bookingWindowDays: 7,
            sameDayCutoffMinutes: 0,
            leaveDates: [],
          },
        ],
      },
    });
    await createShopDocumentRepo({
      shopId: hosp.id,
      docType: "establishment_reg",
      title: "CMO Reg",
      docNumber: "CMO-99",
      issuingAuthority: "CMO",
      issuedOn: "2026-01-01",
      validTill: null,
      filePath: "",
      mimeType: "application/pdf",
      isPublic: true,
      verifiedAt: new Date().toISOString(),
      verifiedBy: "admin",
    });

    // Gate off -> /appointment-slots returns 404, /api/appointments returns 403
    delete process.env.FEATURE_HEALTH_APPOINTMENTS;
    delete process.env.FEATURE_DOCTOR_DIRECTORY;
    const gateRes = await slotsGet(
      new NextRequest(`http://localhost:3000/api/s/${hosp.slug}/appointment-slots?doctorId=doc_neha`),
      { params: Promise.resolve({ slug: hosp.slug! }) }
    );
    assert.equal(gateRes.status, 404);
    assert.equal(
      canBookAppointments({
        shop: { status: "active", planStatus: "active", categoryId: "health", profile: hosp.profile },
        doctor: { bookingEnabled: true },
        flags: { FEATURE_HEALTH_APPOINTMENTS: true, FEATURE_DOCTOR_DIRECTORY: false },
        verifiedDocTypes: ["establishment_reg"],
      }).allowed,
      false
    );

    // Enable both flags
    process.env.FEATURE_HEALTH_APPOINTMENTS = "true";
    process.env.FEATURE_DOCTOR_DIRECTORY = "true";
    try {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      // Honeypot & consent checks
      const spamRes = await apptPost(
        new NextRequest("http://localhost:3000/api/appointments", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.40.1.1" },
          body: JSON.stringify({
            shopId: hosp.id,
            doctorId: "doc_neha",
            date: tomorrow,
            slot: "10:00",
            contactName: "स्पैम",
            contactPhone: "9897123123",
            bookedFor: "self",
            consent: true,
            website: "bot",
          }),
        })
      );
      assert.equal(spamRes.status, 400);

      const noConsRes = await apptPost(
        new NextRequest("http://localhost:3000/api/appointments", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.40.1.2" },
          body: JSON.stringify({
            shopId: hosp.id,
            doctorId: "doc_neha",
            date: tomorrow,
            slot: "10:00",
            contactName: "सुनील",
            contactPhone: "9897123123",
            bookedFor: "self",
            consent: false,
          }),
        })
      );
      assert.equal(noConsRes.status, 400);

      // Valid appointment
      const okRes = await apptPost(
        new NextRequest("http://localhost:3000/api/appointments", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.40.1.3" },
          body: JSON.stringify({
            shopId: hosp.id,
            doctorId: "doc_neha",
            date: tomorrow,
            slot: "10:00",
            contactName: "सुनील वर्मा",
            contactPhone: "9897123123",
            bookedFor: "family",
            consent: true,
            consentVersion: "appt-v1-2026-12",
          }),
        })
      );
      assert.equal(okRes.status, 201);
      const okJson = (await okRes.json()) as { id: string; statusUrl: string };
      const rawToken = okJson.statusUrl.replace("/a/", "");

      // Token stored only as SHA-256 hash
      const storedList = await listShopAppointmentsRepo(hosp.id);
      const stored = storedList.find((a) => a.id === okJson.id);
      assert.ok(stored);
      assert.notEqual(stored.statusTokenHash, rawToken);
      assert.equal(stored.statusTokenHash, hashAppointmentToken(rawToken));

      // No appointment data leaked in /api/s/[slug] or /api/shops
      const pubRes = await publicShopGet(new NextRequest(`http://localhost:3000/api/s/${hosp.slug}`), {
        params: Promise.resolve({ slug: hosp.slug! }),
      });
      const pubText = JSON.stringify(await pubRes.json());
      assert.equal(pubText.includes("सुनील वर्मा"), false);
      const shopsRes = await shopsListGet(new NextRequest("http://localhost:3000/api/shops?category=all"));
      const shopsText = JSON.stringify(await shopsRes.json());
      assert.equal(shopsText.includes("shopAppointments"), false);

      // Confirm via shop dashboard -> clean waText
      const shopTok = createSessionToken({
        userId: hosp.id,
        email: hosp.phone,
        name: hosp.ownerName,
        role: "shopkeeper",
        shopId: hosp.id,
      });
      const confRes = await shopApptPatch(
        new NextRequest(`http://localhost:3000/api/shop/appointments/${okJson.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", cookie: `dy_shop_session=${shopTok}` },
          body: JSON.stringify({ action: "confirm", hospitalNote: "बुखार की रिपोर्ट लाएँ" }),
        }),
        { params: Promise.resolve({ id: okJson.id }) }
      );
      assert.equal(confRes.status, 200);
      const confJson = (await confRes.json()) as { waText: string; waUrl: string };
      assert.ok(confJson.waText.includes("पक्का है"));
      assert.equal(confJson.waText.includes("बुखार"), false);
      assert.ok(confJson.waUrl.startsWith("https://wa.me/91"));

      // Status GET + patient cancel
      const stRes = await apptStatusGet(new NextRequest(`http://localhost:3000/api/appointments/status?token=${rawToken}`));
      assert.equal(stRes.status, 200);
      const canRes = await apptCancelPost(
        new NextRequest("http://localhost:3000/api/appointments/cancel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: rawToken }),
        })
      );
      assert.equal(canRes.status, 200);
    } finally {
      delete process.env.FEATURE_HEALTH_APPOINTMENTS;
      delete process.env.FEATURE_DOCTOR_DIRECTORY;
    }
  });

  it("Part 1: Lab sample_collection bookings appear only in lab dashboard and migration versions are unique", async () => {
    const { getCategoryConfig } = await import("../src/config/categories");
    const { getVisibleModulesForCategory } = await import("../src/modules");
    const { createShopBookingWithCapacityLockRepo, listShopBookingsRepo } = await import("../src/lib/repo");
    const { getStore, saveStore } = await import("../src/lib/store");

    const healthCfg = getCategoryConfig("health");
    const labMods = getVisibleModulesForCategory(healthCfg.dashboard.modules, "health", { facilityType: "lab" });
    const bookingsMod = labMods.find((m) => m.id === "bookings");
    assert.ok(bookingsMod, "Lab must see bookings module");
    assert.equal(bookingsMod?.labelHi, "सैंपल कलेक्शन");
    assert.equal(labMods.some((m) => m.id === "appointments"), false, "Lab must not see doctor appointments");

    const clinicMods = getVisibleModulesForCategory(
      healthCfg.dashboard.modules,
      "health",
      { facilityType: "clinic" },
      { FEATURE_HEALTH_APPOINTMENTS: true }
    );
    assert.equal(clinicMods.some((m) => m.id === "bookings"), false, "Clinic must not see lab bookings");
    assert.equal(clinicMods.some((m) => m.id === "appointments"), true, "Clinic keeps appointments");

    const state = getStore();
    const labShop = state.shops[0];
    const otherShop = state.shops[1] || state.shops[0];
    saveStore(state);

    const created = await createShopBookingWithCapacityLockRepo({
      shopId: labShop.id,
      kind: "sample_collection",
      mode: "window",
      items: [{ id: "cbc", name: "CBC" }],
      bookingDate: "2026-12-22",
      windowLabel: "सुबह 7–10",
      contactName: "रमेश",
      contactPhone: "9897001122",
      locality: "सिविल लाइंस",
      consentVersion: "lab-v1",
      maxCapacity: 5,
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const labList = await listShopBookingsRepo(labShop.id);
    assert.ok(labList.some((b) => b.id === created.booking.id && b.kind === "sample_collection"));
    if (otherShop.id !== labShop.id) {
      const otherList = await listShopBookingsRepo(otherShop.id);
      assert.equal(otherList.some((b) => b.id === created.booking.id), false);
    }

    // 1b. Every migration file in supabase/migrations/ must have a unique version prefix
    const migDir = path.join(process.cwd(), "supabase", "migrations");
    const files = fs.readdirSync(migDir).filter((f) => f.endsWith(".sql"));
    const seen = new Map<string, string>();
    for (const f of files) {
      const prefix = f.split("_")[0];
      assert.equal(seen.has(prefix), false, `Duplicate migration version ${prefix}: ${seen.get(prefix)} and ${f}`);
      seen.set(prefix, f);
    }
  });

});

describe("All 12 Business Categories, Subcategories, 16 Services & Listing Cards", () => {
  it("ShopCard primitive gates stars on reviewsCount >= 3 and verified on shop.verified", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/components/ui/primitives.tsx"), "utf-8");
    assert.ok(src.includes("shop.reviewsCount >= 3"), "ShopCard must require >= 3 reviews before showing stars");
    assert.ok(src.includes("shop.verified"), "ShopCard must gate verified badge on shop.verified");
  });

});

describe("Part 5: OSM UP Import v2 (Registry Mapping, Dedupe, Unclaimed & ODbL)", () => {
  it("maps OSM tags via resolveCategoryId, dedupes within 100m, keeps unclaimed non-verified, and requires --district", async () => {
    const { normalizeOsmShopRow, dedupeOsmRows } = await import("../src/lib/osm");
    const { evaluateShopVisibility } = await import("../src/lib/compliance");

    const pharmacy = normalizeOsmShopRow(
      { type: "node", id: 101, lat: 26.8467, lon: 80.9462, tags: { name: "Janta Medical", amenity: "pharmacy" } },
      "Lucknow"
    )!;
    assert.equal(pharmacy.categoryId, "medical");
    assert.equal(pharmacy.status, "unclaimed");

    const hospital = normalizeOsmShopRow(
      { type: "node", id: 102, lat: 26.8468, lon: 80.9463, tags: { name: "City Hospital", amenity: "hospital" } },
      "Lucknow"
    )!;
    assert.equal(hospital.categoryId, "health");

    const ambulance = normalizeOsmShopRow(
      { type: "node", id: 104, lat: 26.9, lon: 80.99, tags: { name: "Jeevan Ambulance", emergency: "ambulance_station" } },
      "Lucknow"
    )!;
    assert.equal(ambulance.categoryId, "ambulance");

    const dup = normalizeOsmShopRow(
      { type: "node", id: 103, lat: 26.84671, lon: 80.94621, tags: { name: "Janta Medical", amenity: "pharmacy" } },
      "Lucknow"
    )!;
    const deduped = dedupeOsmRows([pharmacy, dup, hospital]);
    assert.equal(deduped.length, 2);

    const vis = evaluateShopVisibility({ status: "unclaimed" });
    assert.equal(vis.publiclyVisible, false);

    const scriptSrc = fs.readFileSync(path.join(process.cwd(), "scripts/import-osm-up.ts"), "utf8");
    assert.ok(scriptSrc.includes("if (!districtArg)"), "Script must require --district with no default");
    const shellSrc = fs.readFileSync(path.join(process.cwd(), "src/components/AppShell.tsx"), "utf8");
    assert.ok(shellSrc.includes("OpenStreetMap contributors"), "Footer must include ODbL attribution");
  });

});

describe("Part 6: Pilot Scope v2 (FEATURE_PRESCRIPTIONS, FEATURE_DOCTOR_DIRECTORY, FEATURE_H1_REGISTER)", () => {
  it("each pilot scope flag defaults false and returns 403 on its API routes when off", async () => {
    delete process.env.FEATURE_PRESCRIPTIONS;
    delete process.env.FEATURE_DOCTOR_DIRECTORY;
    delete process.env.FEATURE_H1_REGISTER;

    const { getFeatureFlags } = await import("../src/lib/features");
    const flags = getFeatureFlags();
    assert.equal(flags.FEATURE_PRESCRIPTIONS, false);
    assert.equal(flags.FEATURE_DOCTOR_DIRECTORY, false);
    assert.equal(flags.FEATURE_H1_REGISTER, false);

    const { NextRequest } = await import("next/server");
    const { GET: rxGet, POST: rxPost, DELETE: rxDel } = await import("../src/app/api/prescriptions/route");
    assert.equal((await rxGet(new NextRequest("http://localhost/api/prescriptions"))).status, 403);
    assert.equal((await rxPost(new NextRequest("http://localhost/api/prescriptions", { method: "POST" }))).status, 403);
    assert.equal((await rxDel(new NextRequest("http://localhost/api/prescriptions?id=1", { method: "DELETE" }))).status, 403);

    const { GET: docGet, POST: docPost } = await import("../src/app/api/doctors/route");
    assert.equal((await docGet(new NextRequest("http://localhost/api/doctors"))).status, 403);
    assert.equal((await docPost(new NextRequest("http://localhost/api/doctors", { method: "POST", body: "{}" }))).status, 403);

    const { GET: h1Get } = await import("../src/app/api/shop/pharmacy/h1-export/route");
    assert.equal((await h1Get(new NextRequest("http://localhost/api/shop/pharmacy/h1-export"))).status, 403);
  });

});

describe("Part 7: Category Paid Plans (FEATURE_PAID_PLANS) & Zero Customer Fee", () => {
  beforeEach(() => {
    resetStoreForTests();
  });

  it("enforces single price config, inactive plans hidden, admin-only activation, read-only expiry, flag off unlocked, and zero customer platform fee", async () => {
    const { CATEGORY_LIST } = await import("../src/config/categories");
    const { getPlansForCategory, canUseModule } = await import("../src/config/plans");
    const { submitShopPlanUtr, verifyShopPlanUtr } = await import("../src/lib/plans/service");
    const { getStore } = await import("../src/lib/store");

    // 1. Health has its own clinic plans; every other medical category uses the single standard plan
    // Health has 199 / 349 / 549
    const healthPlans = getPlansForCategory("health");
    assert.deepEqual(
      healthPlans.map((p) => p.monthlyInr),
      [199, 349, 549]
    );
    assert.deepEqual(
      healthPlans.map((p) => p.yearlyInr),
      [1990, 3490, 5490]
    );

    // Every other category gets single standard 99 plan
    for (const c of CATEGORY_LIST) {
      if (c.id !== "health") {
        const p = getPlansForCategory(c.id);
        assert.equal(p.length, 1);
        assert.equal(p[0].id, "standard");
        assert.equal(p[0].monthlyInr, 99);
        assert.equal(p[0].yearlyInr, 990);
      }
    }

    // 2. Flag off -> nothing locked
    const offGate = canUseModule({
      shop: { categoryId: "health", planStatus: "pending_verification" },
      moduleId: "appointments",
      flags: { FEATURE_PAID_PLANS: false },
    });
    assert.equal(offGate.allowed, true);
    assert.equal(offGate.locked, false);

    // 3. Flag on -> locked until admin verifies UTR
    const state = getStore();
    const shop = state.shops[0];
    shop.categoryId = "health";
    const subRes = submitShopPlanUtr(state, {
      shopId: shop.id,
      categoryId: "health",
      planId: "clinic_basic",
      period: "monthly",
      utr: "123456789012",
    });
    assert.equal(subRes.ok, true);
    if (!subRes.ok) return;
    assert.equal(subRes.record.status, "payment_submitted");

    const beforeVerify = canUseModule({
      shop: { categoryId: "health", planStatus: "pending_verification" },
      moduleId: "appointments",
      flags: { FEATURE_PAID_PLANS: true },
      activePlan: subRes.record,
    });
    assert.equal(beforeVerify.allowed, false);
    assert.equal(beforeVerify.locked, true);

    const verRes = verifyShopPlanUtr(state, {
      planRecordId: subRes.record.id,
      decision: "approve",
      adminId: "adm_1",
    });
    assert.equal(verRes.ok, true);
    const afterVerify = canUseModule({
      shop: { categoryId: "health", planStatus: "active" },
      moduleId: "appointments",
      flags: { FEATURE_PAID_PLANS: true },
      activePlan: subRes.record,
    });
    assert.equal(afterVerify.allowed, true);
    assert.equal(afterVerify.readOnly, false);

    // 4. Expiry makes module read-only without deleting data
    const expiredGate = canUseModule({
      shop: { categoryId: "health", planStatus: "expired" },
      moduleId: "appointments",
      flags: { FEATURE_PAID_PLANS: true },
      activePlan: { ...subRes.record, status: "expired" },
    });
    assert.equal(expiredGate.allowed, true);
    assert.equal(expiredGate.readOnly, true);

    // 5. Zero customer platform/convenience/booking fee in booking & QR menu code
    const bookingSheetSrc = fs.readFileSync(path.join(process.cwd(), "src/components/public/BookingSheet.tsx"), "utf8");
    const apptSheetSrc = fs.readFileSync(path.join(process.cwd(), "src/components/public/AppointmentSheet.tsx"), "utf8");
    for (const bad of ["platformFee", "convenienceFee", "bookingFee", "प्लेटफ़ॉर्म शुल्क", "सुविधा शुल्क"]) {
      assert.equal(bookingSheetSrc.includes(bad), false, `Customer booking sheet must never include ${bad}`);
      assert.equal(apptSheetSrc.includes(bad), false, `Customer appointment sheet must never include ${bad}`);
    }
  });

});

describe("Part 8: Shared Leads, Shop API Keys & Webhooks, and Per-Shop WhatsApp Cloud API", () => {
  beforeEach(() => {
    resetStoreForTests();
  });

  it("flags default false -> UI hidden and APIs return 403; key shown once + hash stored; revoked -> 401; scopes & shop isolation; webhook HMAC; no bulk send; opt-in required; token masked", async () => {
    delete process.env.FEATURE_LEADS;
    delete process.env.FEATURE_SHOP_API;
    delete process.env.FEATURE_WHATSAPP_API;

    const { getFeatureFlags } = await import("../src/lib/features");
    const flags = getFeatureFlags();
    assert.equal(flags.FEATURE_LEADS, false);
    assert.equal(flags.FEATURE_SHOP_API, false);
    assert.equal(flags.FEATURE_WHATSAPP_API, false);

    const { getVisibleModulesForCategory } = await import("../src/modules");
    const medicalMods = getVisibleModulesForCategory(["aaj", "stock"], "medical", {}, flags);
    assert.equal(medicalMods.some((m) => m.id === "shop_api" || m.id === "whatsapp_api"), false);

    const { NextRequest } = await import("next/server");
    const { GET: akGet } = await import("../src/app/api/shop/api-keys/route");
    const { GET: whGet } = await import("../src/app/api/shop/webhooks/route");
    const { GET: waGet } = await import("../src/app/api/shop/whatsapp/route");

    assert.equal((await akGet(new NextRequest("http://localhost/api/shop/api-keys"))).status, 403);
    assert.equal((await whGet(new NextRequest("http://localhost/api/shop/webhooks"))).status, 403);
    assert.equal((await waGet(new NextRequest("http://localhost/api/shop/whatsapp"))).status, 403);

    // Enable flags for functional tests
    process.env.FEATURE_SHOP_API = "true";
    process.env.FEATURE_LEADS = "true";
    process.env.FEATURE_WHATSAPP_API = "true";
    try {
      const { getStore, saveStore } = await import("../src/lib/store");
      const {
        createShopApiKey,
        revokeShopApiKey,
        authenticateShopApiKey,
        createShopWebhook,
      } = await import("../src/lib/shop-api/service");
      const { signWebhookPayload, verifyWebhookSignature } = await import("../src/lib/crypto/vault");
      const {
        saveShopWhatsappConfig,
        getMaskedShopWhatsappConfig,
        recordMessageOptin,
        sendShopWhatsappMessage,
      } = await import("../src/lib/whatsapp/cloud");

      const state = getStore();
      const shopA = state.shops[0];
      const shopBId = "shop_other_b";

      // 1. Key shown once; only hash stored
      const { record: keyRec, rawKey } = createShopApiKey(state, {
        shopId: shopA.id,
        name: "Test Key",
        scopes: ["leads:read"],
      });
      assert.ok(rawKey.startsWith("dyk_"));
      assert.notEqual(keyRec.keyHash, rawKey);
      assert.equal(keyRec.keyHash.includes(rawKey), false);

      // 2. Scope enforced & shop isolation
      const readOk = authenticateShopApiKey(state, rawKey, "leads:read");
      assert.equal(readOk.ok, true);
      if (readOk.ok) assert.equal(readOk.record.shopId, shopA.id);
      assert.notEqual(keyRec.shopId, shopBId);

      const writeDenied = authenticateShopApiKey(state, rawKey, "leads:write");
      assert.equal(writeDenied.ok, false);
      if (!writeDenied.ok) assert.equal(writeDenied.status, 403);

      // 3. Revoked key gets 401
      revokeShopApiKey(state, { shopId: shopA.id, keyId: keyRec.id });
      const revCheck = authenticateShopApiKey(state, rawKey, "leads:read");
      assert.equal(revCheck.ok, false);
      if (!revCheck.ok) assert.equal(revCheck.status, 401);

      // 4. Webhook HMAC signature verifies
      const whRes = createShopWebhook(state, {
        shopId: shopA.id,
        url: "https://example.com/hook",
        events: ["lead.created"],
      });
      assert.equal(whRes.ok, true);
      if (whRes.ok) {
        const sig = signWebhookPayload(whRes.secret, '{"hello":1}');
        assert.equal(verifyWebhookSignature(whRes.secret, '{"hello":1}', sig), true);
        assert.equal(verifyWebhookSignature(whRes.secret, '{"hello":2}', sig), false);
      }

      // 5. WhatsApp token never returned unmasked; refused without opt-in; works with opt-in
      const plainToken = "EAAG_SECRET_TOKEN_XYZ123";
      saveShopWhatsappConfig(state, {
        shopId: shopA.id,
        phoneNumberId: "123456",
        wabaId: "654321",
        accessToken: plainToken,
      });
      saveStore(state);
      const masked = getMaskedShopWhatsappConfig(state, shopA.id)!;
      assert.equal(JSON.stringify(masked).includes(plainToken), false);

      const noOptin = await sendShopWhatsappMessage(state, {
        shopId: shopA.id,
        toPhone: "9897009988",
        text: "Hello",
      });
      assert.equal(noOptin.ok, false);
      if (!noOptin.ok) assert.equal(noOptin.reason, "NO_OPTIN");

      recordMessageOptin(state, { shopId: shopA.id, phone: "9897009988", optedIn: true });
      const mockFetch = (async () => new Response("{}", { status: 200 })) as typeof fetch;
      const withOptin = await sendShopWhatsappMessage(state, {
        shopId: shopA.id,
        toPhone: "9897009988",
        text: "Booking confirmed",
        fetcher: mockFetch,
      });
      assert.equal(withOptin.ok, true);

      // 6. No bulk send in WhatsApp route
      const waRouteSrc = fs.readFileSync(path.join(process.cwd(), "src/app/api/shop/whatsapp/route.ts"), "utf8").toLowerCase();
      assert.equal(waRouteSrc.includes("bulk"), false);
    } finally {
      delete process.env.FEATURE_SHOP_API;
      delete process.env.FEATURE_LEADS;
      delete process.env.FEATURE_WHATSAPP_API;
    }
  });

});

describe("Home UI Refresh & No-Fixed-City Guards", () => {
  it("contains no hardcoded Sambhal, संभल, or 244302 in src/ outside src/data/", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const srcRoot = path.resolve(process.cwd(), "src");
    const dataRoot = path.join(srcRoot, "data");
    const matches: string[] = [];

    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (full === dataRoot) continue;
          walk(full);
        } else if (entry.isFile() && /\.(ts|tsx|js|jsx|css)$/.test(entry.name)) {
          const text = fs.readFileSync(full, "utf8");
          if (/Sambhal|संभल|244302/.test(text)) {
            matches.push(path.relative(process.cwd(), full));
          }
        }
      }
    }

    walk(srcRoot);
    assert.deepEqual(matches, []);
  });

  it("rounds coordinates to 2 decimals and resolves coarse area without sending exact coords", async () => {
    const { roundCoord2, resolveLocationByQuery, resolveNearestAreaFromCoords } = await import(
      "../src/lib/location"
    );
    assert.equal(roundCoord2(28.6139123), 28.61);
    assert.equal(roundCoord2(77.209021), 77.21);

    const byPin = resolveLocationByQuery("226001");
    assert.ok(byPin);
    assert.equal(byPin?.pincode, "226001");
    assert.equal(byPin?.district, "Lucknow");

    const byName = resolveLocationByQuery("Varanasi");
    assert.ok(byName);
    assert.equal(byName?.district, "Varanasi");

    const nearLucknow = resolveNearestAreaFromCoords(26.8467123, 80.9462456);
    assert.ok(nearLucknow);
    assert.equal(nearLucknow?.lat, 26.85);
    assert.equal(nearLucknow?.lng, 80.95);
    assert.equal(nearLucknow?.district, "Lucknow");
  });

  it("formats IST opening hours accurately including midnight rollover and ShopCard review threshold", async () => {
    const { formatIstHoursChip, isShopNew } = await import("../src/components/ui/ShopCard");
    const fs = await import("node:fs");
    const path = await import("node:path");

    // 18:00 UTC == 23:30 IST (same day) -> open for 08:00 - 23:45, closed for 09:00 - 21:00
    const utc2330Ist = new Date("2026-12-20T18:00:00Z");
    assert.equal(formatIstHoursChip("08:00 - 23:45", utc2330Ist).open, true);
    assert.equal(formatIstHoursChip("09:00 - 21:00", utc2330Ist).open, false);

    // 18:45 UTC == 00:15 IST next day -> overnight shop 22:00 - 02:00 is open
    const utc0015Ist = new Date("2026-12-20T18:45:00Z");
    assert.equal(formatIstHoursChip("22:00 - 02:00", utc0015Ist).open, true);

    const nowMs = Date.UTC(2026, 11, 20);
    assert.equal(isShopNew(new Date(nowMs - 5 * 86400000).toISOString(), nowMs), true);
    assert.equal(isShopNew(new Date(nowMs - 35 * 86400000).toISOString(), nowMs), false);

    // ShopCard hides stars below 3 reviews and emergency strip points to /category/healthcare
    const cardSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/ui/ShopCard.tsx"), "utf8");
    assert.ok(cardSrc.includes("reviewsCount >= 3"));
    assert.ok(cardSrc.includes('translate="no"'));

    const marketSrc = fs.readFileSync(path.resolve(process.cwd(), "src/data/marketplace.ts"), "utf8");
    assert.ok(marketSrc.includes('href: "/category/healthcare"'));
  });

});

describe("Medical-only scope", () => {
  it("registers only medical, health, ambulance and the 'other' fallback categories", async () => {
    const { CATEGORY_LIST, resolveCategoryId, REGISTRY_VENDOR_CATEGORY_OPTIONS } = await import("../src/config/categories");
    assert.deepEqual(CATEGORY_LIST.map((c) => c.id).sort(), ["ambulance", "health", "medical", "other"]);
    assert.equal(resolveCategoryId("Medical"), "medical");
    assert.equal(resolveCategoryId("Hospital / Nursing Home"), "health");
    assert.equal(resolveCategoryId("Doctor / Clinic"), "health");
    assert.equal(resolveCategoryId("Ambulance"), "ambulance");
    assert.equal(resolveCategoryId("Kirana"), "other");
    assert.ok(REGISTRY_VENDOR_CATEGORY_OPTIONS.every((o) => ["medical", "health", "ambulance", "other"].includes(o.categoryId)));
    assert.deepEqual(MAIN_BUSINESS_CATEGORIES.map((c) => c.id), ["medical", "healthcare", "ambulance"]);
  });

  it("ships no shopping, coupon, property, restaurant or education routes", () => {
    for (const rel of [
      "src/app/coupons",
      "src/app/property",
      "src/app/services",
      "src/app/api/coupons",
      "src/app/api/property",
      "src/app/api/shop/pos",
      "src/app/api/shop/edu-crm",
      "src/modules/restaurant",
      "src/modules/property",
      "src/modules/edu",
    ]) {
      assert.equal(fs.existsSync(path.join(process.cwd(), rel)), false, `${rel} must not exist in the medical app`);
    }
  });

  it("demo seed holds only medical stores, hospitals/clinics, ambulances and medical wholesalers", () => {
    const state = createSeedState();
    assert.ok(state.shops.length >= 1);
    for (const shop of state.shops) {
      assert.ok(["medical", "health", "ambulance"].includes(resolveCategoryIdSync(shop.category)));
    }
    assert.ok((state.doctorClinics || []).length >= 1);
    assert.ok(state.wholesalers.every((w) => w.categories.includes("Medical")));
    assert.equal(state.coupons.length, 0);
  });
});

function resolveCategoryIdSync(text: string): string {
  // Small local helper so the seed test does not depend on dynamic imports.
  if (/medical|pharmacy|chemist/i.test(text)) return "medical";
  if (/hospital|clinic|doctor/i.test(text)) return "health";
  if (/ambulance/i.test(text)) return "ambulance";
  return "other";
}
