/**
 * Single editable compliance & document rules configuration.
 * Change license suggestions, expiry reminder windows, or medical shop rules here
 * without touching UI or route code.
 */

export interface LicenseSuggestion {
  docType: string;
  labelHi: string;
  labelEn: string;
  issuingAuthorityHi: string;
  issuingAuthorityEn: string;
  requiredForPublicTrust?: boolean;
}

export interface MedicalComplianceRules {
  enabled: boolean;
  weeklyStockMaxAgeDays: number;
  requiredFields: Array<{
    key: "pharmacistName" | "pharmacistRegNo" | "drugLicense";
    labelHi: string;
    labelEn: string;
  }>;
  reminderMessageHi: (daysOld: number) => string;
  reminderMessageEn: (daysOld: number) => string;
}

export const COMPLIANCE_CONFIG = {
  /** Days before document expiry when assistant starts reminding the shopkeeper. */
  expiryReminderDays: 30,

  /** Category-based license & certificate suggestions. */
  suggestionsByCategory: {
    kirana_food: [
      {
        docType: "fssai",
        labelHi: "FSSAI रजिस्ट्रेशन / लाइसेंस",
        labelEn: "FSSAI Registration / License",
        issuingAuthorityHi: "भारतीय खाद्य सुरक्षा एवं मानक प्राधिकरण (FSSAI)",
        label: "FSSAI",
        issuingAuthorityEn: "Food Safety and Standards Authority of India",
        requiredForPublicTrust: true,
      },
      {
        docType: "gst",
        labelHi: "GST रजिस्ट्रेशन प्रमाणपत्र",
        labelEn: "GST Registration Certificate",
        issuingAuthorityHi: "GST परिषद / कर विभाग",
        issuingAuthorityEn: "GST Department",
      },
      {
        docType: "shop_act",
        labelHi: "दुकान और प्रतिष्ठान रजिस्ट्रेशन (Shop Act)",
        labelEn: "Shop & Establishment Registration",
        issuingAuthorityHi: "श्रम विभाग / नगर निगम",
        issuingAuthorityEn: "Labour Department / Municipal Corp",
      },
    ],
    medical: [
      {
        docType: "drug_license",
        labelHi: "ड्रग लाइसेंस (Form 20 / 21)",
        labelEn: "Drug License (Form 20 / 21)",
        issuingAuthorityHi: "राज्य औषधि नियंत्रण विभाग",
        issuingAuthorityEn: "State Drug Control Department",
        requiredForPublicTrust: true,
      },
      {
        docType: "pharmacist_reg",
        labelHi: "फ़ार्मासिस्ट रजिस्ट्रेशन प्रमाणपत्र",
        labelEn: "Pharmacist Registration Certificate",
        issuingAuthorityHi: "राज्य फ़ार्मेसी काउंसिल",
        issuingAuthorityEn: "State Pharmacy Council",
        requiredForPublicTrust: true,
      },
      {
        docType: "gst",
        labelHi: "GST रजिस्ट्रेशन प्रमाणपत्र",
        labelEn: "GST Registration Certificate",
        issuingAuthorityHi: "GST परिषद / कर विभाग",
        issuingAuthorityEn: "GST Department",
      },
    ],
    other: [
      {
        docType: "gst",
        labelHi: "GST रजिस्ट्रेशन प्रमाणपत्र",
        labelEn: "GST Registration Certificate",
        issuingAuthorityHi: "GST परिषद / कर विभाग",
        issuingAuthorityEn: "GST Department",
      },
      {
        docType: "udyam",
        labelHi: "उद्यम रजिस्ट्रेशन (MSME)",
        labelEn: "Udyam Registration (MSME)",
        issuingAuthorityHi: "सूक्ष्म, लघु और मध्यम उद्यम मंत्रालय",
        issuingAuthorityEn: "Ministry of MSME",
      },
      {
        docType: "trade_license",
        labelHi: "ट्रेड लाइसेंस",
        labelEn: "Trade License",
        issuingAuthorityHi: "नगर निगम / स्थानीय निकाय",
        issuingAuthorityEn: "Municipal Corporation",
      },
    ],
    health: [
      {
        docType: "establishment_reg",
        labelHi: "CMO / क्लिनिक प्रतिष्ठान पंजीकरण",
        labelEn: "CMO / Clinical Establishment Registration",
        issuingAuthorityHi: "मुख्य चिकित्सा अधिकारी (CMO) / स्वास्थ्य विभाग",
        issuingAuthorityEn: "Chief Medical Officer (CMO) / Health Dept",
        requiredForPublicTrust: true,
      },
      {
        docType: "doctor_reg",
        labelHi: "मेडिकल काउंसिल डॉक्टर पंजीकरण (NMC / State MC)",
        labelEn: "Medical Council Doctor Registration",
        issuingAuthorityHi: "राष्ट्रीय / राज्य चिकित्सा आयोग",
        issuingAuthorityEn: "NMC / State Medical Council",
        requiredForPublicTrust: true,
      },
      {
        docType: "cmo_registration",
        labelHi: "अस्पताल / नर्सिंग होम पंजीकरण",
        labelEn: "Hospital / Nursing Home Registration",
        issuingAuthorityHi: "जिला स्वास्थ्य विभाग (CMO)",
        issuingAuthorityEn: "District Health Dept (CMO)",
      },
      {
        docType: "empanelment_doc",
        labelHi: "आयुष्मान / CGHS / बीमा पैनल प्रमाणपत्र",
        labelEn: "Ayushman / CGHS / Insurance Empanelment",
        issuingAuthorityHi: "स्वास्थ्य प्राधिकरण / बीमा पैनल",
        issuingAuthorityEn: "Health Authority / Insurer",
      },
      {
        docType: "lab_reg",
        labelHi: "पैथोलॉजी / डायग्नोस्टिक लैब पंजीकरण",
        labelEn: "Pathology / Diagnostic Lab Registration",
        issuingAuthorityHi: "स्वास्थ्य विभाग / NABL",
        issuingAuthorityEn: "Health Dept / NABL",
      },
    ],
  } as Record<"kirana_food" | "medical" | "health" | "other", LicenseSuggestion[]>,

  /** Medical shop specific display & reminder rules (edit here when rules change). */
  medicalRules: {
    enabled: true,
    weeklyStockMaxAgeDays: 7,
    requiredFields: [
      { key: "drugLicense", labelHi: "ड्रग लाइसेंस", labelEn: "Drug License" },
      { key: "pharmacistName", labelHi: "फ़ार्मासिस्ट का नाम", labelEn: "Pharmacist Name" },
      { key: "pharmacistRegNo", labelHi: "फ़ार्मासिस्ट रजिस्ट्रेशन नं.", labelEn: "Pharmacist Reg. No." },
    ],
    reminderMessageHi: (daysOld: number) =>
      `मेडिकल स्टॉक रिमाइंडर: आपका स्टॉक ${daysOld} दिन पुराना है। नियम अनुसार हर 7 दिन में स्टॉक अपडेट करें।`,
    reminderMessageEn: (daysOld: number) =>
      `Medical stock reminder: Your stock was last updated ${daysOld} days ago. Please update weekly.`,
  } satisfies MedicalComplianceRules,

  /**
   * Sensitive private ID types that MUST NEVER appear on any public shop page
   * or be served via public document URLs — even if someone passes isPublic=true.
   */
  blockedPublicDocTypes: [
    "aadhaar",
    "aadhar",
    "pan",
    "pan_card",
    "voter_id",
    "passport",
    "driving_license",
    "bank_account",
    "bank_passbook",
  ],

  /** Keyword regex to detect private personal IDs by title/type/number pattern. */
  blockedPublicTitlePattern: /(आधार|aadhaa?r|पैन\s*कार्ड|\bpan\b|वोटर|voter|passport|पासपोर्ट|बैंक खाता|bank account|ifsc)/i,
  panNumberPattern: /\b[A-Z]{5}\d{4}[A-Z]\b/i,
  aadhaarNumberPattern: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/,
};

