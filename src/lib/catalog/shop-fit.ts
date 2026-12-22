/**
 * Which master-catalog items a shop sees, by the shop's category.
 *
 * The master catalog mixes sources (Open Food Facts groceries, medicine lists, ...).
 * A medical shop must never be offered Maggi, and a kirana shop must not be offered
 * prescription medicines. Each catalog item falls into one group by its own
 * `category` text (and schedule), and each shop category allows only its groups.
 */

export type CatalogGroup =
  | "medicine"
  | "food_grocery"
  | "personal_care"
  | "hardware"
  | "fashion"
  | "fuel_auto";

export interface CatalogFitItem {
  category: string;
  scheduleType?: string | null;
}

const GROUP_WORDS: Array<[Exclude<CatalogGroup, "food_grocery">, string[]]> = [
  [
    "medicine",
    [
      "medicine", "medicines", "medical", "pharma", "pharmacy", "drug", "otc",
      "tablet", "capsule", "syrup", "injection", "ointment", "surgical",
      "health care", "healthcare", "ayurved", "homeopath", "unani", "generic",
      "jan aushadhi", "दवा", "दवाई", "औषधि",
    ],
  ],
  [
    "hardware",
    ["hardware", "tools", "tool", "paint", "plumbing", "electrical", "sanitary", "cement", "pipe", "fastener"],
  ],
  [
    "fashion",
    ["fashion", "clothing", "apparel", "garment", "footwear", "jewellery", "jewelry", "accessories"],
  ],
  [
    "fuel_auto",
    ["fuel", "lubricant", "engine oil", "motor oil", "coolant", "automotive", "auto parts"],
  ],
  [
    "personal_care",
    ["personal care", "cosmetic", "beauty", "skin care", "hair care", "toiletries", "salon"],
  ],
];

/** The group a catalog item belongs to. Unknown categories count as food/grocery. */
export function catalogGroupOf(item: CatalogFitItem): CatalogGroup {
  const schedule = (item.scheduleType || "none").toUpperCase();
  if (schedule === "H" || schedule === "H1" || schedule === "X") return "medicine";
  const cat = (item.category || "").toLowerCase();
  for (const [group, words] of GROUP_WORDS) {
    if (words.some((w) => cat.includes(w))) return group;
  }
  return "food_grocery";
}

/**
 * Catalog groups each shop category may see. A category not listed here
 * (services, school, gym, mandir, property, ambulance ...) sells no catalog stock.
 * `null` means every group (the catch-all "other" category).
 */
const SHOP_CATALOG_GROUPS: Record<string, CatalogGroup[] | null> = {
  kirana: ["food_grocery", "personal_care"],
  fresh: ["food_grocery"],
  restaurant: ["food_grocery"],
  medical: ["medicine"],
  health: ["medicine"],
  hardware: ["hardware"],
  fashion_jewellery: ["fashion"],
  salon: ["personal_care"],
  petrol_pump: ["fuel_auto"],
  other: null,
};

export function catalogGroupsForShop(shopCategoryId: string | null | undefined): CatalogGroup[] | null {
  const id = (shopCategoryId || "other").trim();
  if (id in SHOP_CATALOG_GROUPS) return SHOP_CATALOG_GROUPS[id];
  return [];
}

export function filterCatalogForShop<T extends CatalogFitItem>(
  shopCategoryId: string | null | undefined,
  items: T[]
): T[] {
  const groups = catalogGroupsForShop(shopCategoryId);
  if (groups === null) return items;
  if (groups.length === 0) return [];
  return items.filter((item) => groups.includes(catalogGroupOf(item)));
}

/**
 * Catalog for one shop: items of its own groups, plus any item already in its stock
 * (so names of existing stock never go missing).
 */
export function catalogForShop<T extends CatalogFitItem & { id: string }>(
  shopCategoryId: string | null | undefined,
  items: T[],
  stockCatalogIds: Iterable<string> = []
): T[] {
  const allowed = new Set(filterCatalogForShop(shopCategoryId, items).map((i) => i.id));
  for (const id of stockCatalogIds) allowed.add(id);
  return items.filter((i) => allowed.has(i.id));
}
