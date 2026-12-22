import { desc, eq } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { shop, shopPlan } from "@/db/schema";
import { getStore, saveStore } from "@/lib/store";
import { getPlansForCategory, type CategoryPlanConfig } from "@/config/plans";
import {
  extendShopPlanByAdmin,
  getEffectiveShopPlan,
  listShopPlans,
  submitShopPlanUtr,
  suspendShopPlanByAdmin,
  verifyShopPlanUtr,
} from "@/lib/plans/service";
import type { ShopPlanRecord } from "@/lib/types";

function mapDbPlan(row: typeof shopPlan.$inferSelect): ShopPlanRecord {
  return {
    id: row.id,
    shopId: row.shopId,
    planId: row.planId,
    period: row.period === "yearly" ? "yearly" : "monthly",
    amountInr: row.amountInr,
    status: row.status as ShopPlanRecord["status"],
    utr: row.utr || null,
    paidUntil: row.paidUntil ? row.paidUntil.toISOString() : null,
    verifiedBy: row.verifiedBy || null,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    adminReason: row.adminReason || null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listShopPlansRepo(shopId: string): Promise<ShopPlanRecord[]> {
  if (getDataBackend() === "json") {
    return listShopPlans(getStore(), shopId);
  }
  const db = getDb();
  const rows = await db
    .select()
    .from(shopPlan)
    .where(eq(shopPlan.shopId, shopId))
    .orderBy(desc(shopPlan.createdAt));
  return rows.map(mapDbPlan);
}

export async function getEffectiveShopPlanRepo(
  shopId: string,
  nowMs = Date.now()
): Promise<ShopPlanRecord | null> {
  if (getDataBackend() === "json") {
    return getEffectiveShopPlan(getStore(), shopId, nowMs);
  }
  const list = await listShopPlansRepo(shopId);
  const active = list.find((p) => p.status === "active");
  if (active) {
    if (active.paidUntil && new Date(active.paidUntil).getTime() <= nowMs) {
      active.status = "expired";
    }
    return active;
  }
  return list[0] || null;
}

export async function listAllShopPlansForAdminRepo(): Promise<
  Array<ShopPlanRecord & { shopName: string }>
> {
  if (getDataBackend() === "json") {
    const state = getStore();
    const shopMap = new Map(state.shops.map((s) => [s.id, s.name]));
    return (state.shopPlans || [])
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => ({ ...p, shopName: shopMap.get(p.shopId) || p.shopId }));
  }
  const db = getDb();
  const rows = await db
    .select({
      plan: shopPlan,
      shopName: shop.name,
    })
    .from(shopPlan)
    .leftJoin(shop, eq(shopPlan.shopId, shop.id))
    .orderBy(desc(shopPlan.createdAt));
  return rows.map((r) => ({
    ...mapDbPlan(r.plan),
    shopName: r.shopName || r.plan.shopId,
  }));
}

export async function submitShopPlanUtrRepo(params: {
  shopId: string;
  categoryId: string;
  planId: string;
  period: "monthly" | "yearly";
  utr: string;
  /** Effective plans (code defaults + admin overrides); falls back to code defaults. */
  plans?: CategoryPlanConfig[];
}): Promise<{ ok: true; record: ShopPlanRecord } | { ok: false; status: number; error: string }> {
  if (getDataBackend() === "json") {
    const state = getStore();
    const res = submitShopPlanUtr(state, params);
    if (res.ok) saveStore(state);
    return res;
  }

  const utrClean = params.utr.trim();
  if (!/^\d{12}$/.test(utrClean)) {
    return { ok: false, status: 400, error: "कृपया 12 अंकों का मान्य UTR नंबर दर्ज करें।" };
  }

  const available = (params.plans || getPlansForCategory(params.categoryId)).filter((p) => p.active);
  const plan = available.find((p) => p.id === params.planId);
  if (!plan) {
    return { ok: false, status: 400, error: "यह प्लान अभी उपलब्ध या सक्रिय नहीं है।" };
  }

  const amountInr = params.period === "yearly" ? plan.yearlyInr : plan.monthlyInr;
  if (amountInr === null) {
    return { ok: false, status: 400, error: "इस प्लान की कीमत अभी तय नहीं है।" };
  }

  const db = getDb();
  const existing = await db
    .select({ id: shopPlan.id })
    .from(shopPlan)
    .where(eq(shopPlan.utr, utrClean))
    .limit(1);
  if (existing.length > 0) {
    return { ok: false, status: 409, error: "यह UTR नंबर पहले ही उपयोग हो चुका है।" };
  }

  const [inserted] = await db
    .insert(shopPlan)
    .values({
      shopId: params.shopId,
      planId: plan.id,
      period: params.period,
      amountInr,
      status: "payment_submitted",
      utr: utrClean,
      paidUntil: null,
      verifiedBy: null,
      verifiedAt: null,
    })
    .returning();

  return { ok: true, record: mapDbPlan(inserted) };
}

export async function verifyShopPlanUtrRepo(params: {
  planRecordId: string;
  decision: "approve" | "reject";
  adminId: string;
  reason?: string | null;
  nowMs?: number;
}): Promise<{ ok: true; record: ShopPlanRecord } | { ok: false; error: string }> {
  if (getDataBackend() === "json") {
    const state = getStore();
    const res = verifyShopPlanUtr(state, params);
    if (res.ok) saveStore(state);
    return res;
  }

  const db = getDb();
  const [rec] = await db
    .select()
    .from(shopPlan)
    .where(eq(shopPlan.id, params.planRecordId))
    .limit(1);
  if (!rec) {
    return { ok: false, error: "प्लान भुगतान रिकॉर्ड नहीं मिला।" };
  }

  const now = new Date(params.nowMs || Date.now());
  if (params.decision === "reject") {
    const [updated] = await db
      .update(shopPlan)
      .set({
        status: "rejected",
        verifiedBy: params.adminId,
        verifiedAt: now,
        adminReason: params.reason?.trim() || null,
      })
      .where(eq(shopPlan.id, rec.id))
      .returning();
    return { ok: true, record: mapDbPlan(updated) };
  }

  const end = new Date(now);
  if (rec.period === "yearly") {
    end.setFullYear(end.getFullYear() + 1);
  } else {
    end.setMonth(end.getMonth() + 1);
  }

  const [updated] = await db
    .update(shopPlan)
    .set({
      status: "active",
      paidUntil: end,
      verifiedBy: params.adminId,
      verifiedAt: now,
    })
    .where(eq(shopPlan.id, rec.id))
    .returning();

  await db
    .update(shop)
    .set({
      planStatus: "active",
      paidUntil: end.toISOString(),
    })
    .where(eq(shop.id, rec.shopId));

  return { ok: true, record: mapDbPlan(updated) };
}

/** Owner extends a shop's plan by hand; amount_inr of paid periods never changes. */
export async function extendShopPlanByAdminRepo(params: {
  shopId: string;
  days: number;
  adminId: string;
  reason: string;
  nowMs?: number;
}): Promise<{ ok: true; record: ShopPlanRecord; oldPaidUntil: string | null } | { ok: false; error: string }> {
  if (getDataBackend() === "json") {
    const state = getStore();
    const res = extendShopPlanByAdmin(state, params);
    if (res.ok) saveStore(state);
    return res;
  }
  if (!Number.isInteger(params.days) || params.days < 1 || params.days > 366) {
    return { ok: false, error: "1 से 366 दिन तक ही बढ़ा सकते हैं।" };
  }
  const list = await listShopPlansRepo(params.shopId);
  const rec =
    list.find((p) => p.status === "active") ||
    list.find((p) => p.status === "expired" || p.status === "suspended");
  if (!rec) return { ok: false, error: "इस दुकान का कोई चालू या पुराना प्लान नहीं मिला।" };
  const nowMs = params.nowMs ?? Date.now();
  const oldPaidUntil = rec.paidUntil || null;
  const base = Math.max(nowMs, oldPaidUntil ? new Date(oldPaidUntil).getTime() : 0);
  const end = new Date(base + params.days * 86_400_000);
  const db = getDb();
  const [updated] = await db
    .update(shopPlan)
    .set({ status: "active", paidUntil: end, adminReason: params.reason })
    .where(eq(shopPlan.id, rec.id))
    .returning();
  await db.update(shop).set({ planStatus: "active", paidUntil: end.toISOString().slice(0, 10) }).where(eq(shop.id, params.shopId));
  return { ok: true, record: mapDbPlan(updated), oldPaidUntil };
}

/** Owner suspends a shop's active plan by hand, with a reason. */
export async function suspendShopPlanByAdminRepo(params: {
  shopId: string;
  adminId: string;
  reason: string;
}): Promise<{ ok: true; record: ShopPlanRecord } | { ok: false; error: string }> {
  if (getDataBackend() === "json") {
    const state = getStore();
    const res = suspendShopPlanByAdmin(state, params);
    if (res.ok) saveStore(state);
    return res;
  }
  const rec = (await listShopPlansRepo(params.shopId)).find((p) => p.status === "active");
  if (!rec) return { ok: false, error: "इस दुकान का कोई चालू प्लान नहीं है।" };
  const db = getDb();
  const [updated] = await db
    .update(shopPlan)
    .set({ status: "suspended", adminReason: params.reason })
    .where(eq(shopPlan.id, rec.id))
    .returning();
  await db.update(shop).set({ planStatus: "expired" }).where(eq(shop.id, params.shopId));
  return { ok: true, record: mapDbPlan(updated) };
}
