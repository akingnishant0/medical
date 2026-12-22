import { getCategoryConfig } from "@/config/categories";
import { getFeatureFlags } from "@/lib/features";
import { getPlans } from "@/lib/plans/overrides";
import { getEffectiveShopPlanRepo } from "@/lib/repo/plans";
import { listShopModuleStatesRepo } from "@/lib/repo/controls";
import type { Shop } from "@/lib/types";
import { hubModuleIdsForCategory, resolveModuleState, type ResolvedModuleState } from "./state";

/** Server-side: every hub module of a shop's category with its status and reason. */
export async function resolveShopModules(shop: Shop): Promise<{
  categoryId: string;
  modules: ResolvedModuleState[];
}> {
  const category = getCategoryConfig(shop.categoryId || shop.category, shop.name);
  const flags = getFeatureFlags();
  const [states, plans, activePlan] = await Promise.all([
    listShopModuleStatesRepo(shop.id),
    getPlans(category.id, { includeInactive: true }),
    getEffectiveShopPlanRepo(shop.id),
  ]);
  const activePlanConfig =
    activePlan && activePlan.status === "active" ? plans.find((p) => p.id === activePlan.planId) || null : null;

  return {
    categoryId: category.id,
    modules: hubModuleIdsForCategory(category).map((moduleId) =>
      resolveModuleState({
        moduleId,
        category,
        flags,
        shop,
        activePlan,
        activePlanConfig,
        states,
      })
    ),
  };
}
