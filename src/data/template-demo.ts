/**
 * Made-up sample data for the public template gallery (/templates).
 * Every name, number and price here is illustrative and is shown with a
 * "sample page" note, so visitors never take it for a real listing.
 */
import type { CatalogEntry, LicenceEntry, StoreBadge, StoreKind, StoreStat } from "@/components/storefront/Storefront";

export type DemoKind = "pharmacy" | "hospital" | "wholesaler";

export interface DemoStore {
  kind: StoreKind;
  kindLabelHi: string;
  kindLabelEn: string;
  name: string;
  address: string;
  hoursHi: string;
  taglineHi: string;
  taglineEn: string;
  badges: StoreBadge[];
  stats: StoreStat[];
  catalogTitleHi: string;
  catalogTitleEn: string;
  catalog: CatalogEntry[];
  licences: LicenceEntry[];
  rating: { value: number; count: number };
}

export const DEMO_KINDS: Array<{ id: DemoKind; hi: string; en: string }> = [
  { id: "pharmacy", hi: "मेडिकल स्टोर", en: "Medical store" },
  { id: "hospital", hi: "अस्पताल / क्लिनिक", en: "Hospital / clinic" },
  { id: "wholesaler", hi: "दवा होलसेलर", en: "Wholesaler" },
];

export const DEMO_STORES: Record<DemoKind, DemoStore> = {
  pharmacy: {
    kind: "pharmacy",
    kindLabelHi: "मेडिकल स्टोर",
    kindLabelEn: "Medical store",
    name: "नमूना मेडिकल स्टोर",
    address: "मुख्य बाज़ार, नमूना शहर",
    hoursHi: "सुबह 8 से रात 10 बजे",
    taglineHi: "लाइसेंस वाली दवा दुकान, फ़ार्मासिस्ट मौजूद",
    taglineEn: "Licensed pharmacy with a registered pharmacist",
    badges: [
      { label: "लाइसेंस जाँचा गया", tone: "ok" },
      { label: "होम डिलीवरी", tone: "info" },
    ],
    stats: [
      { label: "दवाएँ", value: "1,200+" },
      { label: "स्टॉक अपडेट", value: "इस हफ़्ते" },
      { label: "दूरी", value: "1.2 km" },
    ],
    catalogTitleHi: "उपलब्ध दवाएँ (नमूना)",
    catalogTitleEn: "Medicines in stock (sample)",
    catalog: [
      { key: "p1", title: "पैरासिटामोल 650 mg", sub: "10 गोली की पट्टी", price: 28, mrp: 32, badge: { label: "स्टॉक में", tone: "ok" }, icon: "pill" },
      { key: "p2", title: "ORS घोल", sub: "1 पैकेट", price: 20, mrp: 22, badge: { label: "स्टॉक में", tone: "ok" }, icon: "pill" },
      { key: "p3", title: "विटामिन C 500 mg", sub: "15 गोली", price: 45, mrp: 50, badge: { label: "कम स्टॉक", tone: "warn" }, icon: "pill" },
      { key: "p4", title: "खाँसी का सिरप", sub: "100 ml", price: 96, mrp: 110, badge: { label: "स्टॉक में", tone: "ok" }, icon: "pill" },
    ],
    licences: [
      { id: "l1", title: "ड्रग लाइसेंस (फ़ॉर्म 20/21)", number: "UP-XX-00000", authority: "औषधि विभाग", verified: true, statusLabel: "जाँचा गया" },
      { id: "l2", title: "रजिस्टर्ड फ़ार्मासिस्ट", number: "नमूना नाम", authority: "फ़ार्मेसी काउंसिल", verified: true, statusLabel: "जाँचा गया" },
    ],
    rating: { value: 4.6, count: 38 },
  },
  hospital: {
    kind: "hospital",
    kindLabelHi: "अस्पताल",
    kindLabelEn: "Hospital",
    name: "नमूना केयर अस्पताल",
    address: "स्टेशन रोड, नमूना शहर",
    hoursHi: "24 घंटे इमरजेंसी, OPD सुबह 9 से 2",
    taglineHi: "OPD, इमरजेंसी और जाँच एक जगह",
    taglineEn: "OPD, emergency and tests in one place",
    badges: [
      { label: "24×7 इमरजेंसी", tone: "danger" },
      { label: "पंजीकरण जाँचा गया", tone: "ok" },
    ],
    stats: [
      { label: "डॉक्टर", value: "6" },
      { label: "बेड", value: "30" },
      { label: "OPD", value: "रोज़" },
    ],
    catalogTitleHi: "सेवाएँ (नमूना)",
    catalogTitleEn: "Services (sample)",
    catalog: [
      { key: "h1", title: "जनरल OPD", sub: "सोमवार से शनिवार", priceLabel: "₹300", icon: "service" },
      { key: "h2", title: "बच्चों के डॉक्टर", sub: "सुबह 10 से 1", priceLabel: "₹400", icon: "service" },
      { key: "h3", title: "ब्लड टेस्ट (CBC)", sub: "रिपोर्ट उसी दिन", priceLabel: "₹250", icon: "test" },
      { key: "h4", title: "एक्स-रे", sub: "24 घंटे", priceLabel: "₹350", icon: "test" },
    ],
    licences: [
      { id: "l1", title: "क्लिनिकल एस्टैब्लिशमेंट पंजीकरण", number: "CEA-XX-0000", authority: "स्वास्थ्य विभाग", verified: true, statusLabel: "जाँचा गया" },
      { id: "l2", title: "फ़ायर NOC", number: "नमूना", authority: "अग्निशमन विभाग", verified: false, statusLabel: "जाँच बाकी" },
    ],
    rating: { value: 4.4, count: 52 },
  },
  wholesaler: {
    kind: "wholesaler",
    kindLabelHi: "दवा होलसेलर",
    kindLabelEn: "Medicine wholesaler",
    name: "नमूना फ़ार्मा डिस्ट्रीब्यूटर",
    address: "दवा मंडी, नमूना शहर",
    hoursHi: "सुबह 9 से शाम 8 बजे",
    taglineHi: "मेडिकल स्टोर और अस्पतालों के लिए थोक दवाएँ",
    taglineEn: "Bulk medicines for pharmacies and hospitals",
    badges: [
      { label: "20B/21B लाइसेंस", tone: "ok" },
      { label: "GSTIN जाँचा गया", tone: "info" },
    ],
    stats: [
      { label: "ब्रांड", value: "80+" },
      { label: "डिलीवरी", value: "उसी दिन" },
      { label: "न्यूनतम ऑर्डर", value: "₹2,000" },
    ],
    catalogTitleHi: "थोक रेट (नमूना)",
    catalogTitleEn: "Wholesale rates (sample)",
    catalog: [
      { key: "w1", title: "पैरासिटामोल 650 mg", sub: "100 पट्टी का डिब्बा", priceLabel: "PTR ₹2,050", icon: "truck" },
      { key: "w2", title: "ORS घोल", sub: "50 पैकेट", priceLabel: "PTR ₹780", icon: "truck" },
      { key: "w3", title: "सर्जिकल ग्लव्स", sub: "100 जोड़ी", priceLabel: "PTR ₹620", icon: "truck" },
      { key: "w4", title: "इंसुलिन सिरिंज", sub: "100 नग", priceLabel: "PTR ₹540", icon: "truck" },
    ],
    licences: [
      { id: "l1", title: "होलसेल ड्रग लाइसेंस (20B/21B)", number: "UP-WS-00000", authority: "औषधि विभाग", verified: true, statusLabel: "जाँचा गया" },
      { id: "l2", title: "GSTIN", number: "09XXXXX0000X0XX", authority: "GST विभाग", verified: true, statusLabel: "जाँचा गया" },
    ],
    rating: { value: 4.5, count: 21 },
  },
};

