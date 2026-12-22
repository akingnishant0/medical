import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type {
  Bill,
  CatalogItem,
  DatabaseState,
  KhataEntry,
  PaymentMethod,
  Shop,
  ShopDocument,
  ShopStock,
  StockSource,
  WholesaleRate,
} from "./types";
import { COMPLIANCE_CONFIG, isMedicalShopCategory } from "@/config/compliance";
import { parseCatalogCsv } from "./csv";
import { hashPassword } from "./security";

const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_PATH = path.join(DATA_DIR, "medical.json");

export const DEFAULT_PERSONA_PROMPT = `आप मेडिकल स्टोर, क्लिनिक और अस्पताल वालों के भरोसेमंद, विनम्र डिजिटल सहायक हैं।
नियम:
1. लहज़ा सम्मानजनक और अपनापन लिए हो (नाम से या "जी" लगाकर बुलाएँ)।
2. जवाब बहुत छोटे (1-2 लाइन) और साफ़ हिंदी/हिंग्लिश में हों।
3. दवा की खुराक, इलाज या बीमारी पर कोई सलाह न दें; ऐसे सवाल पर डॉक्टर या फ़ार्मासिस्ट से पूछने को कहें।
4. पैसे, बिल, उधार (खाता), थोक ऑर्डर, स्टॉक और एक्सपायरी पर बिल्कुल सीधा, सटीक जवाब दें — कोई मज़ाक नहीं।
5. कभी भी कीमत या थोक रेट का अंदाज़ा न लगाएँ। जानकारी न हो तो साफ़ कहें: "पता नहीं।"`;

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

function isoDaysAgo(days: number, hoursOffset = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(d.getUTCHours() - hoursOffset);
  return d.toISOString();
}

