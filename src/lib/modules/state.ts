import type { CategoryConfig, ModuleId } from "@/config/categories";
import { canUseModule, type CategoryPlanConfig } from "@/config/plans";
import type { FeatureFlagKey, PilotFeatureFlags } from "@/lib/features";
import type { Shop, ShopModuleStateRecord, ShopPlanRecord } from "@/lib/types";

/**
 * Feature flag behind each module. Kept free of React imports so server
 * routes can use it; a test checks it matches MODULE_REGISTRY.
 */
export const MODULE_FEATURE_FLAGS: Partial<Record<ModuleId, FeatureFlagKey>> = {
  shop_api: "FEATURE_SHOP_API",
  whatsapp_api: "FEATURE_WHATSAPP_API",
};

/** Modules a shop can never switch off: the dashboard needs them to work. */
export const CORE_MODULES: ReadonlySet<ModuleId> = new Set<ModuleId>([
  "aaj",
  "profile",
  "timings",
  "documents",
  "qr_page",
  "plan",
  "settings",
  "module_hub",
]);

/** Integrations an owner-admin can disable per shop (stored in shop_module_state). */
export const INTEGRATION_MODULES = ["shop_api", "whatsapp_api"] as const satisfies readonly ModuleId[];

export type ModuleStatus = "on" | "off" | "locked";
export type ModuleStatusReason = "default" | "plan" | "flag" | "shop" | "admin";

export interface ResolvedModuleState {
  moduleId: ModuleId;
  status: ModuleStatus;
  reason: ModuleStatusReason;
  /** Whether the shop owner may switch this module on/off from the hub. */
  shopCanToggle: boolean;
  adminReason?: string | null;
}

/** Flag that must be on for this module in this category (null = no flag). */
export function moduleFlagFor(moduleId: ModuleId, category: CategoryConfig): FeatureFlagKey | null {
  if (moduleId === "bookings" && category.bookingSpec) return category.bookingSpec.flag;
  if (moduleId === "appointments") return "FEATURE_HEALTH_APPOINTMENTS";
  return MODULE_FEATURE_FLAGS[moduleId] || null;
}

/**
 * The modules a category's hub lists: exactly that category's own modules
 * from its config, plus the shared ones every dashboard gets (API,
 * WhatsApp), the same way getVisibleModulesForCategory adds them.
 */
export function hubModuleIdsForCategory(category: CategoryConfig): ModuleId[] {
  const ids: ModuleId[] = [...category.dashboard.modules];
  for (const shared of INTEGRATION_MODULES) if (!ids.includes(shared)) ids.push(shared);
  return ids.filter((id) => id !== "module_hub");
}

export function resolveModuleState(params: {
  moduleId: ModuleId;
  category: CategoryConfig;
  flags: Partial<PilotFeatureFlags>;
  shop: Pick<Shop, "categoryId" | "planStatus" | "paidUntil">;
  activePlan?: ShopPlanRecord | null;
  /** Effective plan config (defaults + overrides) for activePlan.planId, if any. */
  activePlanConfig?: CategoryPlanConfig | null;
  states: ShopModuleStateRecord[];
  nowMs?: number;
}): ResolvedModuleState {
  const { moduleId, category, flags, states } = params;
  const row = states.find((s) => s.moduleId === moduleId);
  const isCore = CORE_MODULES.has(moduleId);

  if (row && row.setBy === "admin" && !row.enabled) {
    return { moduleId, status: "off", reason: "admin", shopCanToggle: false, adminReason: row.reason ?? null };
  }

  const flag = moduleFlagFor(moduleId, category);
  if (flag && !flags[flag]) {
    return { moduleId, status: "off", reason: "flag", shopCanToggle: false };
  }

  const gate = canUseModule({
    shop: params.shop,
    moduleId,
    flags,
    activePlan: params.activePlan,
    nowMs: params.nowMs,
  });
  const planExcludes =
    Boolean(flags.FEATURE_PAID_PLANS) &&
    gate.requiredPlans.length > 0 &&
    Boolean(params.activePlanConfig) &&
    !params.activePlanConfig!.modules.includes(moduleId);
  if (gate.locked || planExcludes) {
    return { moduleId, status: "locked", reason: "plan", shopCanToggle: false };
  }

  if (!isCore && row && !row.enabled) {
    return { moduleId, status: "off", reason: "shop", shopCanToggle: true };
  }
  return { moduleId, status: "on", reason: row ? "shop" : "default", shopCanToggle: !isCore };
}

/**
 * Decides whether a shop owner's on/off request is allowed.
 * An admin switch-off can only be lifted by an admin.
 */
export function canShopSetModule(params: {
  moduleId: ModuleId;
  category: CategoryConfig;
  states: ShopModuleStateRecord[];
}): { ok: true } | { ok: false; status: number; error: string } {
  const { moduleId, category, states } = params;
  if (!hubModuleIdsForCategory(category).includes(moduleId)) {
    return { ok: false, status: 400, error: "यह मॉड्यूल आपकी कैटेगरी में नहीं है।" };
  }
  if (CORE_MODULES.has(moduleId)) {
    return { ok: false, status: 400, error: "यह ज़रूरी मॉड्यूल बंद नहीं हो सकता।" };
  }
  const row = states.find((s) => s.moduleId === moduleId);
  if (row && row.setBy === "admin" && !row.enabled) {
    return {
      ok: false,
      status: 403,
      error: "यह मॉड्यूल एडमिन ने बंद किया है। चालू करवाने के लिए सपोर्ट से बात करें।",
    };
  }
  return { ok: true };
}

export const MODULE_STATUS_LABEL_HI: Record<ModuleStatus, string> = {
  on: "चालू",
  off: "बंद",
  locked: "🔒 प्लान से चालू करें",
};

export const MODULE_REASON_LABEL_HI: Record<ModuleStatusReason, string> = {
  default: "शुरू से चालू",
  plan: "प्लान",
  flag: "फ़ीचर फ़्लैग (Vercel)",
  shop: "दुकान की सेटिंग",
  admin: "एडमिन",
};
