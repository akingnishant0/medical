import { getDataBackend, getPool } from "@/db";
import { getStore, saveStore, makeId, ensureShopSlug } from "@/lib/store";
import { normalizePhone } from "@/lib/security";
import { resolveCategoryId } from "@/config/categories";
import type { Shop } from "@/lib/types";

interface DbShopRow {
  id: string;
  slug: string;
  name: string;
  owner_name: string;
  phone: string;
  email: string | null;
  password_hash: string | null;
  password_changed_at?: Date | null;
  must_change_password?: boolean;
  category: string;
  category_id?: string | null;
  profile?: Record<string, unknown> | null;
  live_status?: Record<string, unknown> | null;
  live_status_updated_at?: Date | null;
  address: string;
  area: string;
  pincode: string | null;
  lat: number;
  lng: number;
  opening_hours: string;
  home_delivery: boolean;
  delivery_radius_km: string;
  status: Shop["status"];
  onboarding_checklist: Shop["onboardingChecklist"];
  morning_checkin_time: string;
  low_stock_threshold: number;
  qr_onboarding_shown: boolean;
  custom_domain: string | null;
  domain_status: Shop["domainStatus"];
  plan_status: Shop["planStatus"];
  verification_rejection_reason: string | null;
  paid_until: string | Date | null;
  pharmacy_type: Shop["pharmacyType"];
  pharmacist_name: string | null;
  pharmacist_reg_no: string | null;
  pharmacist_photo_path: string | null;
  last_stock_audit_at: Date | null;
  source?: Shop["source"];
  osm_type?: string | null;
  osm_id?: number | null;
  consent_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function mapDbShop(r: DbShopRow): Shop {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    ownerName: r.owner_name,
    phone: r.phone,
    email: r.email,
    passwordHash: r.password_hash,
    passwordChangedAt: r.password_changed_at ? r.password_changed_at.toISOString() : null,
    mustChangePassword: Boolean(r.must_change_password),
    category: r.category,
    categoryId:
      r.category_id && r.category_id !== "other"
        ? r.category_id
        : resolveCategoryId(r.category, r.name),
    profile: (r.profile && typeof r.profile === "object" ? r.profile : {}) as Record<string, unknown>,
    liveStatus: (r.live_status && typeof r.live_status === "object" ? r.live_status : {}) as Record<string, unknown>,
    liveStatusUpdatedAt: r.live_status_updated_at ? r.live_status_updated_at.toISOString() : null,
    address: r.address,
    area: r.area,
    pincode: r.pincode ?? null,
    location: { lat: Number(r.lat), lng: Number(r.lng) },
    openingHours: r.opening_hours,
    homeDelivery: r.home_delivery,
    deliveryRadiusKm: Number(r.delivery_radius_km),
    status: r.status,
    onboardingChecklist: r.onboarding_checklist,
    morningCheckinTime: r.morning_checkin_time,
    lowStockThreshold: r.low_stock_threshold,
    qrOnboardingShown: r.qr_onboarding_shown,
    customDomain: r.custom_domain,
    domainStatus: r.domain_status,
    planStatus: r.plan_status,
    verificationRejectionReason: r.verification_rejection_reason,
    paidUntil:
      r.paid_until instanceof Date
        ? r.paid_until.toISOString().slice(0, 10)
        : r.paid_until
          ? String(r.paid_until).slice(0, 10)
          : null,
    pharmacyType: r.pharmacy_type,
    pharmacistName: r.pharmacist_name,
    pharmacistRegNo: r.pharmacist_reg_no,
    pharmacistPhotoPath: r.pharmacist_photo_path,
    source: r.source || "manual",
    consentAt: r.consent_at ? r.consent_at.toISOString() : null,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}

const SHOP_SELECT = `
  SELECT *,
    ST_Y(location::geometry) AS lat,
    ST_X(location::geometry) AS lng
  FROM public.shop
`;

export async function listShops(includeDeleted = false): Promise<Shop[]> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbShopRow>(
      includeDeleted ? SHOP_SELECT : `${SHOP_SELECT} WHERE status <> 'deleted' ORDER BY created_at DESC`
    );
    return res.rows.map(mapDbShop);
  }
  const state = getStore();
  return includeDeleted ? state.shops : state.shops.filter((s) => s.status !== "deleted");
}

