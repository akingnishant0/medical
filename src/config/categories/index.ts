import type { CategoryConfig, CategoryId } from "./types";
import { medicalConfig } from "./medical";
import { healthConfig } from "./health";
import { ambulanceConfig } from "./ambulance";
import { otherConfig } from "./other";

export * from "./types";

export const CATEGORY_REGISTRY: Record<CategoryId, CategoryConfig> = {
  medical: medicalConfig,
  health: healthConfig,
  ambulance: ambulanceConfig,
  other: otherConfig,
};

export const CATEGORY_LIST: CategoryConfig[] = Object.values(CATEGORY_REGISTRY);

// Precompute longest-first alias table for deterministic substring matching.
const SORTED_ALIASES: Array<{ alias: string; id: CategoryId }> = CATEGORY_LIST.flatMap((cfg) =>
  cfg.aliases.map((alias) => ({ alias: alias.toLowerCase(), id: cfg.id }))
).sort((a, b) => b.alias.length - a.alias.length);

/**
 * Resolves a category id or free-text category string to a canonical CategoryId.
 * Never throws; unknown values fall back to "other".
 */
export function resolveCategoryId(text?: string | null, shopName?: string | null): CategoryId {
  if (!text || typeof text !== "string") return "other";
  const lc = text.trim().toLowerCase();
  if (!lc) return "other";

  // Exact id match
  if (lc in CATEGORY_REGISTRY) {
    return lc as CategoryId;
  }

  // Exact alias match
  for (const cfg of CATEGORY_LIST) {
    if (cfg.aliases.includes(lc)) {
      return cfg.id;
    }
  }

  // Substring alias match (longest alias first)
  for (const entry of SORTED_ALIASES) {
    if (lc.includes(entry.alias)) {
      return entry.id;
    }
  }

  return "other";
}

export function getCategoryConfig(idOrText?: string | null, shopName?: string | null): CategoryConfig {
  const id = resolveCategoryId(idOrText, shopName);
  return CATEGORY_REGISTRY[id] || otherConfig;
}

/**
 * Categories that belong under Services / Emergency Services rather than the
 * retail "Shops" listing (`health` & `ambulance` -> Emergency Services).
 * Note: `medical` stays in BOTH retail Shops and Emergency Services.
 */
export const NON_RETAIL_SHOP_CATEGORY_IDS = new Set<CategoryId>([
  "health",
  "ambulance",
]);

export function isRetailShopCategory(categoryIdOrText?: string | null, shopName?: string | null): boolean {
  const id = resolveCategoryId(categoryIdOrText, shopName);
  return !NON_RETAIL_SHOP_CATEGORY_IDS.has(id);
}

export interface VendorCategoryOption {
  value: string;
  categoryId: CategoryId;
  emoji: string;
  labelHi: string;
  groupHi: string;
}

export const REGISTRY_VENDOR_CATEGORY_OPTIONS: VendorCategoryOption[] = [
  { value: "Medical", categoryId: "medical", emoji: "💊", labelHi: "मेडिकल / फ़ार्मेसी (Medical)", groupHi: "हेल्थ व इमरजेंसी" },
  { value: "Doctor / Clinic", categoryId: "health", emoji: "🩺", labelHi: "डॉक्टर / क्लिनिक (Clinic)", groupHi: "हेल्थ व इमरजेंसी" },
  { value: "Hospital / Nursing Home", categoryId: "health", emoji: "🏥", labelHi: "अस्पताल / नर्सिंग होम (Hospital)", groupHi: "हेल्थ व इमरजेंसी" },
  { value: "Ambulance", categoryId: "ambulance", emoji: "🚑", labelHi: "एम्बुलेंस सेवा (Ambulance)", groupHi: "हेल्थ व इमरजेंसी" },
  { value: "Other", categoryId: "other", emoji: "🏪", labelHi: "अन्य दुकान / व्यवसाय", groupHi: "धर्म व अन्य" },
];

/**
 * Removes category-configured privateFields from any object before sending in public API responses.
 */
/**
 * Patient and register data that must never leave the owner's dashboard, whatever the category
 * (OPD queue with names, phones, BP and medicines; prescriptions; H1 register).
 */
export const ALWAYS_PRIVATE_FIELDS = [
  "opdQueue",
  "patientRecords",
  "patientDetails",
  "patients",
  "prescriptions",
  "h1Register",
  "internalNotes",
] as const;

export function stripPrivateFields<T extends Record<string, unknown>>(
  categoryIdOrText: string | null | undefined,
  data: T | null | undefined
): T {
  if (!data || typeof data !== "object") return (data ?? {}) as T;
  const cfg = getCategoryConfig(categoryIdOrText);
  const blocked = new Set<string>([...ALWAYS_PRIVATE_FIELDS, ...cfg.privateFields]);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (!blocked.has(k)) {
      out[k] = v;
    }
  }
  return out as T;
}

/**
 * Scans any string or nested object/array for category-configured blockedWords.
 */
export function findBlockedWords(categoryIdOrText: string | null | undefined, value: unknown): string[] {
  const cfg = getCategoryConfig(categoryIdOrText);
  const blockedWords = cfg.compliance.blockedWords || [];
  if (!blockedWords.length) return [];

  const texts: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") {
      texts.push(v.toLowerCase());
    } else if (Array.isArray(v)) {
      for (const item of v) walk(item);
    } else if (v && typeof v === "object") {
      for (const val of Object.values(v)) walk(val);
    }
  };
  walk(value);

  const combined = texts.join(" ");
  return blockedWords.filter((w) => combined.includes(w.toLowerCase()));
}

/**
 * Sanitizes a shop's profile JSON for public API responses:
 * 1. Strips all category privateFields.
 * 2. Enforces category-specific public privacy rules (doctor directory flag).
 */
export function sanitizePublicProfile(
  categoryIdOrText: string | null | undefined,
  rawProfile: Record<string, unknown> | null | undefined,
  verifiedDocTypes: string[] = [],
  flags: Record<string, boolean> = {}
): Record<string, unknown> {
  const cfg = getCategoryConfig(categoryIdOrText);
  const clean = stripPrivateFields(cfg.id, rawProfile || {});
  void verifiedDocTypes;

  if (cfg.id === "health" && !flags.FEATURE_DOCTOR_DIRECTORY) {
    delete clean.doctors;
  }

  return clean;
}