function dateDaysAgo(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function futureDate(daysAhead: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

function loadDefaultCatalogFromCsv(): CatalogItem[] {
  const csvPath = path.join(process.cwd(), "data", "catalog-sample.csv");
  const now = new Date().toISOString();
  if (!fs.existsSync(csvPath)) return [];
  const raw = fs.readFileSync(csvPath, "utf8");
  const { items } = parseCatalogCsv(raw);
  return items.map((row, idx) => ({
    id: `cat_${String(idx + 1).padStart(3, "0")}`,
    barcode: row.barcode,
    brand: row.brand,
    nameHi: row.nameHi,
    nameEn: row.nameEn,
    category: row.category,
    sizeValue: row.sizeValue,
    sizeUnit: row.sizeUnit,
    mrp: row.mrp,
    imageUrl: row.imageUrl,
    imageSource: row.imageSource,
    imageLicense: row.imageLicense,
    isLoose: row.isLoose,
    aliases: row.aliases,
    createdAt: now,
    updatedAt: now,
  }));
}

export function slugifyShopName(name: string, fallbackId = "shop"): string {
  // Prefer English parenthetical text when present (e.g. "गुप्ता किराना स्टोर (Gupta Kirana)" -> "gupta-kirana")
  const parenMatch = name.match(/\(([a-zA-Z0-9\s-]+)\)/);
  const candidate = (parenMatch?.[1] || name)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return candidate || fallbackId.toLowerCase().replace(/[^a-z0-9-]/g, "");
}

export function ensureShopSlug(state: DatabaseState, shop: Shop): string {
  if (shop.slug) return shop.slug;
  const base = slugifyShopName(shop.name, shop.id);
  let slug = base;
  let counter = 2;
  while (state.shops.some((s) => s.id !== shop.id && s.slug === slug)) {
    slug = `${base}-${counter++}`;
  }
  shop.slug = slug;
  return slug;
}

export function findShopBySlugOrDomain(
  state: DatabaseState,
  slugOrDomain: string,
  kind: "slug" | "domain" = "slug"
): Shop | undefined {
  const clean = slugOrDomain.trim().toLowerCase();
  if (kind === "domain") {
    return state.shops.find(
      (s) =>
        s.status !== "deleted" &&
        s.domainStatus === "verified" &&
        (s.customDomain || "").toLowerCase() === clean
    );
  }
  return state.shops.find(
    (s) => s.status !== "deleted" && (ensureShopSlug(state, s) === clean || s.id === clean)
  );
}

export function getShopDocuments(state: DatabaseState, shopId: string): ShopDocument[] {
  if (!state.shopDocuments) state.shopDocuments = [];
  return state.shopDocuments.filter((d) => d.shopId === shopId);
}

export function getPermanentQrUrl(shopId: string, baseUrl?: string): string {
  const base = (baseUrl || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${base}/q/${encodeURIComponent(shopId)}`;
}

export function getShopRedirectTarget(state: DatabaseState, shop: Shop, baseUrl?: string): string {
  if (shop.customDomain && shop.domainStatus === "verified") {
    return `https://${shop.customDomain}`;
  }
  const slug = ensureShopSlug(state, shop);
  const base = (baseUrl || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${base}/s/${encodeURIComponent(slug)}`;
}

export interface ComplianceReminders {
  expiringDocs: Array<{
    id: string;
    title: string;
    validTill: string;
    daysLeft: number;
  }>;
  expiredDocs: Array<{
    id: string;
    title: string;
    validTill: string;
  }>;
  isMedical: boolean;
  medicalStockStale: boolean;
  medicalStockDaysOld: number | null;
  messagesHi: string[];
}

export function buildComplianceReminders(state: DatabaseState, shop: Shop): ComplianceReminders {
  const now = Date.now();
  const docs = getShopDocuments(state, shop.id);
  const reminderWindowDays = COMPLIANCE_CONFIG.expiryReminderDays;

  const expiringDocs: ComplianceReminders["expiringDocs"] = [];
  const expiredDocs: ComplianceReminders["expiredDocs"] = [];
  const messagesHi: string[] = [];

  for (const d of docs) {
    if (!d.validTill) continue;
    const expiryMs = new Date(`${d.validTill}T23:59:59Z`).getTime();
    if (!Number.isFinite(expiryMs)) continue;
    const daysLeft = Math.ceil((expiryMs - now) / (1000 * 60 * 60 * 24));
    if (daysLeft < 0) {
      expiredDocs.push({ id: d.id, title: d.title, validTill: d.validTill });
      messagesHi.push(`चेतावनी: आपका "${d.title}" ${d.validTill} को समाप्त हो चुका है। कृपया नवीनीकरण अपडेट करें।`);
    } else if (daysLeft <= reminderWindowDays) {
      expiringDocs.push({ id: d.id, title: d.title, validTill: d.validTill, daysLeft });
      messagesHi.push(`रिमाइंडर: आपका "${d.title}" ${daysLeft} दिन में समाप्त हो रहा है (${d.validTill})।`);
    }
  }

  const isMedical = isMedicalShopCategory(shop.category);
  let medicalStockStale = false;
  let medicalStockDaysOld: number | null = null;
  if (isMedical) {
    const stocks = state.shopStock.filter((s) => s.shopId === shop.id);
    const latestMs =
      stocks.length > 0
        ? Math.max(...stocks.map((s) => new Date(s.updatedAt).getTime()))
        : new Date(shop.updatedAt).getTime();
    medicalStockDaysOld = Math.max(0, Math.floor((now - latestMs) / (1000 * 60 * 60 * 24)));
    if (medicalStockDaysOld >= COMPLIANCE_CONFIG.medicalRules.weeklyStockMaxAgeDays) {
      medicalStockStale = true;
      messagesHi.push(COMPLIANCE_CONFIG.medicalRules.reminderMessageHi(medicalStockDaysOld));
    }
  }

  return {
    expiringDocs,
    expiredDocs,
    isMedical,
    medicalStockStale,
    medicalStockDaysOld,
    messagesHi,
  };
}

export function createSeedState(): DatabaseState {
  const now = new Date().toISOString();
  const catalogItems = loadDefaultCatalogFromCsv();
  const findCat = (barcodeOrName: string) =>
    catalogItems.find(
      (c) =>
        c.barcode === barcodeOrName ||
        c.nameEn.toLowerCase().includes(barcodeOrName.toLowerCase())
    );

  const dettol = findCat("8901425000018");
  const dolo = findCat("8901425000100");
  const crocin = findCat("8901425000101");
  const panD = findCat("8901425000102");
  const ors = findCat("8901425000103");
  const volini = findCat("8901425000104");
  const digene = findCat("8901425000105");
  const betadine = findCat("8901425000106");
  const shelcal = findCat("8901425000107");
  const azithral = findCat("8901425000108");
  const vicks = findCat("8901425000109");

  const shops: Shop[] = [
    {
      id: "shop_medcare",
      slug: "sharma-medical-store",
      name: "शर्मा मेडिकल स्टोर (Sharma Medical Store)",
      ownerName: "डॉ. अनिल शर्मा",
      phone: "919811000005",
      category: "Medical",
      address: "12, मेन रोड, लाजपत नगर II",
      area: "Lajpat Nagar",
      pincode: "110024",
      location: { lat: 28.5665, lng: 77.2421 },
      openingHours: "08:00-23:00",
      homeDelivery: true,
      deliveryRadiusKm: 2,
      status: "active",
      onboardingChecklist: {
        created: true,
        consent: true,
        fastMovers: true,
        firstStockUpdate: true,
        qrPrinted: false,
      },
      morningCheckinTime: "09:00",
      pharmacistName: "अनिल शर्मा (B.Pharm)",
      pharmacistRegNo: "DL-PH-48219",
      consentAt: isoDaysAgo(20),
      createdAt: isoDaysAgo(20),
      updatedAt: isoDaysAgo(9), // >7 days old to demonstrate medical weekly reminder
    },
    {
      id: "shop_lifeline",
      slug: "lifeline-24x7-chemist",
      name: "लाइफ़लाइन 24x7 केमिस्ट (Lifeline 24x7 Chemist)",
      ownerName: "सुनील वर्मा",
      phone: "919811000006",
      category: "Medical",
      address: "मेन रोड, मालवीय नगर",
      area: "Malviya Nagar",
      pincode: "110017",
      location: { lat: 28.5355, lng: 77.2100 },
      openingHours: "00:00-23:59",
      homeDelivery: true,
      deliveryRadiusKm: 3,
      status: "active",
      onboardingChecklist: {
        created: true,
        consent: true,
        fastMovers: true,
        firstStockUpdate: true,
        qrPrinted: true,
      },
      morningCheckinTime: "09:00",
      pharmacistName: "सुनील वर्मा (D.Pharm)",
      pharmacistRegNo: "DL-PH-51027",
      consentAt: isoDaysAgo(12),
      createdAt: isoDaysAgo(12),
      updatedAt: isoDaysAgo(0, 2),
    },
  ];

  const stockRows: Array<[string, CatalogItem | undefined, number | null, number | null, string]> = [
    // Sharma Medical: one row older than 7 days for the medical weekly stock reminder demo
    ["shop_medcare", dettol, 12, 78, isoDaysAgo(9)],
    ["shop_medcare", dolo, 40, 33, isoDaysAgo(0, 2)],
    ["shop_medcare", crocin, 25, 25, isoDaysAgo(0, 2)],
    ["shop_medcare", ors, 30, 22, isoDaysAgo(0, 3)],
    ["shop_medcare", digene, 6, 155, isoDaysAgo(0, 4)],
    ["shop_medcare", vicks, 10, 165, isoDaysAgo(0, 5)],
    // Lifeline 24x7 Chemist
    ["shop_lifeline", dolo, 60, 33, isoDaysAgo(0, 1)],
    ["shop_lifeline", panD, 20, 199, isoDaysAgo(0, 1)],
    ["shop_lifeline", volini, 8, 225, isoDaysAgo(0, 2)],
    ["shop_lifeline", betadine, 9, 119, isoDaysAgo(0, 2)],
    ["shop_lifeline", shelcal, 15, 121, isoDaysAgo(0, 3)],
    ["shop_lifeline", azithral, 5, 119, isoDaysAgo(0, 3)],
  ];

  const shopStock: ShopStock[] = stockRows
    .filter(([, item]) => Boolean(item))
    .map(([shopId, item, quantity, price, updatedAt], idx) => ({
      id: `stk_${idx + 1}`,
      shopId,
      catalogItemId: item!.id,
      quantity,
      price,
      updatedAt,
      source: "voice" as StockSource,
    }));

  const fastMoverItems = [dolo, crocin, ors, digene, vicks, panD].filter(Boolean) as CatalogItem[];

  const fastMovers = ["shop_medcare", "shop_lifeline"].flatMap((shopId) =>
    fastMoverItems.map((item, idx) => ({
      id: `fm_${shopId}_${idx + 1}`,
      shopId,
      catalogItemId: item.id,
      rank: idx + 1,
    }))
  );

  const wholesalers = [
    {
      id: "ws_pharma",
      name: "गुप्ता फ़ार्मा डिस्ट्रीब्यूटर्स (Gupta Pharma Distributors)",
      phone: "919822000001",
      area: "भागीरथ प्लेस, दिल्ली",
      location: { lat: 28.6560, lng: 77.2290 },
      categories: ["Medical", "Health & Hygiene"],
      minOrder: 2500,
      delivers: true,
      consentAt: isoDaysAgo(20),
      createdAt: isoDaysAgo(20),
    },
    {
      id: "ws_jain",
      name: "जैन मेडिकल एजेंसी (Jain Medical Agency)",
      phone: "919822000002",
      area: "लाजपत नगर, दिल्ली",
      location: { lat: 28.5700, lng: 77.2400 },
      categories: ["Medical"],
      minOrder: 2000,
      delivers: true,
      consentAt: isoDaysAgo(18),
      createdAt: isoDaysAgo(18),
    },
  ];

  const wholesaleRates: WholesaleRate[] = [
    ...(dolo
      ? [
          {
            id: "wr_1",
            wholesalerId: "ws_pharma",
            catalogItemId: dolo.id,
            packSize: "बॉक्स (10 पत्ते)",
            rate: 270,
            validOn: dateDaysAgo(0),
            source: "voice" as const,
            approved: true,
            createdAt: isoDaysAgo(0, 3),
          },
          {
            id: "wr_stale_1",
            wholesalerId: "ws_pharma",
            catalogItemId: dolo.id,
            packSize: "बॉक्स (10 पत्ते)",
            rate: 250, // Old stale rate (>2 days) MUST be hidden!
            validOn: dateDaysAgo(4),
            source: "admin" as const,
            approved: true,
            createdAt: isoDaysAgo(4),
          },
        ]
      : []),
  ];

  const adSlots = [
    { id: "slot_home", placement: "home_banner" as const, label: "होम बैनर (Home Banner)", active: true },
    { id: "slot_search", placement: "search_results" as const, label: "खोज परिणाम (Search Results)", active: true },
    { id: "slot_tip", placement: "assistant_tip" as const, label: "सहायक टिप (Assistant Tip)", active: true },
  ];

  const editorialCards = [
    {
      id: "ed_1",
      kind: "new_shop" as const,
      titleHi: "नया मेडिकल स्टोर जुड़ा: लाइफ़लाइन 24x7 केमिस्ट",
      titleEn: "New store joined: Lifeline 24x7 Chemist",
      bodyHi: "मालवीय नगर में 24 घंटे खुला, 3 किमी तक होम डिलीवरी।",
      bodyEn: "Open 24 hours in Malviya Nagar, home delivery within 3 km.",
      area: "all",
      ctaHref: "/shops",
      active: true,
      createdAt: isoDaysAgo(0, 6),
    },
  ];

  // Admin users are strictly loaded from environment variables (no hardcoded credentials in source code).
  const adminUsers: DatabaseState["adminUsers"] = [];
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    adminUsers.push({
      id: "adm_1",
      email: process.env.ADMIN_EMAIL.trim().toLowerCase(),
      name: "मुख्य एडमिन (Admin)",
      role: "admin",
      passwordHash: hashPassword(process.env.ADMIN_PASSWORD),
      createdAt: isoDaysAgo(30),
    });
  }
  if (process.env.OPS_EMAIL && process.env.OPS_PASSWORD) {
    adminUsers.push({
      id: "adm_2",
      email: process.env.OPS_EMAIL.trim().toLowerCase(),
      name: "ऑप्स टीम (Ops)",
      role: "ops",
      passwordHash: hashPassword(process.env.OPS_PASSWORD),
      createdAt: isoDaysAgo(20),
    });
  }
  if (process.env.FIELD_AGENT_EMAIL && process.env.FIELD_AGENT_PASSWORD) {
    adminUsers.push({
      id: "adm_3",
      email: process.env.FIELD_AGENT_EMAIL.trim().toLowerCase(),
      name: "फ़ील्ड एजेंट",
      role: "field_agent",
      passwordHash: hashPassword(process.env.FIELD_AGENT_PASSWORD),
      createdAt: isoDaysAgo(15),
    });
  }

  const fieldStockChecks = [
    ...(dolo
      ? [
          {
            id: "fsc_1",
            shopId: "shop_medcare",
            catalogItemId: dolo.id,
            wasCorrect: true,
            checkedBy: "फ़ील्ड एजेंट राहुल",
            checkedAt: isoDaysAgo(0, 5),
          },
        ]
      : []),
  ];

  return {
    catalogItems,
    shops,
    shopStock,
    fastMovers,
    bills: [],
    khataEntries: [
      {
        id: "kh_1",
        shopId: "shop_medcare",
        customerName: "रमेश जी",
        amount: 240,
        direction: "debit",
        note: "बुखार की दवा और ORS",
        createdAt: isoDaysAgo(1),
      },
    ],
    wholesalers,
    wholesaleRates,
    wholesaleOrders: [],
    buyers: [{ id: "buyer_demo", phone: "919900000001", consentAt: isoDaysAgo(5), createdAt: isoDaysAgo(5) }],
    searchLogs: [],
    coupons: [],
    couponClaims: [],
    couponRedemptions: [],
    adSlots,
    adCampaigns: [],
    adminUsers,
    adminAuditLogs: [],
    assistantConfig: {
      key: "default",
      personaPrompt: DEFAULT_PERSONA_PROMPT,
      defaultCheckinTime: "08:30",
      updatedAt: now,
    },
    conversationStates: [],
    whatsappMessages: [
      {
        id: "wa_seed_1",
        phone: "919811000005",
        direction: "outbound",
        messageType: "text",
        body: "सुप्रभात अनिल जी! आज की सुबह की चेक-इन: डोलो 650, क्रोसिन, ORS और डाइजीन का स्टॉक बता दीजिए।",
        createdAt: isoDaysAgo(0, 3),
      },
    ],
    fieldStockChecks,
    editorialCards,
    deletionRequests: [],
    shopDocuments: [
      {
        id: "doc_lifeline_dl",
        shopId: "shop_lifeline",
        docType: "drug_license",
        title: "ड्रग लाइसेंस (Form 20/21)",
        docNumber: "DL-20B-20817",
        issuingAuthority: "राज्य औषधि नियंत्रण विभाग",
        issuedOn: dateDaysAgo(345),
        validTill: futureDate(20), // Within 30 days -> triggers expiry reminder!
        filePath: null,
        mimeType: null,
        isPublic: true,
        verifiedAt: isoDaysAgo(10),
        verifiedBy: "मुख्य एडमिन (Admin)",
        createdAt: isoDaysAgo(12),
        updatedAt: isoDaysAgo(10),
      },
      {
        id: "doc_med_dl",
        shopId: "shop_medcare",
        docType: "drug_license",
        title: "ड्रग लाइसेंस (Form 20/21)",
        docNumber: "DL-20B-11294",
        issuingAuthority: "राज्य औषधि नियंत्रण विभाग",
        issuedOn: dateDaysAgo(200),
        validTill: futureDate(165),
        filePath: null,
        mimeType: null,
        isPublic: true,
        verifiedAt: null, // Not yet admin verified => "दुकानदार द्वारा दिया गया"
        verifiedBy: null,
        createdAt: isoDaysAgo(20),
        updatedAt: isoDaysAgo(20),
      },
    ],
  };
}

let cachedState: DatabaseState | null = null;

export function getStore(): DatabaseState {
  if (cachedState) {
    cachedState.shops.forEach((s) => ensureShopSlug(cachedState!, s));
    if (!cachedState.shopDocuments) cachedState.shopDocuments = [];
    if (!cachedState.otpChallenges) cachedState.otpChallenges = [];
    if (!cachedState.paymentSubmissions) cachedState.paymentSubmissions = [];
    if (!cachedState.catalogSubmissions) cachedState.catalogSubmissions = [];
    if (!cachedState.serviceRequests) cachedState.serviceRequests = [];
    if (!cachedState.otpRateLimits) cachedState.otpRateLimits = {};
    if (!cachedState.customerListOrders) cachedState.customerListOrders = [];
    if (!cachedState.stockBatches) cachedState.stockBatches = [];
    if (!cachedState.stockMovements) cachedState.stockMovements = [];
    if (!cachedState.purchaseInvoices) cachedState.purchaseInvoices = [];
    if (!cachedState.doctorClinics) cachedState.doctorClinics = [];
    if (!cachedState.prescriptionUploads) cachedState.prescriptionUploads = [];
    if (!cachedState.prescriptionAccessLogs) cachedState.prescriptionAccessLogs = [];
    if (!cachedState.scheduleH1Register) cachedState.scheduleH1Register = [];
    return cachedState;
  }
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      cachedState = JSON.parse(raw) as DatabaseState;
      cachedState.shops.forEach((s) => ensureShopSlug(cachedState!, s));
      if (!cachedState.shopDocuments) cachedState.shopDocuments = [];
      if (!cachedState.otpChallenges) cachedState.otpChallenges = [];
      if (!cachedState.paymentSubmissions) cachedState.paymentSubmissions = [];
      if (!cachedState.catalogSubmissions) cachedState.catalogSubmissions = [];
      if (!cachedState.serviceRequests) cachedState.serviceRequests = [];
      if (!cachedState.otpRateLimits) cachedState.otpRateLimits = {};
      if (!cachedState.customerListOrders) cachedState.customerListOrders = [];
      if (!cachedState.stockBatches) cachedState.stockBatches = [];
      if (!cachedState.stockMovements) cachedState.stockMovements = [];
      if (!cachedState.purchaseInvoices) cachedState.purchaseInvoices = [];
      if (!cachedState.doctorClinics) cachedState.doctorClinics = [];
      if (!cachedState.prescriptionUploads) cachedState.prescriptionUploads = [];
      if (!cachedState.prescriptionAccessLogs) cachedState.prescriptionAccessLogs = [];
      if (!cachedState.scheduleH1Register) cachedState.scheduleH1Register = [];
      return cachedState;
    }
  } catch {
    // Fall back to fresh seed if file corrupted
  }
  const fresh = createSeedState();
  fresh.shops.forEach((s) => ensureShopSlug(fresh, s));
  saveStore(fresh);
  return fresh;
}

export function saveStore(state: DatabaseState): void {
  cachedState = state;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), "utf8");
}

export function resetStoreForTests(state?: DatabaseState): DatabaseState {
  const next = state || createSeedState();
  cachedState = next;
  return next;
}

/** Update or insert a shop stock row. */
export function upsertShopStock(
  state: DatabaseState,
  shopId: string,
  catalogItemId: string,
  quantity: number | null,
  source: StockSource,
  price?: number | null
): ShopStock {
  const now = new Date().toISOString();
  const existing = state.shopStock.find(
    (s) => s.shopId === shopId && s.catalogItemId === catalogItemId
  );
  if (existing) {
    existing.quantity = quantity;
    if (price !== undefined) existing.price = price;
    existing.source = source;
    existing.updatedAt = now;
    return existing;
  }
  const created: ShopStock = {
    id: makeId("stk"),
    shopId,
    catalogItemId,
    quantity,
    price: price ?? null,
    updatedAt: now,
    source,
  };
  state.shopStock.push(created);
  return created;
}

/**
 * Create a bill, atomically decrement matching shop_stock quantities (never below 0),
 * and optionally record a khata debit entry when payment === 'khata'.
 */
export function createBillAndDecrementStock(
  state: DatabaseState,
  params: {
    shopId: string;
    customerName?: string | null;
    customerPhone?: string | null;
    payment: PaymentMethod;
    lines: Array<{
      catalogItemId: string | null;
      itemName: string;
      quantity: number;
      unitPrice: number;
    }>;
  }
): { bill: Bill; khataEntry: KhataEntry | null; decremented: Array<{ catalogItemId: string; before: number | null; after: number | null }> } {
  const now = new Date().toISOString();
  const billLines = params.lines.map((l) => ({
    catalogItemId: l.catalogItemId,
    itemName: l.itemName,
    quantity: l.quantity,
    unitPrice: l.unitPrice,
    lineTotal: Math.round(l.quantity * l.unitPrice * 100) / 100,
  }));
  const total = Math.round(billLines.reduce((sum, l) => sum + l.lineTotal, 0) * 100) / 100;

  const bill: Bill = {
    id: makeId("bill"),
    shopId: params.shopId,
    customerName: params.customerName || null,
    customerPhone: params.customerPhone || null,
    lines: billLines,
    total,
    payment: params.payment,
    createdAt: now,
  };
  state.bills.push(bill);

  const decremented: Array<{ catalogItemId: string; before: number | null; after: number | null }> = [];
  for (const line of billLines) {
    if (!line.catalogItemId) continue;
    const stock = state.shopStock.find(
      (s) => s.shopId === params.shopId && s.catalogItemId === line.catalogItemId
    );
    if (stock) {
      const before = stock.quantity;
      if (stock.quantity !== null) {
        stock.quantity = Math.max(0, Math.round(stock.quantity - line.quantity));
      }
      stock.updatedAt = now;
      stock.source = "bill";
      decremented.push({ catalogItemId: line.catalogItemId, before, after: stock.quantity });
    }
  }

  let khataEntry: KhataEntry | null = null;
  if (params.payment === "khata") {
    khataEntry = {
      id: makeId("kh"),
      shopId: params.shopId,
      customerName: params.customerName?.trim() || "ग्राहक (अनाम)",
      amount: total,
      direction: "debit",
      note: `बिल #${bill.id}`,
      createdAt: now,
    };
    state.khataEntries.push(khataEntry);
  }

  return { bill, khataEntry, decremented };
}

/** Return only wholesale rates valid within the last 2 days (stale rates hidden). */
export function getFreshWholesaleRates(
  state: DatabaseState,
  catalogItemId?: string
): WholesaleRate[] {
  const cutoff = new Date();
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCDate(cutoff.getUTCDate() - 2);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  return state.wholesaleRates
    .filter((r) => r.approved && r.validOn >= cutoffStr)
    .filter((r) => (!catalogItemId ? true : r.catalogItemId === catalogItemId))
    .sort((a, b) => a.rate - b.rate);
}

/** Compute shop freshness score (0-100) from stock age within last 48h. */
export function computeShopFreshnessScore(state: DatabaseState, shopId: string): number {
  const items = state.shopStock.filter((s) => s.shopId === shopId);
  if (items.length === 0) return 0;
  const now = Date.now();
  const h48 = 48 * 60 * 60 * 1000;
  const h24 = 24 * 60 * 60 * 1000;
  const score = items.reduce((acc, s) => {
    const age = now - new Date(s.updatedAt).getTime();
    if (age <= h24) return acc + 100;
    if (age <= h48) return acc + 70;
    return acc + 25;
  }, 0);
  return Math.round(score / items.length);
}

export interface StockBriefing {
  openingTime: string;
  lowStockThreshold: number;
  outOfStock: Array<{ catalogItemId: string; nameHi: string; quantity: number }>;
  lowStock: Array<{ catalogItemId: string; nameHi: string; quantity: number }>;
  inStockCount: number;
  unknownCount: number;
  yesterdaySalesTotal: number;
  yesterdayBillsCount: number;
  summaryHi: string;
  summaryEn: string;
}

/**
 * Build a concise spoken + chat stock briefing for the shopkeeper:
 * what is running out, what is low, what is left, and yesterday's sales total.
 */
export function buildShopStockBriefing(state: DatabaseState, shop: Shop): StockBriefing {
  const threshold = shop.lowStockThreshold ?? 5;
  const openingTime = shop.morningCheckinTime || "10:00";
  const stocks = state.shopStock.filter((s) => s.shopId === shop.id);

  // Yesterday's sales calculation from shop bills
  const now = new Date();
  const startToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const startYesterday = new Date(startToday.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayBills = state.bills.filter((b) => {
    if (b.shopId !== shop.id) return false;
    const ts = new Date(b.createdAt).getTime();
    return ts >= startYesterday.getTime() && ts < startToday.getTime();
  });
  const yesterdaySalesTotal = Math.round(yesterdayBills.reduce((sum, b) => sum + b.total, 0) * 100) / 100;
  const yesterdayBillsCount = yesterdayBills.length;

  const outOfStock: StockBriefing["outOfStock"] = [];
  const lowStock: StockBriefing["lowStock"] = [];
  let inStockCount = 0;
  let unknownCount = 0;

  for (const st of stocks) {
    const item = state.catalogItems.find((c) => c.id === st.catalogItemId);
    const nameHi = item?.nameHi || st.catalogItemId;
    if (st.quantity === null) {
      unknownCount++;
      inStockCount++;
    } else if (st.quantity <= 0) {
      outOfStock.push({ catalogItemId: st.catalogItemId, nameHi, quantity: 0 });
    } else if (st.quantity <= threshold) {
      lowStock.push({ catalogItemId: st.catalogItemId, nameHi, quantity: st.quantity });
      inStockCount++;
    } else {
      inStockCount++;
    }
  }

  const firstName = shop.ownerName.split(" ")[0] || "भैया";
  const partsHi: string[] = [`नमस्ते ${firstName} भैया! आपकी दुकान का स्टॉक अपडेट (खुलने का समय ${openingTime}):`];
  const partsEn: string[] = [`Hello ${firstName}! Your stock briefing (opening ${openingTime}):`];

  if (outOfStock.length > 0) {
    partsHi.push(`खत्म सामान (${outOfStock.length}): ${outOfStock.slice(0, 5).map((x) => x.nameHi).join(", ")}।`);
    partsEn.push(`Out of stock (${outOfStock.length}): ${outOfStock.slice(0, 5).map((x) => x.nameHi).join(", ")}.`);
  }
  if (lowStock.length > 0) {
    const lowList = lowStock.slice(0, 6).map((x) => `${x.nameHi} (${x.quantity} बचा)`).join(", ");
    partsHi.push(`कम हो रहा है (${lowStock.length}): ${lowList}।`);
    partsEn.push(`Running low (${lowStock.length}): ${lowStock.slice(0, 6).map((x) => `${x.nameHi} (${x.quantity} left)`).join(", ")}.`);
  }
  if (outOfStock.length === 0 && lowStock.length === 0) {
    partsHi.push("सभी दर्ज सामान ठीक मात्रा में उपलब्ध हैं।");
    partsEn.push("All tracked items look well stocked.");
  }
  partsHi.push(`कल की बिक्री: ₹${yesterdaySalesTotal} (${yesterdayBillsCount} बिल)।`);
  partsEn.push(`Yesterday's sales: ₹${yesterdaySalesTotal} (${yesterdayBillsCount} bills).`);

  // Batch expiry alerts (30 / 60 / 90 days) for morning chat summary (in-app only)
  const todayMs = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`).getTime();
  const batches = (state.stockBatches || []).filter((b) => b.shopId === shop.id && b.quantity > 0);
  let exp30 = 0;
  let exp60 = 0;
  let exp90 = 0;
  for (const b of batches) {
    const days = Math.ceil((new Date(`${b.expiryDate}T00:00:00Z`).getTime() - todayMs) / 86_400_000);
    if (days >= 0 && days <= 30) exp30++;
    else if (days > 30 && days <= 60) exp60++;
    else if (days > 60 && days <= 90) exp90++;
  }
  if (exp30 > 0 || exp60 > 0 || exp90 > 0) {
    partsHi.push(`एक्सपायरी अलर्ट: 30 दिन में ${exp30}, 60 दिन में ${exp60}, 90 दिन में ${exp90} बैच।`);
    partsEn.push(`Expiry alerts: ${exp30} in 30d, ${exp60} in 60d, ${exp90} in 90d.`);
  }

  partsHi.push(`कुल ${inStockCount} सामान स्टॉक में उपलब्ध हैं${unknownCount > 0 ? ` (${unknownCount} की गिनती अभी दर्ज नहीं)` : ""}। मँगाना हो तो बोलकर बता दें।`);
  partsEn.push(`Total ${inStockCount} items in stock${unknownCount > 0 ? ` (${unknownCount} count unknown)` : ""}. Speak to order or update stock.`);

  return {
    openingTime,
    lowStockThreshold: threshold,
    outOfStock,
    lowStock,
    inStockCount,
    unknownCount,
    yesterdaySalesTotal,
    yesterdayBillsCount,
    summaryHi: partsHi.join(" "),
    summaryEn: partsEn.join(" "),
  };
}