export function resolveComplianceGroup(category: string): "kirana_food" | "medical" | "health" | "other" {
  const c = category.toLowerCase();
  if (/(medical|pharmacy|chemist|medicine|दवा|मेडिकल|फ़ार्मेसी|फार्मेसी)/i.test(c)) {
    return "medical";
  }
  if (/(hospital|clinic|doctor|nursing|dentist|pathology|diagnostic|अस्पताल|क्लिनिक|डॉक्टर|नर्सिंग|लैब)/i.test(c)) {
    return "health";
  }
  if (/(kirana|food|grocery|supermart|dairy|provision|bakery|sweet|किराना|राशन|खाना|डेयरी|मिठाई)/i.test(c)) {
    return "kirana_food";
  }
  return "other";
}

export function getSuggestedLicensesForCategory(category: string): LicenseSuggestion[] {
  const group = resolveComplianceGroup(category);
  return COMPLIANCE_CONFIG.suggestionsByCategory[group];
}

export function isMedicalShopCategory(category: string): boolean {
  return COMPLIANCE_CONFIG.medicalRules.enabled && resolveComplianceGroup(category) === "medical";
}

/**
 * Config-driven pharmacy, Schedule H/H1, prescription, and clinic establishment rules.
 * Edit here when state-specific rules differ — no code changes required.
 */
