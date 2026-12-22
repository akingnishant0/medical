import { getPlansForCategory, type CategoryPlanConfig } from "@/config/plans";
import { listPlanOverridesRepo } from "@/lib/repo/controls";
import type { PlanOverrideRecord } from "@/lib/types";

/**
 * getPlans() = src/config/plans.ts defaults merged with admin overrides.
 * Overrides are cached in memory for a short time and the cache is cleared
 * whenever an admin saves a change (invalidatePlanOverrideCache).
 * On serverless, other instances pick up a change within CACHE_TTL_MS.
 */
const CACHE_TTL_MS = 60_000;
let cache: { at: number; rows: PlanOverrideRecord[] } | null = null;

export async function getPlanOverrides(nowMs = Date.now()): Promise<PlanOverrideRecord[]> {
  if (cache && nowMs - cache.at < CACHE_TTL_MS) return cache.rows;
  try {
    const rows = await listPlanOverridesRepo();
    cache = { at: nowMs, rows };
    return rows;
  } catch {
    // If the table is missing (migration not run yet), fall back to code defaults.
    return cache?.rows || [];
  }
}

export function invalidatePlanOverrideCache() {
  cache = null;
}

export async function getPlans(
  categoryId: string,
  opts?: { includeInactive?: boolean }
): Promise<CategoryPlanConfig[]> {
  const overrides = await getPlanOverrides();
  return getPlansForCategory(categoryId, { includeInactive: opts?.includeInactive, overrides });
}
