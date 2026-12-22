import { desc, eq, gte } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { planOverride, shopBooking, shopInquiry, shopModuleState, shopReview } from "@/db/schema";
import { getStore, saveStore } from "@/lib/store";
import type { PlanOverrideRecord, ShopModuleStateRecord, ShopReview } from "@/lib/types";

/* ------------------------------ plan_override ------------------------------ */

export async function listPlanOverridesRepo(): Promise<PlanOverrideRecord[]> {
  if (getDataBackend() === "supabase") {
    const rows = await getDb().select().from(planOverride);
    return rows.map((r) => ({
      categoryId: r.categoryId,
      planId: r.planId,
      monthlyInr: r.monthlyInr ?? null,
      yearlyInr: r.yearlyInr ?? null,
      active: r.active,
      modules: (r.modules as string[] | null) ?? null,
      updatedBy: r.updatedBy,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }
  return [...(getStore().planOverrides || [])];
}

export async function upsertPlanOverrideRepo(rec: PlanOverrideRecord): Promise<PlanOverrideRecord> {
  if (getDataBackend() === "supabase") {
    const values = {
      categoryId: rec.categoryId,
      planId: rec.planId,
      monthlyInr: rec.monthlyInr,
      yearlyInr: rec.yearlyInr,
      active: rec.active,
      modules: rec.modules,
      updatedBy: rec.updatedBy,
      updatedAt: new Date(rec.updatedAt),
    };
    await getDb()
      .insert(planOverride)
      .values(values)
      .onConflictDoUpdate({ target: [planOverride.categoryId, planOverride.planId], set: values });
    return rec;
  }
  const state = getStore();
  state.planOverrides = (state.planOverrides || []).filter(
    (o) => !(o.categoryId === rec.categoryId && o.planId === rec.planId)
  );
  state.planOverrides.push(rec);
  saveStore(state);
  return rec;
}

/* ---------------------------- shop_module_state ---------------------------- */

export async function listShopModuleStatesRepo(shopId?: string): Promise<ShopModuleStateRecord[]> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const rows = shopId
      ? await db.select().from(shopModuleState).where(eq(shopModuleState.shopId, shopId))
      : await db.select().from(shopModuleState);
    return rows.map((r) => ({
      shopId: r.shopId,
      moduleId: r.moduleId,
      enabled: r.enabled,
      setBy: r.setBy === "admin" ? "admin" : "shop",
      reason: r.reason,
      changedBy: r.changedBy,
      changedAt: r.changedAt.toISOString(),
    }));
  }
  const all = getStore().shopModuleStates || [];
  return shopId ? all.filter((s) => s.shopId === shopId) : [...all];
}

export async function setShopModuleStateRepo(rec: ShopModuleStateRecord): Promise<ShopModuleStateRecord> {
  if (getDataBackend() === "supabase") {
    const values = {
      shopId: rec.shopId,
      moduleId: rec.moduleId,
      enabled: rec.enabled,
      setBy: rec.setBy,
      reason: rec.reason ?? null,
      changedBy: rec.changedBy,
      changedAt: new Date(rec.changedAt),
    };
    await getDb()
      .insert(shopModuleState)
      .values(values)
      .onConflictDoUpdate({ target: [shopModuleState.shopId, shopModuleState.moduleId], set: values });
    return rec;
  }
  const state = getStore();
  state.shopModuleStates = (state.shopModuleStates || []).filter(
    (s) => !(s.shopId === rec.shopId && s.moduleId === rec.moduleId)
  );
  state.shopModuleStates.push(rec);
  saveStore(state);
  return rec;
}

/** True when an admin has switched this module (or integration) off for the shop. */
export async function isModuleAdminDisabledRepo(shopId: string, moduleId: string): Promise<boolean> {
  const states = await listShopModuleStatesRepo(shopId);
  return states.some((s) => s.moduleId === moduleId && s.setBy === "admin" && !s.enabled);
}

/* --------------------------------- reviews --------------------------------- */

export async function listReviewsForModerationRepo(limit = 100): Promise<ShopReview[]> {
  const safe = Math.max(1, Math.min(limit, 300));
  if (getDataBackend() === "supabase") {
    const rows = await getDb().select().from(shopReview).orderBy(desc(shopReview.createdAt)).limit(safe);
    return rows.map((r) => ({
      id: r.id,
      bookingId: r.bookingId,
      shopId: r.shopId,
      rating: r.rating,
      comment: r.comment,
      hidden: r.hidden,
      createdAt: r.createdAt.toISOString(),
    }));
  }
  return [...(getStore().shopReviews || [])]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, safe);
}

