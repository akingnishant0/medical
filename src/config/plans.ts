import { CATEGORY_REGISTRY, type CategoryId, type ModuleId } from "@/config/categories";
import type { PilotFeatureFlags } from "@/lib/features";
import type { PlanOverrideRecord, Shop, ShopPlanRecord } from "@/lib/types";

export interface CategoryPlanConfig {
  id: string;
  nameHi: string;
  monthlyInr: number | null;
  yearlyInr: number | null;
  gstMode: "exclusive";
  limits: Record<string, number>;
  modules: ModuleId[];
  /** Plan includes shop API & WhatsApp Cloud API (Part 8) */
  includesApiAndWhatsapp?: boolean;
  active: boolean;
}

const STANDARD_99_PLAN = (modules: ModuleId[]): CategoryPlanConfig[] => [
  {
    id: "standard",
    nameHi: "स्टैंडर्ड प्लान",
    monthlyInr: 99,
    yearlyInr: 990, // 10 x monthly
    gstMode: "exclusive",
    limits: { branches: 1, staff: 5 },
    modules,
    includesApiAndWhatsapp: true,
    active: true,
  },
];

const HEALTH_PLANS: CategoryPlanConfig[] = [
  {
    id: "clinic_basic",
    nameHi: "क्लिनिक बेसिक",
    monthlyInr: 199,
    yearlyInr: 1990,
    gstMode: "exclusive",
    limits: { doctors: 2, staff: 5 },
    modules: ["aaj", "appointments", "bookings", "opd_doctors", "facilities_beds", "inquiries"],
    includesApiAndWhatsapp: true,
    active: true,
  },
  {
    id: "clinic_standard",
    nameHi: "क्लिनिक स्टैंडर्ड",
    monthlyInr: 349,
    yearlyInr: 3490,
    gstMode: "exclusive",
    limits: { doctors: 5, staff: 15 },
    modules: ["aaj", "appointments", "bookings", "opd_doctors", "facilities_beds", "emergency", "inquiries"],
    includesApiAndWhatsapp: true,
    active: true,
  },
  {
    id: "clinic_pro",
    nameHi: "क्लिनिक प्रो",
    monthlyInr: 549,
    yearlyInr: 5490,
    gstMode: "exclusive",
    limits: { doctors: 10, staff: 30 },
    modules: ["aaj", "appointments", "bookings", "opd_doctors", "facilities_beds", "emergency", "inquiries"],
    includesApiAndWhatsapp: true,
    active: true,
  },
];

export const CATEGORY_PLANS: Partial<Record<CategoryId, CategoryPlanConfig[]>> = {
  health: HEALTH_PLANS,
};

/** Modules every category's one ₹99 plan includes: all of that category's own modules. */
function standardModulesFor(categoryId: string): ModuleId[] {
  const cfg = CATEGORY_REGISTRY[categoryId as CategoryId] || CATEGORY_REGISTRY.other;
  return [...cfg.dashboard.modules];
}

/**
 * Merges admin overrides (plan_override) onto the defaults above.
 * Only the fields an override sets change; everything else stays as in code.
 */
export function applyPlanOverrides(
  categoryId: string,
  plans: CategoryPlanConfig[],
  overrides: PlanOverrideRecord[] | undefined
): CategoryPlanConfig[] {
  if (!overrides || overrides.length === 0) return plans;
  return plans.map((p) => {
    const o = overrides.find((x) => x.categoryId === categoryId && x.planId === p.id);
    if (!o) return p;
    return {
      ...p,
      monthlyInr: o.monthlyInr,
      yearlyInr: o.yearlyInr,
      active: o.active,
      modules: o.modules ? (o.modules as ModuleId[]) : p.modules,
    };
  });
}

export function getPlansForCategory(
  categoryId: string,
  opts?: { includeInactive?: boolean; overrides?: PlanOverrideRecord[] }
): CategoryPlanConfig[] {
  const specific = CATEGORY_PLANS[categoryId as CategoryId];
  const defaults = specific || STANDARD_99_PLAN(standardModulesFor(categoryId));
  const list = applyPlanOverrides(categoryId, defaults, opts?.overrides);
  return opts?.includeInactive ? list : list.filter((p) => p.active);
}

export function formatPlanPriceHi(plan: CategoryPlanConfig, period: "monthly" | "yearly" = "monthly"): string {
  const amt = period === "yearly" ? plan.yearlyInr : plan.monthlyInr;
  if (amt === null) return "जल्द आ रहा है";
  return `₹${amt}/${period === "yearly" ? "वर्ष" : "माह"} • GST अलग`;
}

const GATED_HEALTH_MODULES = new Set<ModuleId>(["appointments", "opd_doctors", "facilities_beds", "emergency"]);

export function canUseModule(params: {
  shop: Pick<Shop, "categoryId" | "planStatus" | "paidUntil">;
  moduleId: ModuleId;
  flags: Partial<PilotFeatureFlags>;
  activePlan?: ShopPlanRecord | null;
  nowMs?: number;
}): {
  allowed: boolean;
  locked: boolean;
  readOnly: boolean;
  requiredPlans: CategoryPlanConfig[];
} {
  const { shop, moduleId, flags, activePlan, nowMs = Date.now() } = params;
  if (!flags.FEATURE_PAID_PLANS) {
    return { allowed: true, locked: false, readOnly: false, requiredPlans: [] };
  }

  const catId = shop.categoryId || "other";
  const needsClinicPlan = catId === "health" && GATED_HEALTH_MODULES.has(moduleId);

  if (!needsClinicPlan) {
    return { allowed: true, locked: false, readOnly: false, requiredPlans: [] };
  }

  const requiredPlans = getPlansForCategory(catId, { includeInactive: false });

  if (activePlan && activePlan.status === "active") {
    const expMs = activePlan.paidUntil ? new Date(activePlan.paidUntil).getTime() : 0;
    if (expMs > nowMs) {
      return { allowed: true, locked: false, readOnly: false, requiredPlans };
    }
    return { allowed: true, locked: false, readOnly: true, requiredPlans };
  }

  if (activePlan && activePlan.status === "expired") {
    return { allowed: true, locked: false, readOnly: true, requiredPlans };
  }

  // Fallback to shop.planStatus === 'expired' if paid_until passed
  if (shop.planStatus === "expired") {
    return { allowed: true, locked: false, readOnly: true, requiredPlans };
  }

  return { allowed: false, locked: true, readOnly: false, requiredPlans };
}
