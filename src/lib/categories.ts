/**
 * Nearby-listing categories for the medical app: medical stores, hospitals /
 * clinics and ambulances. Medical stores come from real shops in the store (via
 * /api/shops). Hospitals and ambulances not yet onboarded are shown from
 * DEMO_PLACES below until the backend gets a real "places" table. Every demo
 * place is flagged `demo: true` and the UI labels it "डेमो".
 */

export type CategoryGroup = "shopping" | "places";

export interface ListingCategory {
  id: string;
  group: CategoryGroup;
  emoji: string;
  hi: string;
  en: string;
  /** Tailwind classes for the tile tint (bg + text). */
  tint: string;
  /** Lowercase keywords matched against a shop's `category` string from the API. */
  match: string[];
}

export const CATEGORIES: ListingCategory[] = [
  { id: "medical", group: "shopping", emoji: "💊", hi: "मेडिकल", en: "Medical", tint: "bg-rose-50 text-rose-800", match: ["medical", "pharmacy", "chemist"] },
  { id: "hospital", group: "places", emoji: "🏥", hi: "अस्पताल / क्लिनिक", en: "Hospitals & Clinics", tint: "bg-red-50 text-red-800", match: ["hospital", "clinic", "doctor", "nursing"] },
  { id: "ambulance", group: "places", emoji: "🚑", hi: "एम्बुलेंस", en: "Ambulance", tint: "bg-rose-50 text-rose-800", match: ["ambulance", "एम्बुलेंस"] },
];

export function getCategory(id: string | null | undefined): ListingCategory | undefined {
  if (!id) return undefined;
  return CATEGORIES.find((c) => c.id === id);
}

/** Which listing categories does a shop's free-text category belong to? */
export function categoriesForShop(shopCategory: string): string[] {
  const lc = shopCategory.toLowerCase();
  return CATEGORIES.filter((c) => c.match.some((m) => lc.includes(m))).map((c) => c.id);
}

export interface DemoPlace {
  id: string;
  demo: true;
  categoryId: string;
  nameHi: string;
  nameEn: string;
  address: string;
  distanceKm: number;
  timings: string;
  tagHi: string;
  tagEn: string;
  lat: number;
  lng: number;
}

/** Sample places around Lajpat Nagar so the multi-category UI can be seen. Not real listings. */
export const DEMO_PLACES: DemoPlace[] = [
  { id: "demo_medical_1", demo: true, categoryId: "medical", nameHi: "जनता मेडिकल स्टोर", nameEn: "Janta Medical Store", address: "E-block मार्केट, लाजपत नगर II", distanceKm: 0.2, timings: "08:00-23:00", tagHi: "होम डिलीवरी", tagEn: "Home delivery", lat: 28.5684, lng: 77.2441 },
  { id: "demo_medical_2", demo: true, categoryId: "medical", nameHi: "24x7 केमिस्ट", nameEn: "24x7 Chemist", address: "मेन रोड, लाजपत नगर IV", distanceKm: 1.1, timings: "00:00-23:59", tagHi: "24 घंटे खुला", tagEn: "Open 24 hours", lat: 28.5648, lng: 77.2462 },
  { id: "demo_hospital_1", demo: true, categoryId: "hospital", nameHi: "सिटी केयर क्लिनिक", nameEn: "City Care Clinic", address: "डबल स्टोरी, लाजपत नगर IV", distanceKm: 0.7, timings: "09:00-21:00", tagHi: "जनरल फ़िज़िशियन", tagEn: "General physician", lat: 28.5661, lng: 77.2459 },
  { id: "demo_hospital_2", demo: true, categoryId: "hospital", nameHi: "सेवा मल्टीस्पेशलिटी अस्पताल", nameEn: "Seva Multispeciality Hospital", address: "रिंग रोड, लाजपत नगर I", distanceKm: 1.8, timings: "00:00-23:59", tagHi: "इमरजेंसी 24x7", tagEn: "24x7 emergency", lat: 28.5729, lng: 77.2378 },
];

export function mapsSearchUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

/** Human size label from catalog value+unit, e.g. 1 + "kg" → "1 kg", 70 + "g" → "70 g". */
export function formatSize(value: number | null | undefined, unit: string | null | undefined): string {
  if (!value || !unit) return "";
  const u = unit.toLowerCase();
  const nice: Record<string, string> = { l: "L", ltr: "L", ml: "ml", kg: "kg", g: "g", pc: "पीस", pcs: "पीस" };
  return `${value} ${nice[u] ?? unit}`;
}

/**
 * Quantity label for a parsed list line. The parser fills `unit` from the catalog
 * item when the buyer didn't say one ("2 मैगी" → unit "g"), which made the UI show
 * "× 2 g". Only show the unit when the buyer actually wrote a number with a unit.
 */
export function formatQty(raw: string, quantity: number, unit: string | null): string {
  const saidUnit = /\d\s*(kg|किलो|kilo|g\b|gm|gram|ग्राम|l\b|ltr|liter|litre|लीटर|ml|एमएल|tin|टिन|डिब्बे|पेटी|बोरी)/i.test(raw);
  if (unit && saidUnit) return `${quantity} ${formatSize(1, unit).replace(/^1 /, "")}`;
  return `× ${quantity}`;
}

export function isMedicalShopCategory(category: string | null | undefined): boolean {
  const c = (category || "").toLowerCase();
  return c.includes("medical") || c.includes("pharmacy") || c.includes("chemist");
}

export function isMedicalCatalogCategory(category: string | null | undefined): boolean {
  const c = (category || "").toLowerCase();
  return c.includes("medical") || c.includes("pharmacy") || c.includes("health") || c.includes("medicine");
}

/**
 * Filters master catalog items to match the shop's category by default
 * (e.g., Medical shops only see Medical / Health & Hygiene items + their own stocked items),
 * while non-Medical shops don't see prescription Medical items unless `showAll` is enabled.
 */
export function filterCatalogForShopCategory<T extends { id: string; category?: string | null }>(
  items: T[],
  shopCategory: string | null | undefined,
  opts?: { showAll?: boolean; stockedItemIds?: Set<string> }
): T[] {
  if (opts?.showAll) return items;
  const stocked = opts?.stockedItemIds;
  if (isMedicalShopCategory(shopCategory)) {
    const filtered = items.filter((item) => isMedicalCatalogCategory(item.category) || stocked?.has(item.id));
    return filtered.length > 0 ? filtered : items;
  }
  return items.filter((item) => !isMedicalCatalogCategory(item.category) || (item.category || "").toLowerCase().includes("health") || stocked?.has(item.id));
}
