import { validateGstin } from "@/lib/compliance";
import type { WholesalerCompliance, WholesalerComplianceStatus } from "@/lib/types";

/** Columns added by 20261222000100_wholesaler_compliance.sql (may be missing before it runs). */
export interface WholesalerComplianceRow {
  drug_license_20b?: string | null;
  drug_license_21b?: string | null;
  drug_license_valid_till?: Date | string | null;
  gstin?: string | null;
  licence_holder_name?: string | null;
  pharmacist_name?: string | null;
  pharmacist_reg_no?: string | null;
  address?: string | null;
  pincode?: string | null;
  vendor_photo_url?: string | null;
  licence_photo_url?: string | null;
  compliance_status?: string | null;
  compliance_submitted_at?: Date | null;
  compliance_verified_at?: Date | null;
  compliance_rejection_reason?: string | null;
}

export function emptyWholesalerCompliance(): WholesalerCompliance {
  return {
    drugLicense20b: null,
    drugLicense21b: null,
    drugLicenseValidTill: null,
    gstin: null,
    licenceHolderName: null,
    pharmacistName: null,
    pharmacistRegNo: null,
    address: null,
    pincode: null,
    vendorPhotoPath: null,
    licencePhotoPath: null,
    status: "not_submitted",
    submittedAt: null,
    verifiedAt: null,
    rejectionReason: null,
  };
}

const STATUSES: WholesalerComplianceStatus[] = ["not_submitted", "submitted", "verified", "rejected"];

function isoDate(v: Date | string | null | undefined): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

export function complianceFromRow(r: WholesalerComplianceRow): WholesalerCompliance {
  const status = STATUSES.includes(r.compliance_status as WholesalerComplianceStatus)
    ? (r.compliance_status as WholesalerComplianceStatus)
    : "not_submitted";
  return {
    drugLicense20b: r.drug_license_20b ?? null,
    drugLicense21b: r.drug_license_21b ?? null,
    drugLicenseValidTill: isoDate(r.drug_license_valid_till),
    gstin: r.gstin ?? null,
    licenceHolderName: r.licence_holder_name ?? null,
    pharmacistName: r.pharmacist_name ?? null,
    pharmacistRegNo: r.pharmacist_reg_no ?? null,
    address: r.address ?? null,
    pincode: r.pincode ?? null,
    vendorPhotoPath: r.vendor_photo_url ?? null,
    licencePhotoPath: r.licence_photo_url ?? null,
    status,
    submittedAt: r.compliance_submitted_at ? r.compliance_submitted_at.toISOString() : null,
    verifiedAt: r.compliance_verified_at ? r.compliance_verified_at.toISOString() : null,
    rejectionReason: r.compliance_rejection_reason ?? null,
  };
}

/** Wholesalers who deal in medicines need drug licences; others only need GSTIN etc. */
export function wholesalerDealsInMedicine(categories: string[] | undefined): boolean {
  return (categories || []).some((c) =>
    /medic|pharma|dawa|दवा|मेडिकल|chemist|drug|ayur|homeo/i.test(c)
  );
}

export interface ComplianceInput {
  drugLicense20b?: string | null;
  drugLicense21b?: string | null;
  drugLicenseValidTill?: string | null;
  gstin?: string | null;
  licenceHolderName?: string | null;
  pharmacistName?: string | null;
  pharmacistRegNo?: string | null;
  address?: string | null;
  pincode?: string | null;
}

function clean(v: string | null | undefined, max = 120): string | null {
  const t = (v ?? "").replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
}

