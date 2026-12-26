/**
 * Unified Compliance, Subscription & UP FSDA Medical Rules Configuration.
 * Changing rules (fees, grace days, license requirements, UP FSDA fields)
 * requires editing ONLY this config file — no UI or route changes needed.
 */

export type FssaiType = "basic" | "state" | "central";
export type PharmacyType = "retail" | "hospital";
export type ShopPlanStatus =
  | "pending_verification"
  | "rejected"
  | "verified_awaiting_payment"
  | "payment_submitted"
  | "active"
  | "expired";

export interface ComplianceFieldRule {
  docType: string;
  labelHi: string;
  labelEn: string;
  required: boolean;
  publicByDefault: boolean;
  hasExpiry: boolean;
  issuingAuthorityHi: string;
  issuingAuthorityEn: string;
}

export const SUBSCRIPTION_CONFIG = {
  monthlyFeeInr: Number.parseInt(process.env.PLATFORM_MONTHLY_FEE_INR || "99", 10) || 99,
  /** New shops go live free for this many months after the admin check, then pay monthly. */
  freeTrialMonths: 1,
  gracePeriodDays: 7,
  preExpiryReminderDays: 3,
  /** When expired past grace period: hide from search, show "अभी उपलब्ध नहीं" on /s/<slug>, NEVER delete data. */
  afterGraceBehavior: "hide_and_mark_unavailable" as const,
  upiIdEnvKey: "PLATFORM_UPI_ID",
  upiQrUrlEnvKey: "PLATFORM_UPI_QR_URL",
};

/** Plain pricing line used on the site, the registration form and the dashboard. */
export function pricingLine(lang: "hi" | "en" = "hi"): string {
  const fee = SUBSCRIPTION_CONFIG.monthlyFeeInr;
  return lang === "hi" ? `पहला 1 महीना फ़्री, फिर ₹${fee}/माह` : `First month free, then ₹${fee}/month`;
}

/** Last day (YYYY-MM-DD) of the free trial that starts on `from`. */
export function freeTrialEndDate(from: Date = new Date()): string {
  const d = new Date(from.getTime());
  d.setUTCMonth(d.getUTCMonth() + SUBSCRIPTION_CONFIG.freeTrialMonths);
  return d.toISOString().slice(0, 10);
}

/** True while `paidUntil` (date or ISO string) is today or later. */
export function isPaidUntilCurrent(paidUntil: string | Date | null | undefined, now: Date = new Date()): boolean {
  if (!paidUntil) return false;
  const day = paidUntil instanceof Date ? paidUntil.toISOString().slice(0, 10) : String(paidUntil).slice(0, 10);
  return new Date(`${day}T23:59:59Z`).getTime() >= now.getTime();
}

export function getPlatformUpiConfig() {
  return {
    upiId: process.env.PLATFORM_UPI_ID?.trim() || "",
    upiQrUrl: process.env.PLATFORM_UPI_QR_URL?.trim() || "",
    monthlyFeeInr: SUBSCRIPTION_CONFIG.monthlyFeeInr,
  };
}