export async function setReviewHiddenRepo(
  reviewId: string,
  hidden: boolean
): Promise<{ before: boolean; after: boolean; shopId: string } | null> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [cur] = await db.select().from(shopReview).where(eq(shopReview.id, reviewId)).limit(1);
    if (!cur) return null;
    await db.update(shopReview).set({ hidden }).where(eq(shopReview.id, reviewId));
    return { before: cur.hidden, after: hidden, shopId: cur.shopId };
  }
  const state = getStore();
  const rev = (state.shopReviews || []).find((r) => r.id === reviewId);
  if (!rev) return null;
  const before = rev.hidden;
  rev.hidden = hidden;
  saveStore(state);
  return { before, after: hidden, shopId: rev.shopId };
}

/* ------------------------- counts (no personal data) ------------------------ */

export interface BookingCountRow {
  shopId: string;
  kind: string;
  status: string;
  day: string; // YYYY-MM-DD (UTC)
}

export async function listBookingCountRowsRepo(sinceIso: string): Promise<BookingCountRow[]> {
  if (getDataBackend() === "supabase") {
    const rows = await getDb()
      .select({
        shopId: shopBooking.shopId,
        kind: shopBooking.kind,
        status: shopBooking.status,
        createdAt: shopBooking.createdAt,
      })
      .from(shopBooking)
      .where(gte(shopBooking.createdAt, new Date(sinceIso)));
    return rows.map((r) => ({
      shopId: r.shopId,
      kind: r.kind,
      status: r.status,
      day: r.createdAt.toISOString().slice(0, 10),
    }));
  }
  return (getStore().shopBookings || [])
    .filter((b) => b.createdAt >= sinceIso)
    .map((b) => ({ shopId: b.shopId, kind: b.kind, status: b.status, day: b.createdAt.slice(0, 10) }));
}

export interface LeadCountRow {
  shopId: string;
  stage: string;
}

export async function listLeadCountRowsRepo(): Promise<LeadCountRow[]> {
  if (getDataBackend() === "supabase") {
    const rows = await getDb()
      .select({ shopId: shopInquiry.shopId, stage: shopInquiry.stage })
      .from(shopInquiry);
    return rows.map((r) => ({ shopId: r.shopId, stage: r.stage || "new" }));
  }
  return (getStore().shopInquiries || []).map((i) => ({
    shopId: i.shopId,
    stage: (i as { stage?: string }).stage || "new",
  }));
}

export interface AdminBookingRow {
  id: string;
  shopId: string;
  kind: string;
  status: string;
  day: string;
  phoneMasked: string;
}

function maskDigits(phone: string): string {
  const d = (phone || "").replace(/\D/g, "");
  if (d.length < 4) return "****";
  return `${d.slice(0, 2)}${"*".repeat(Math.max(2, d.length - 4))}${d.slice(-2)}`;
}