export const CLINIC_PHARMACY_RULES = {
  /** States requiring Clinical Establishment Registration Number on Clinic listings. */
  requireClinicEstablishmentRegStates: [
    "Uttar Pradesh",
    "Maharashtra",
    "Karnataka",
    "Delhi",
    "West Bengal",
    "Rajasthan",
    "Bihar",
    "Uttarakhand",
  ],
  /** Schedule H1 register retention period (3 years = 1095 days by default). */
  h1RegisterRetentionDays: 1095,
  /** Default prescription file retention in private bucket before auto-cleanup (90 days). */
  prescriptionRetentionDays: 90,
  /** Expiry alert buckets in days. */
  expiryAlertWindowsDays: [30, 60, 90] as const,
  /** Schedules requiring a valid prescription before pharmacy sale/dispatch. */
  requirePrescriptionForSchedules: ["H", "H1", "X"] as const,
  /** Schedules requiring a full Schedule H1 Register entry (patient + doctor + reg no + qty + date). */
  requireH1RegisterForSchedules: ["H1"] as const,
};

export function doesStateRequireClinicEstReg(state: string): boolean {
  const norm = state.trim().toLowerCase();
  return CLINIC_PHARMACY_RULES.requireClinicEstablishmentRegStates.some(
    (s) => s.toLowerCase() === norm
  );
}

export const DOC_TYPE_LABELS_HI: Record<string, string> = {
  fssai: "FSSAI फ़ूड लाइसेंस",
  gst: "GST रजिस्ट्रेशन प्रमाणपत्र",
  shop_act: "दुकान एवं प्रतिष्ठान रजिस्ट्रेशन (Shop Act)",
  drug_license: "ड्रग लाइसेंस (Form 20 / 21)",
  pharmacist_reg: "फ़ार्मासिस्ट रजिस्ट्रेशन प्रमाणपत्र",
  udyam: "उद्यम रजिस्ट्रेशन (MSME)",
  trade_license: "ट्रेड लाइसेंस",
  establishment_reg: "CMO / क्लिनिक प्रतिष्ठान पंजीकरण",
  cmo_registration: "CMO पंजीकरण प्रमाणपत्र",
  doctor_reg: "मेडिकल काउंसिल डॉक्टर पंजीकरण",
  empanelment_doc: "आयुष्मान / CGHS / बीमा पैनल प्रमाणपत्र",
  lab_reg: "पैथोलॉजी / लैब पंजीकरण",
  rc: "वाहन पंजीकरण (RC)",
  permit: "एम्बुलेंस परमिट",
  insurance: "वाहन बीमा",
  driver_licence: "ड्राइवर लाइसेंस",
  school_recognition: "स्कूल मान्यता प्रमाणपत्र",
  affiliation_letter: "बोर्ड संबद्धता पत्र (Affiliation)",
  udise_certificate: "UDISE कोड प्रमाणपत्र",
  institute_reg: "संस्थान पंजीकरण",
  university_affiliation: "विश्वविद्यालय संबद्धता",
  topper_consent: "छात्र सहमति पत्र",
  trust_letter: "ट्रस्ट / मंदिर समिति पत्र",
  committee_letter: "समिति पंजीकरण पत्र",
  pan_trust: "ट्रस्ट PAN",
  trainer_cert: "ट्रेनर प्रमाणपत्र",
  id_proof: "पहचान प्रमाण",
  skill_cert: "कौशल प्रमाणपत्र",
  dealership_letter: "डीलरशिप प्रमाणपत्र",
  peso_license: "PESO लाइसेंस",
  weights_measures: "माप-तौल प्रमाणपत्र",
};

export function getDocTypeLabelHi(docType: string, fallbackTitle?: string): string {
  return DOC_TYPE_LABELS_HI[docType] || fallbackTitle || docType;
}