export const DEMO_STORES_EN: Record<DemoKind, DemoStore> = {
  pharmacy: {
    kind: "pharmacy",
    kindLabelHi: "मेडिकल स्टोर",
    kindLabelEn: "Medical store",
    name: "Sample Medical Store",
    address: "Main Market, Sample City",
    hoursHi: "8:00 AM – 10:00 PM",
    taglineHi: "लाइसेंस वाली दवा दुकान, फ़ार्मासिस्ट मौजूद",
    taglineEn: "Licensed pharmacy with a registered pharmacist",
    badges: [
      { label: "Licence verified", tone: "ok" },
      { label: "Home delivery", tone: "info" },
    ],
    stats: [
      { label: "Medicines", value: "1,200+" },
      { label: "Stock updated", value: "This week" },
      { label: "Distance", value: "1.2 km" },
    ],
    catalogTitleHi: "उपलब्ध दवाएँ (नमूना)",
    catalogTitleEn: "Medicines in stock (sample)",
    catalog: [
      { key: "p1", title: "Paracetamol 650 mg", sub: "Strip of 10 tablets", price: 28, mrp: 32, badge: { label: "In stock", tone: "ok" }, icon: "pill" },
      { key: "p2", title: "ORS Oral Rehydration", sub: "1 sachet", price: 20, mrp: 22, badge: { label: "In stock", tone: "ok" }, icon: "pill" },
      { key: "p3", title: "Vitamin C 500 mg", sub: "15 tablets", price: 45, mrp: 50, badge: { label: "Low stock", tone: "warn" }, icon: "pill" },
      { key: "p4", title: "Cough Syrup", sub: "100 ml bottle", price: 96, mrp: 110, badge: { label: "In stock", tone: "ok" }, icon: "pill" },
    ],
    licences: [
      { id: "l1", title: "Drug Licence (Form 20/21)", number: "UP-XX-00000", authority: "Drugs Dept (FSDA)", verified: true, statusLabel: "Verified" },
      { id: "l2", title: "Registered Pharmacist", number: "Sample Name", authority: "Pharmacy Council", verified: true, statusLabel: "Verified" },
    ],
    rating: { value: 4.6, count: 38 },
  },
  hospital: {
    kind: "hospital",
    kindLabelHi: "अस्पताल",
    kindLabelEn: "Hospital",
    name: "Sample Care Hospital",
    address: "Station Road, Sample City",
    hoursHi: "24×7 Emergency, OPD 9 AM – 2 PM",
    taglineHi: "OPD, इमरजेंसी और जाँच एक जगह",
    taglineEn: "OPD, emergency and tests in one place",
    badges: [
      { label: "24×7 Emergency", tone: "danger" },
      { label: "Registration verified", tone: "ok" },
    ],
    stats: [
      { label: "Doctors", value: "6" },
      { label: "Beds", value: "30" },
      { label: "OPD", value: "Daily" },
    ],
    catalogTitleHi: "सेवाएँ (नमूना)",
    catalogTitleEn: "Services (sample)",
    catalog: [
      { key: "h1", title: "General OPD", sub: "Monday to Saturday", priceLabel: "₹300", icon: "service" },
      { key: "h2", title: "Pediatrician (Child Specialist)", sub: "10 AM – 1 PM", priceLabel: "₹400", icon: "service" },
      { key: "h3", title: "Blood Test (CBC)", sub: "Same-day report", priceLabel: "₹250", icon: "test" },
      { key: "h4", title: "X-Ray", sub: "24 hours", priceLabel: "₹350", icon: "test" },
    ],
    licences: [
      { id: "l1", title: "Clinical Establishment Reg.", number: "CEA-XX-0000", authority: "Health Dept", verified: true, statusLabel: "Verified" },
      { id: "l2", title: "Fire NOC", number: "Sample", authority: "Fire Dept", verified: false, statusLabel: "Pending" },
    ],
    rating: { value: 4.4, count: 52 },
  },
  wholesaler: {
    kind: "wholesaler",
    kindLabelHi: "दवा होलसेलर",
    kindLabelEn: "Medicine wholesaler",
    name: "Sample Pharma Distributors",
    address: "Dawa Mandi, Sample City",
    hoursHi: "9:00 AM – 8:00 PM",
    taglineHi: "मेडिकल स्टोर और अस्पतालों के लिए थोक दवाएँ",
    taglineEn: "Bulk medicines for pharmacies and hospitals",
    badges: [
      { label: "20B/21B Licence", tone: "ok" },
      { label: "GSTIN verified", tone: "info" },
    ],
    stats: [
      { label: "Brands", value: "80+" },
      { label: "Delivery", value: "Same day" },
      { label: "Min. order", value: "₹2,000" },
    ],
    catalogTitleHi: "थोक रेट (नमूना)",
    catalogTitleEn: "Wholesale rates (sample)",
    catalog: [
      { key: "w1", title: "Paracetamol 650 mg", sub: "Box of 100 strips", priceLabel: "PTR ₹2,050", icon: "truck" },
      { key: "w2", title: "ORS Sachet", sub: "50 packets", priceLabel: "PTR ₹780", icon: "truck" },
      { key: "w3", title: "Surgical Gloves", sub: "100 pairs", priceLabel: "PTR ₹620", icon: "truck" },
      { key: "w4", title: "Insulin Syringe", sub: "100 units", priceLabel: "PTR ₹540", icon: "truck" },
    ],
    licences: [
      { id: "l1", title: "Wholesale Drug Licence (20B/21B)", number: "UP-WS-00000", authority: "Drugs Dept (FSDA)", verified: true, statusLabel: "Verified" },
      { id: "l2", title: "GSTIN", number: "09XXXXX0000X0XX", authority: "GST Dept", verified: true, statusLabel: "Verified" },
    ],
    rating: { value: 4.5, count: 21 },
  },
};

export function getDemoStore(kind: DemoKind, lang: "hi" | "en"): DemoStore {
  return lang === "en" ? DEMO_STORES_EN[kind] : DEMO_STORES[kind];
}

export function isDemoKind(v: unknown): v is DemoKind {
  return v === "pharmacy" || v === "hospital" || v === "wholesaler";
}