export function buildUpiPaymentLink(params: { shopId: string; amount?: number; upiId?: string }): string | null {
  const upiId = params.upiId ?? getPlatformUpiConfig().upiId;
  if (!upiId) return null;
  const amount = params.amount ?? SUBSCRIPTION_CONFIG.monthlyFeeInr;
  const tn = `MedicalApp-${params.shopId}`;
  return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent("MediList")}&am=${encodeURIComponent(String(amount))}&cu=INR&tn=${encodeURIComponent(tn)}`;
}

export const COMPLIANCE_RULES = {
  expiryReminderDays: 30,

  /** Format validators */
  gstinPattern: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
  fssaiPattern: /^\d{14}$/,
  utrPattern: /^\d{12}$/,

  /** Common licenses for ALL shops */
  commonFields: [
    {
      docType: "gst",
      labelHi: "GST रजिस्ट्रेशन (GSTIN)",
      labelEn: "GST Registration (GSTIN)",
      required: false,
      publicByDefault: true,
      hasExpiry: false,
      issuingAuthorityHi: "GST विभाग",
      issuingAuthorityEn: "GST Department",
    },
    {
      docType: "shop_act",
      labelHi: "दुकान और प्रतिष्ठान / ट्रेड लाइसेंस (नगर पालिका)",
      labelEn: "Shop & Establishment / Trade License",
      required: true,
      publicByDefault: true,
      hasExpiry: true,
      issuingAuthorityHi: "नगर पालिका / श्रम विभाग",
      issuingAuthorityEn: "Municipal Board / Labour Dept",
    },
    {
      docType: "udyam",
      labelHi: "उद्यम रजिस्ट्रेशन (MSME)",
      labelEn: "Udyam Registration (MSME)",
      required: false,
      publicByDefault: true,
      hasExpiry: false,
      issuingAuthorityHi: "सूक्ष्म, लघु और मध्यम उद्यम मंत्रालय",
      issuingAuthorityEn: "Ministry of MSME",
    },
    {
      docType: "other",
      labelHi: "अन्य सर्टिफ़िकेट (खुद जोड़ें)",
      labelEn: "Other Certificate",
      required: false,
      publicByDefault: false,
      hasExpiry: true,
      issuingAuthorityHi: "संबंधित विभाग",
      issuingAuthorityEn: "Issuing Authority",
    },
  ] satisfies ComplianceFieldRule[],

  /** Extra rules for food-selling shops (kirana, dairy, veg, food, or medical selling food). */
  foodFields: [
    {
      docType: "fssai",
      labelHi: "FSSAI नंबर (14 अंक)",
      labelEn: "FSSAI License / Registration (14 digits)",
      required: true,
      publicByDefault: true,
      hasExpiry: true,
      issuingAuthorityHi: "भारतीय खाद्य सुरक्षा एवं मानक प्राधिकरण (FSSAI)",
      issuingAuthorityEn: "FSSAI",
    },
  ] satisfies ComplianceFieldRule[],

  /**
   * UP FSDA Medical Shop Rules (Order dated 1 Oct 2026; effective statewide 1 Nov 2026).
   * Everything is config-driven: edit this block if rules change.
   */
  upFsdaMedical: {
    enabled: true,
    directiveDate: "2026-10-01",
    effectiveFrom: "2026-11-01",
    authority: "UP FSDA (Commissioner Dr. Roshan Jacob)",
    weeklyStockMaxAgeDays: 7,
    allowOnlineMedicineOrdering: false,
    retailRequiredFields: [
      "shopName",
      "address",
      "drugLicenseNumber",
      "licenceHolderName",
      "pharmacistName",
      "pharmacistRegNo",
      "pharmacistPhoto",
      "weeklyStockStatus",
      "counterQrPoster",
    ],
    hospitalAdditionalFields: [
      "manufacturer",
      "brandName",
      "genericName",
      "ptr",
      "mrp",
      "priceListTable",
    ],
    reminderHi: (daysOld: number) =>
      `स्टॉक रिमाइंडर: दवा स्टॉक ${daysOld} दिन पुराना है। हर 7 दिन में अपडेट करें।`,
  },

  /** Strict private IDs that MUST NEVER be exposed publicly. */
  blockedPublicDocTypes: [
    "aadhaar",
    "aadhar",
    "pan",
    "pan_card",
    "voter_id",
    "passport",
    "driving_license",
    "bank_account",
  ],
};

export function validateGstin(value: string): boolean {
  return COMPLIANCE_RULES.gstinPattern.test(value.trim().toUpperCase());
}

export function validateFssai(value: string): boolean {
  return COMPLIANCE_RULES.fssaiPattern.test(value.replace(/\s+/g, "").trim());
}

export function validateUtr(value: string): boolean {
  return COMPLIANCE_RULES.utrPattern.test(value.replace(/\s+/g, "").trim());
}

export function isFoodCategory(category: string, sellsFood = false): boolean {
  if (sellsFood) return true;
  return /(kirana|food|grocery|supermart|dairy|veg|fruit|sweet|bakery|restaurant|dhaba|किराना|डेयरी|सब्ज़ी|खाना|मिठाई)/i.test(
    category
  );
}

export function isMedicalCategory(category: string): boolean {
  return /(medical|pharmacy|chemist|medicine|दवा|मेडिकल|फ़ार्मेसी|फार्मेसी)/i.test(category);
}

export function getComplianceFieldsForShop(category: string, sellsFood = false): ComplianceFieldRule[] {
  const fields: ComplianceFieldRule[] = [...COMPLIANCE_RULES.commonFields];
  if (isFoodCategory(category, sellsFood)) {
    fields.unshift(...COMPLIANCE_RULES.foodFields);
  }
  if (isMedicalCategory(category)) {
    fields.unshift(
      {
        docType: "drug_license",
        labelHi: "ड्रग लाइसेंस (Form 20 / 21)",
        labelEn: "Drug License (Form 20 / 21)",
        required: true,
        publicByDefault: true,
        hasExpiry: true,
        issuingAuthorityHi: "UP FSDA / राज्य औषधि नियंत्रण",
        issuingAuthorityEn: "UP FSDA / State Drug Control",
      },
      {
        docType: "pharmacist_reg",
        labelHi: "फ़ार्मासिस्ट रजिस्ट्रेशन प्रमाणपत्र",
        labelEn: "Registered Pharmacist Certificate",
        required: true,
        publicByDefault: true,
        hasExpiry: true,
        issuingAuthorityHi: "UP फ़ार्मेसी काउंसिल",
        issuingAuthorityEn: "UP Pharmacy Council",
      }
    );
  }
  return fields;
}

/** Check if a shop should be visible on public /s/<slug> and buyer search based on planStatus + grace window. */
export function evaluateShopVisibility(shop: {
  status: string;
  planStatus?: ShopPlanStatus;
  paidUntil?: string | Date | null;
}): {
  publiclyVisible: boolean;
  inGracePeriod: boolean;
  unavailableReasonHi: string | null;
  daysUntilExpiry: number | null;
  expiringSoon: boolean;
} {
  if (shop.status === "deleted" || shop.status === "unclaimed") {
    return {
      publiclyVisible: false,
      inGracePeriod: false,
      unavailableReasonHi:
        shop.status === "unclaimed"
          ? "यह दुकान अभी क्लेम व सत्यापन के लिए प्रतीक्षारत है।"
          : "यह दुकान अभी उपलब्ध नहीं है।",
      daysUntilExpiry: null,
      expiringSoon: false,
    };
  }

  // Legacy active demo shops without planStatus remain visible
  const plan: ShopPlanStatus = shop.planStatus || (shop.status === "active" ? "active" : "pending_verification");

  if (plan !== "active" && plan !== "expired") {
    return {
      publiclyVisible: false,
      inGracePeriod: false,
      unavailableReasonHi: "यह दुकान सत्यापन / सक्रियण की प्रक्रिया में है — अभी उपलब्ध नहीं है।",
      daysUntilExpiry: null,
      expiringSoon: false,
    };
  }

  if (!shop.paidUntil) {
    return {
      publiclyVisible: plan === "active",
      inGracePeriod: false,
      unavailableReasonHi: plan === "active" ? null : "अभी उपलब्ध नहीं है।",
      daysUntilExpiry: null,
      expiringSoon: false,
    };
  }

  const now = Date.now();
  const paidDateStr =
    shop.paidUntil instanceof Date
      ? shop.paidUntil.toISOString().slice(0, 10)
      : String(shop.paidUntil).slice(0, 10);
  const paidMs = new Date(`${paidDateStr}T23:59:59Z`).getTime();
  const daysUntilExpiry = Math.ceil((paidMs - now) / (1000 * 60 * 60 * 24));
  const graceEndMs = paidMs + SUBSCRIPTION_CONFIG.gracePeriodDays * 24 * 60 * 60 * 1000;

  if (now <= paidMs) {
    return {
      publiclyVisible: true,
      inGracePeriod: false,
      unavailableReasonHi: null,
      daysUntilExpiry,
      expiringSoon: daysUntilExpiry <= SUBSCRIPTION_CONFIG.preExpiryReminderDays,
    };
  }

  if (now <= graceEndMs) {
    return {
      publiclyVisible: true,
      inGracePeriod: true,
      unavailableReasonHi: null,
      daysUntilExpiry,
      expiringSoon: true,
    };
  }

  return {
    publiclyVisible: false,
    inGracePeriod: false,
    unavailableReasonHi: "यह दुकान अभी उपलब्ध नहीं है (योजना समाप्त)।",
    daysUntilExpiry,
    expiringSoon: true,
  };
}
