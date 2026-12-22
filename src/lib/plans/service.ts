import { makeId } from "@/lib/store";
import { getPlansForCategory, type CategoryPlanConfig } from "@/config/plans";
import type { DatabaseState, ShopPlanRecord } from "@/lib/types";

export function listShopPlans(state: DatabaseState, shopId: string): ShopPlanRecord[] {
  return (state.shopPlans || [])
    .filter((p) => p.shopId === shopId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getEffectiveShopPlan(
  state: DatabaseState,
  shopId: string,
  nowMs = Date.now()
): ShopPlanRecord | null {
  const list = listShopPlans(state, shopId);
  const active = list.find((p) => p.status === "active");
  if (active) {
    if (active.paidUntil && new Date(active.paidUntil).getTime() <= nowMs) {
      active.status = "expired";
    }
    return active;
  }
  return list[0] || null;
}

export function submitShopPlanUtr(
  state: DatabaseState,
  params: {
    shopId: string;
    categoryId: string;
    planId: string;
    period: "monthly" | "yearly";
    utr: string;
    /** Effective plans (defaults + admin overrides). Falls back to code defaults. */
    plans?: CategoryPlanConfig[];
  }
): { ok: true; record: ShopPlanRecord } | { ok: false; status: number; error: string } {
  const utrClean = params.utr.trim();
  if (!/^\d{12}$/.test(utrClean)) {
    return {
      ok: false,
      status: 400,
      error: "कृपया 12 अंकों का मान्य UTR नंबर दर्ज करें।",
    };
  }

  const dup = (state.shopPlans || []).some((p) => p.utr === utrClean);
  if (dup) {
    return {
      ok: false,
      status: 409,
      error: "यह UTR नंबर पहले ही उपयोग हो चुका है।",
    };
  }

  const available = (params.plans || getPlansForCategory(params.categoryId)).filter((p) => p.active);
  const plan = available.find((p) => p.id === params.planId);
  if (!plan) {
    return {
      ok: false,
      status: 400,
      error: "यह प्लान अभी उपलब्ध या सक्रिय नहीं है।",
    };
  }

  const amountInr = params.period === "yearly" ? plan.yearlyInr : plan.monthlyInr;
  if (amountInr === null) {
    return {
      ok: false,
      status: 400,
      error: "इस प्लान की कीमत अभी तय नहीं है।",
    };
  }

  if (!state.shopPlans) state.shopPlans = [];
  const record: ShopPlanRecord = {
    id: makeId("splan"),
    shopId: params.shopId,
    planId: plan.id,
    period: params.period,
    amountInr,
    status: "payment_submitted",
    utr: utrClean,
    paidUntil: null,
    verifiedBy: null,
    verifiedAt: null,
    createdAt: new Date().toISOString(),
  };
  state.shopPlans.push(record);
  return { ok: true, record };
}

export function verifyShopPlanUtr(
  state: DatabaseState,
  params: {
    planRecordId: string;
    decision: "approve" | "reject";
    adminId: string;
    reason?: string | null;
    nowMs?: number;
  }
): { ok: true; record: ShopPlanRecord } | { ok: false; error: string } {
  const rec = (state.shopPlans || []).find((p) => p.id === params.planRecordId);
  if (!rec) return { ok: false, error: "प्लान भुगतान रिकॉर्ड नहीं मिला।" };

  const now = new Date(params.nowMs || Date.now());
  rec.verifiedBy = params.adminId;
  rec.verifiedAt = now.toISOString();

  if (params.decision === "reject") {
    rec.status = "rejected";
    rec.adminReason = params.reason?.trim() || null;
    return { ok: true, record: rec };
  }

  const end = new Date(now);
  if (rec.period === "yearly") {
    end.setFullYear(end.getFullYear() + 1);
  } else {
    end.setMonth(end.getMonth() + 1);
  }
  rec.status = "active";
  rec.paidUntil = end.toISOString();

  const shop = state.shops.find((s) => s.id === rec.shopId);
  if (shop) {
    shop.planStatus = "active";
    shop.paidUntil = rec.paidUntil;
  }

  return { ok: true, record: rec };
}

/**
 * Owner extends a shop's current plan by hand. The amount already paid
 * (amountInr) never changes; only the end date moves.
 */
export function extendShopPlanByAdmin(
  state: DatabaseState,
  params: { shopId: string; days: number; adminId: string; reason: string; nowMs?: number }
):
  | { ok: true; record: ShopPlanRecord; oldPaidUntil: string | null }
  | { ok: false; error: string } {
  if (!Number.isInteger(params.days) || params.days < 1 || params.days > 366) {
    return { ok: false, error: "1 से 366 दिन तक ही बढ़ा सकते हैं।" };
  }
  const list = listShopPlans(state, params.shopId);
  const rec =
    list.find((p) => p.status === "active") ||
    list.find((p) => p.status === "expired" || p.status === "suspended");
  if (!rec) return { ok: false, error: "इस दुकान का कोई चालू या पुराना प्लान नहीं मिला।" };
  const nowMs = params.nowMs ?? Date.now();
  const oldPaidUntil = rec.paidUntil || null;
  const base = Math.max(nowMs, oldPaidUntil ? new Date(oldPaidUntil).getTime() : 0);
  const end = new Date(base + params.days * 86_400_000);
  rec.paidUntil = end.toISOString();
  rec.status = "active";
  rec.adminReason = params.reason;
  const shop = state.shops.find((s) => s.id === params.shopId);
  if (shop) {
    shop.planStatus = "active";
    shop.paidUntil = rec.paidUntil;
  }
  return { ok: true, record: rec, oldPaidUntil };
}

/** Owner suspends a shop's active plan by hand, with a reason. */
export function suspendShopPlanByAdmin(
  state: DatabaseState,
  params: { shopId: string; adminId: string; reason: string }
): { ok: true; record: ShopPlanRecord } | { ok: false; error: string } {
  const rec = listShopPlans(state, params.shopId).find((p) => p.status === "active");
  if (!rec) return { ok: false, error: "इस दुकान का कोई चालू प्लान नहीं है।" };
  rec.status = "suspended";
  rec.adminReason = params.reason;
  const shop = state.shops.find((s) => s.id === params.shopId);
  if (shop) shop.planStatus = "expired";
  return { ok: true, record: rec };
}