export async function findNearbyShops(params: {
  lat: number;
  lng: number;
  radiusKm?: number;
}): Promise<Array<{ shop: Shop; distanceKm: number }>> {
  const radius = params.radiusKm ?? 15;
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbShopRow & { distance_km: number }>(
      `SELECT *,
         ST_Y(location::geometry) AS lat,
         ST_X(location::geometry) AS lng,
         ST_Distance(location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000.0 AS distance_km
       FROM public.shop
       WHERE status <> 'deleted'
         AND ST_DWithin(location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3 * 1000.0)
       ORDER BY distance_km ASC`,
      [params.lng, params.lat, radius]
    );
    return res.rows.map((r) => ({ shop: mapDbShop(r), distanceKm: Number(r.distance_km) }));
  }

  const state = getStore();
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  return state.shops
    .filter((s) => s.status !== "deleted")
    .map((s) => {
      const dLat = toRad(s.location.lat - params.lat);
      const dLng = toRad(s.location.lng - params.lng);
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(params.lat)) * Math.cos(toRad(s.location.lat)) * Math.sin(dLng / 2) ** 2;
      const dist = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return { shop: s, distanceKm: dist };
    })
    .filter((x) => x.distanceKm <= radius)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export async function findShopById(id: string): Promise<Shop | null> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbShopRow>(`${SHOP_SELECT} WHERE id = $1 LIMIT 1`, [id]);
    return res.rows[0] ? mapDbShop(res.rows[0]) : null;
  }
  return getStore().shops.find((s) => s.id === id) || null;
}

export async function findShopByPhone(phone: string): Promise<Shop | null> {
  const norm = normalizePhone(phone);
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbShopRow>(
      `${SHOP_SELECT} WHERE status <> 'deleted' AND phone = $1 LIMIT 1`,
      [norm]
    );
    return res.rows[0] ? mapDbShop(res.rows[0]) : null;
  }
  return getStore().shops.find((s) => s.status !== "deleted" && normalizePhone(s.phone) === norm) || null;
}

export async function findShopByEmail(email: string): Promise<Shop | null> {
  const norm = email.trim().toLowerCase();
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbShopRow>(
      `${SHOP_SELECT} WHERE status <> 'deleted' AND LOWER(email) = $1 LIMIT 1`,
      [norm]
    );
    return res.rows[0] ? mapDbShop(res.rows[0]) : null;
  }
  return (
    getStore().shops.find((s) => s.status !== "deleted" && (s.email || "").toLowerCase() === norm) ||
    null
  );
}

export async function setShopPasswordAndEmail(params: {
  shopId: string;
  email?: string;
  passwordHash: string;
  mustChangePassword?: boolean;
}): Promise<void> {
  const mustChange = Boolean(params.mustChangePassword);
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    if (params.email) {
      await pool.query(
        `UPDATE public.shop
         SET email = $2, password_hash = $3, password_changed_at = NOW(), must_change_password = $4, updated_at = NOW()
         WHERE id = $1`,
        [params.shopId, params.email.trim().toLowerCase(), params.passwordHash, mustChange]
      );
    } else {
      await pool.query(
        `UPDATE public.shop
         SET password_hash = $2, password_changed_at = NOW(), must_change_password = $3, updated_at = NOW()
         WHERE id = $1`,
        [params.shopId, params.passwordHash, mustChange]
      );
    }
    return;
  }
  const state = getStore();
  const shop = state.shops.find((s) => s.id === params.shopId);
  if (!shop) return;
  if (params.email) shop.email = params.email.trim().toLowerCase();
  const nowIso = new Date().toISOString();
  shop.passwordHash = params.passwordHash;
  shop.passwordChangedAt = nowIso;
  shop.mustChangePassword = mustChange;
  shop.updatedAt = nowIso;
  saveStore(state);
}

export async function findShopBySlugOrId(slugOrId: string): Promise<Shop | null> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbShopRow>(
      `${SHOP_SELECT} WHERE status <> 'deleted' AND (slug = $1 OR id::text = $1) LIMIT 1`,
      [slugOrId]
    );
    return res.rows[0] ? mapDbShop(res.rows[0]) : null;
  }
  const state = getStore();
  return (
    state.shops.find(
      (s) => s.status !== "deleted" && (ensureShopSlug(state, s) === slugOrId || s.id === slugOrId)
    ) || null
  );
}

