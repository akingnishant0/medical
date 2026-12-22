/**
 * Medical marketplace groups: medical stores / pharmacies, hospitals & clinics,
 * and ambulance services. Adding a new group requires editing ONLY this config.
 */

export interface BusinessCategory {
  id: string;
  hi: string;
  en: string;
  descHi: string;
  descEn: string;
  iconName: "Pill" | "Hospital" | "Ambulance";
  subcategories: Array<{ id: string; hi: string; en: string }>;
  matchKeywords: string[];
  accentClass: string;
  isShopping: boolean;
  href: string;
}

export const MAIN_BUSINESS_CATEGORIES: BusinessCategory[] = [
  {
    id: "medical",
    hi: "मेडिकल और फ़ार्मेसी",
    en: "Medical & Pharmacy",
    descHi: "लाइसेंस वाली दवा दुकानें व फ़ार्मेसी",
    descEn: "Licensed pharmacies & chemists",
    iconName: "Pill",
    subcategories: [
      { id: "retail-pharmacy", hi: "रिटेल फ़ार्मेसी", en: "Retail Pharmacy" },
      { id: "hospital-pharmacy", hi: "अस्पताल फ़ार्मेसी", en: "Hospital Pharmacy" },
      { id: "ayurvedic", hi: "आयुर्वेदिक / होम्योपैथी", en: "Ayurvedic / Homeopathy" },
    ],
    matchKeywords: ["medical", "pharmacy", "chemist", "medicine", "मेडिकल", "दवा"],
    accentClass: "bg-emerald-100 text-emerald-700",
    isShopping: true,
    href: "/category/medical",
  },
  {
    id: "healthcare",
    hi: "अस्पताल और क्लिनिक",
    en: "Hospitals & Clinics",
    descHi: "अस्पताल, क्लिनिक, डॉक्टर, लैब व डेंटल",
    descEn: "Hospitals, clinics, doctors, labs & dental care",
    iconName: "Hospital",
    subcategories: [
      { id: "hospital", hi: "अस्पताल", en: "Hospital" },
      { id: "clinic", hi: "क्लिनिक / डॉक्टर", en: "Clinic / Doctor" },
      { id: "diagnostics", hi: "पैथोलॉजी लैब", en: "Pathology Lab" },
    ],
    matchKeywords: ["hospital", "clinic", "health", "doctor", "lab", "अस्पताल", "क्लिनिक"],
    accentClass: "bg-sky-100 text-sky-700",
    isShopping: false,
    href: "/category/healthcare",
  },
  {
    id: "ambulance",
    hi: "एम्बुलेंस",
    en: "Ambulance",
    descHi: "BLS / ALS एम्बुलेंस और शव वाहन सेवा",
    descEn: "BLS / ALS ambulances and hearse vans",
    iconName: "Ambulance",
    subcategories: [{ id: "ambulance-service", hi: "एम्बुलेंस सेवा", en: "Ambulance Service" }],
    matchKeywords: ["ambulance", "एम्बुलेंस"],
    accentClass: "bg-rose-100 text-rose-700",
    isShopping: false,
    href: "/category/ambulance",
  },
];

export const EMERGENCY_SERVICE_CATEGORIES: Array<{
  id: string;
  hi: string;
  en: string;
  emoji: string;
  group: "emergency";
}> = [
  { id: "hospital", hi: "अस्पताल (इमरजेंसी)", en: "Hospital (Emergency)", emoji: "🏥", group: "emergency" },
  { id: "ambulance", hi: "एम्बुलेंस (इमरजेंसी)", en: "Ambulance (Emergency)", emoji: "🚑", group: "emergency" },
  { id: "medical", hi: "मेडिकल / दवा (इमरजेंसी)", en: "Medical / Pharmacy", emoji: "💊", group: "emergency" },
];

/** Groups for home and signup. Counts on those pages come from this list's length. */
export function getMainBusinessCategories(): BusinessCategory[] {
  return MAIN_BUSINESS_CATEGORIES;
}