/** Normalises the form input and returns a Hindi error for the first problem found. */
export function normaliseComplianceInput(
  input: ComplianceInput,
  opts: { medicine: boolean }
): { ok: true; value: Required<ComplianceInput> } | { ok: false; error: string } {
  const value: Required<ComplianceInput> = {
    drugLicense20b: clean(input.drugLicense20b, 60)?.toUpperCase() ?? null,
    drugLicense21b: clean(input.drugLicense21b, 60)?.toUpperCase() ?? null,
    drugLicenseValidTill: clean(input.drugLicenseValidTill, 10),
    gstin: clean(input.gstin, 15)?.toUpperCase().replace(/\s/g, "") ?? null,
    licenceHolderName: clean(input.licenceHolderName),
    pharmacistName: clean(input.pharmacistName),
    pharmacistRegNo: clean(input.pharmacistRegNo, 60),
    address: clean(input.address, 300),
    pincode: clean(input.pincode, 6),
  };
  if (value.gstin && !validateGstin(value.gstin)) {
    return { ok: false, error: "GSTIN सही 15 अक्षरों का होना चाहिए (जैसे 09ABCDE1234F1Z5)।" };
  }
  if (value.pincode && !/^[1-9][0-9]{5}$/.test(value.pincode)) {
    return { ok: false, error: "पिनकोड 6 अंकों का होना चाहिए।" };
  }
  if (value.drugLicenseValidTill && !/^\d{4}-\d{2}-\d{2}$/.test(value.drugLicenseValidTill)) {
    return { ok: false, error: "लाइसेंस की आख़िरी तारीख़ सही नहीं है।" };
  }
  for (const lic of [value.drugLicense20b, value.drugLicense21b]) {
    if (lic && !/^[A-Z0-9][A-Z0-9/\-. ]{2,59}$/.test(lic)) {
      return { ok: false, error: "ड्रग लाइसेंस नंबर में सिर्फ़ अक्षर, अंक, / और - रखें।" };
    }
  }
  if (!value.licenceHolderName) {
    return { ok: false, error: "लाइसेंस होल्डर का नाम ज़रूरी है।" };
  }
  if (opts.medicine) {
    if (!value.drugLicense20b || !value.drugLicense21b) {
      return { ok: false, error: "दवा के थोक काम के लिए Form 20B और 21B दोनों लाइसेंस नंबर ज़रूरी हैं।" };
    }
    if (!value.pharmacistName) {
      return { ok: false, error: "फ़ार्मासिस्ट / सक्षम व्यक्ति का नाम ज़रूरी है।" };
    }
  }
  return { ok: true, value };
}

/** What the wholesaler still has to add before an admin can verify. */
export function missingComplianceItems(c: WholesalerCompliance, medicine: boolean): string[] {
  const missing: string[] = [];
  if (!c.licenceHolderName) missing.push("लाइसेंस होल्डर का नाम");
  if (!c.gstin) missing.push("GSTIN");
  if (medicine) {
    if (!c.drugLicense20b) missing.push("Form 20B लाइसेंस नंबर");
    if (!c.drugLicense21b) missing.push("Form 21B लाइसेंस नंबर");
    if (!c.pharmacistName) missing.push("फ़ार्मासिस्ट का नाम");
    if (!c.licencePhotoPath) missing.push("लाइसेंस की फ़ोटो");
  }
  if (!c.vendorPhotoPath) missing.push("विक्रेता की फ़ोटो");
  return missing;
}

export function licenceExpired(c: WholesalerCompliance, today = new Date()): boolean {
  if (!c.drugLicenseValidTill) return false;
  return c.drugLicenseValidTill < today.toISOString().slice(0, 10);
}

export const COMPLIANCE_STATUS_HI: Record<WholesalerComplianceStatus, string> = {
  not_submitted: "जानकारी नहीं भरी",
  submitted: "एडमिन जाँच बाकी",
  verified: "एडमिन से सत्यापित",
  rejected: "लौटाया गया",
};

/** Public site, search, and city pages only list wholesalers verified by an admin. */
export function isWholesalerPubliclyVisible(w: {
  deletedAt?: string | null;
  compliance?: { status?: WholesalerComplianceStatus } | null;
}): boolean {
  return !w.deletedAt && w.compliance?.status === "verified";
}