export async function createShop(input: Omit<Shop, "id" | "createdAt" | "updatedAt">): Promise<Shop> {
  const resolvedCategoryId = input.categoryId || resolveCategoryId(input.category, input.name);
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbShopRow>(
      `INSERT INTO public.shop (
        slug, name, owner_name, phone, email, password_hash, category, category_id, profile, live_status, live_status_updated_at, address, area, pincode,
        location, opening_hours, home_delivery, delivery_radius_km, status,
        onboarding_checklist, morning_checkin_time, low_stock_threshold,
        qr_onboarding_shown, plan_status, pharmacy_type, consent_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12, $13, $14,
        ST_SetSRID(ST_MakePoint($15, $16), 4326)::geography, $17, $18, $19, $20,
        $21::jsonb, $22, $23, $24, $25, $26, $27
      )
      RETURNING *, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng`,
      [
        input.slug || makeId("shop"),
        input.name,
        input.ownerName,
        normalizePhone(input.phone),
        input.email ? input.email.trim().toLowerCase() : null,
        input.passwordHash || null,
        input.category,
        resolvedCategoryId,
        JSON.stringify(input.profile || {}),
        JSON.stringify(input.liveStatus || {}),
        input.liveStatusUpdatedAt || null,
        input.address,
        input.area,
        input.pincode || null,
        input.location.lng,
        input.location.lat,
        input.openingHours,
        input.homeDelivery,
        input.deliveryRadiusKm,
        input.status,
        JSON.stringify(input.onboardingChecklist),
        input.morningCheckinTime,
        input.lowStockThreshold ?? 5,
        input.qrOnboardingShown ?? false,
        input.planStatus || "pending_verification",
        input.pharmacyType || null,
        input.consentAt || null,
      ]
    );
    return mapDbShop(res.rows[0]);
  }

  const state = getStore();
  const now = new Date().toISOString();
  const created: Shop = {
    ...input,
    categoryId: resolvedCategoryId,
    profile: input.profile || {},
    liveStatus: input.liveStatus || {},
    liveStatusUpdatedAt: input.liveStatusUpdatedAt || null,
    id: makeId("shop"),
    phone: normalizePhone(input.phone),
    createdAt: now,
    updatedAt: now,
  };
  ensureShopSlug(state, created);
  state.shops.push(created);
  saveStore(state);
  return created;
}

export async function updateShop(id: string, patch: Partial<Shop>): Promise<Shop | null> {
  if (getDataBackend() === "supabase") {
    const existing = await findShopById(id);
    if (!existing) return null;
    const merged = { ...existing, ...patch };
    const nextCategoryId =
      patch.categoryId ||
      (patch.category && patch.category !== existing.category
        ? resolveCategoryId(patch.category, merged.name)
        : existing.categoryId || resolveCategoryId(merged.category, merged.name));
    const pool = getPool();
    const res = await pool.query<DbShopRow>(
      `UPDATE public.shop SET
        name = $2, owner_name = $3, category = $4, category_id = $5,
        profile = $6::jsonb, live_status = $7::jsonb, live_status_updated_at = $8,
        address = $9, area = $10, pincode = $11,
        opening_hours = $12, home_delivery = $13, morning_checkin_time = $14,
        low_stock_threshold = $15, custom_domain = $16, domain_status = $17,
        plan_status = $18, verification_rejection_reason = $19, paid_until = $20,
        status = $21, pharmacist_name = $22, pharmacist_reg_no = $23,
        qr_onboarding_shown = $24, onboarding_checklist = $25::jsonb, pharmacist_photo_path = $26, updated_at = NOW()
      WHERE id = $1
      RETURNING *, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng`,
      [
        id,
        merged.name,
        merged.ownerName,
        merged.category,
        nextCategoryId,
        JSON.stringify(merged.profile || {}),
        JSON.stringify(merged.liveStatus || {}),
        merged.liveStatusUpdatedAt || null,
        merged.address,
        merged.area,
        merged.pincode || null,
        merged.openingHours,
        merged.homeDelivery,
        merged.morningCheckinTime,
        merged.lowStockThreshold ?? 5,
        merged.customDomain || null,
        merged.domainStatus || "none",
        merged.planStatus || "pending_verification",
        merged.verificationRejectionReason || null,
        merged.paidUntil || null,
        merged.status,
        merged.pharmacistName || null,
        merged.pharmacistRegNo || null,
        merged.qrOnboardingShown ?? false,
        JSON.stringify(merged.onboardingChecklist || {}),
        merged.pharmacistPhotoPath || null,
      ]
    );
    return res.rows[0] ? mapDbShop(res.rows[0]) : null;
  }

  const state = getStore();
  const shop = state.shops.find((s) => s.id === id);
  if (!shop) return null;
  const nextCategoryId =
    patch.categoryId ||
    (patch.category && patch.category !== shop.category
      ? resolveCategoryId(patch.category, patch.name || shop.name)
      : shop.categoryId || resolveCategoryId(shop.category, shop.name));
  Object.assign(shop, patch, { categoryId: nextCategoryId, updatedAt: new Date().toISOString() });
  saveStore(state);
  return shop;
}