/** Recent bookings for admin, phone masked here so a full number never leaves the repo. */
export async function listRecentBookingsForAdminRepo(limit = 30): Promise<AdminBookingRow[]> {
  const safe = Math.max(1, Math.min(limit, 100));
  if (getDataBackend() === "supabase") {
    const rows = await getDb()
      .select({
        id: shopBooking.id,
        shopId: shopBooking.shopId,
        kind: shopBooking.kind,
        status: shopBooking.status,
        createdAt: shopBooking.createdAt,
        contactPhone: shopBooking.contactPhone,
      })
      .from(shopBooking)
      .orderBy(desc(shopBooking.createdAt))
      .limit(safe);
    return rows.map((r) => ({
      id: r.id,
      shopId: r.shopId,
      kind: r.kind,
      status: r.status,
      day: r.createdAt.toISOString().slice(0, 10),
      phoneMasked: maskDigits(r.contactPhone),
    }));
  }
  return [...(getStore().shopBookings || [])]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, safe)
    .map((b) => ({
      id: b.id,
      shopId: b.shopId,
      kind: b.kind,
      status: b.status,
      day: b.createdAt.slice(0, 10),
      phoneMasked: maskDigits(b.contactPhone),
    }));
}

export interface IntegrationStatsRow {
  shopId: string;
  whatsappStatus: "not_connected" | "connected" | "error";
  whatsappLastInboundAt: string | null;
  activeApiKeys: number;
  webhookFailures: number;
}

/**
 * Per-shop integration counts for the admin panel. Never returns keys,
 * key hashes, webhook secrets or WhatsApp tokens.
 */
export async function listIntegrationStatsRepo(): Promise<IntegrationStatsRow[]> {
  const byShop = new Map<string, IntegrationStatsRow>();
  const row = (shopId: string) => {
    let r = byShop.get(shopId);
    if (!r) {
      r = { shopId, whatsappStatus: "not_connected", whatsappLastInboundAt: null, activeApiKeys: 0, webhookFailures: 0 };
      byShop.set(shopId, r);
    }
    return r;
  };
  if (getDataBackend() === "supabase") {
    const pool = (await import("@/db")).getPool();
    const [keys, wa, fails] = await Promise.all([
      pool.query<{ shop_id: string; n: string }>(
        `SELECT shop_id, count(*)::text AS n FROM public.shop_api_key WHERE revoked_at IS NULL GROUP BY shop_id`
      ),
      pool.query<{ shop_id: string; status: string }>(`SELECT shop_id, status FROM public.shop_whatsapp`),
      pool.query<{ shop_id: string; n: string }>(
        `SELECT w.shop_id, count(*)::text AS n FROM public.webhook_delivery d
           JOIN public.shop_webhook w ON w.id = d.webhook_id
          WHERE d.status_code IS NULL OR d.status_code >= 400 GROUP BY w.shop_id`
      ),
    ]);
    for (const k of keys.rows) row(k.shop_id).activeApiKeys = Number(k.n);
    for (const w of wa.rows) row(w.shop_id).whatsappStatus = w.status === "connected" ? "connected" : "error";
    for (const f of fails.rows) row(f.shop_id).webhookFailures = Number(f.n);
    // whatsapp_message has no shop_id column yet, so last inbound time is unknown on Supabase.
    return [...byShop.values()];
  }
  const state = getStore();
  for (const k of state.shopApiKeys || []) if (!k.revokedAt) row(k.shopId).activeApiKeys += 1;
  for (const c of state.shopWhatsappConfigs || []) row(c.shopId).whatsappStatus = c.status === "connected" ? "connected" : "error";
  const hookShop = new Map((state.shopWebhooks || []).map((h) => [h.id, h.shopId]));
  for (const d of state.webhookDeliveries || []) {
    const sid = hookShop.get(d.webhookId);
    if (sid && (d.statusCode === null || d.statusCode >= 400)) row(sid).webhookFailures += 1;
  }
  for (const m of state.whatsappMessages || []) {
    const sid = (m.metadata as { shopId?: string } | undefined)?.shopId;
    if (m.direction === "inbound" && sid) {
      const r = row(sid);
      if (!r.whatsappLastInboundAt || m.createdAt > r.whatsappLastInboundAt) r.whatsappLastInboundAt = m.createdAt;
    }
  }
  return [...byShop.values()];
}