export async function linkShopPhoneRepo(shopId: string, phone: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const norm = normalizePhone(phone);
  const existing = await findShopByPhone(norm);
  if (existing && existing.id !== shopId) {
    return { ok: false, error: "यह मोबाइल नंबर पहले से किसी अन्य दुकान से जुड़ा है।" };
  }
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    await pool.query(`UPDATE public.shop SET phone = $2, updated_at = NOW() WHERE id = $1`, [shopId, norm]);
    return { ok: true };
  }
  const state = getStore();
  const s = state.shops.find((x) => x.id === shopId);
  if (!s) return { ok: false, error: "Shop not found" };
  s.phone = norm;
  s.updatedAt = new Date().toISOString();
  saveStore(state);
  return { ok: true };
}

/** Permanently deletes a shop registration (and cascaded rows on Supabase). */
export async function deleteShopRepo(shopId: string): Promise<boolean> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query(`DELETE FROM public.shop WHERE id = $1`, [shopId]);
    return (res.rowCount || 0) > 0;
  }
  const state = getStore();
  const before = state.shops.length;
  state.shops = state.shops.filter((s) => s.id !== shopId);
  if (state.shops.length === before) return false;
  state.shopStock = state.shopStock.filter((st) => st.shopId !== shopId);
  saveStore(state);
  return true;
}

const TRASH_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export interface ShopTrashMeta {
  deletedAt: string;
  purgeAfter: string;
  prevStatus: Shop["status"];
  prevPlanStatus?: Shop["planStatus"];
}

/** Moves a shop into the 30-day Trash (reversible). */
export async function softDeleteShopRepo(shopId: string): Promise<boolean> {
  const shop = await findShopById(shopId);
  if (!shop) return false;
  const now = new Date();
  const trashMeta: ShopTrashMeta = {
    deletedAt: now.toISOString(),
    purgeAfter: new Date(now.getTime() + TRASH_DAYS_MS).toISOString(),
    prevStatus: shop.status === "deleted" ? "onboarding" : shop.status,
    prevPlanStatus: shop.planStatus,
  };
  const nextProfile = { ...(shop.profile || {}), _trash: trashMeta };
  const updated = await updateShop(shopId, {
    status: "deleted",
    profile: nextProfile,
  });
  return Boolean(updated);
}

/** Restores a shop from the 30-day Trash back to its previous status. */
export async function restoreShopRepo(shopId: string): Promise<Shop | null> {
  const shop = await findShopById(shopId);
  if (!shop) return null;
  const profileCopy = { ...(shop.profile || {}) } as Record<string, unknown> & { _trash?: ShopTrashMeta };
  const trash = profileCopy._trash;
  delete profileCopy._trash;
  return updateShop(shopId, {
    status: trash?.prevStatus || "active",
    planStatus: trash?.prevPlanStatus || "pending_verification",
    profile: profileCopy,
  });
}

/** Permanently purges shops whose 30-day Trash window has expired. */
export async function purgeExpiredShopTrashRepo(now = new Date()): Promise<number> {
  const deleted = (await listShops(true)).filter((s) => s.status === "deleted");
  const nowMs = now.getTime();
  let purged = 0;
  for (const s of deleted) {
    const trash = (s.profile as { _trash?: ShopTrashMeta } | undefined)?._trash;
    const purgeAtMs = trash?.purgeAfter
      ? new Date(trash.purgeAfter).getTime()
      : new Date(s.updatedAt).getTime() + TRASH_DAYS_MS;
    if (Number.isFinite(purgeAtMs) && purgeAtMs <= nowMs) {
      if (await deleteShopRepo(s.id)) purged += 1;
    }
  }
  return purged;
}
