import { and, eq, desc } from "drizzle-orm";
import { getDataBackend, getDb, getPool } from "@/db";
import { wholesaleRate, wholesaleOrder } from "@/db/schema";
import { getStore, saveStore, makeId, getFreshWholesaleRates } from "@/lib/store";
import { normalizePhone } from "@/lib/security";
import type { Wholesaler, WholesaleRate, WholesaleOrder, WholesalerCompliance } from "@/lib/types";
import {
  complianceFromRow,
  emptyWholesalerCompliance,
  type ComplianceInput,
  type WholesalerComplianceRow,
} from "@/lib/wholesaler-compliance";

export async function findWholesalerByIdRepo(id: string): Promise<Wholesaler | null> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      name: string;
      phone: string;
      email: string | null;
      password_hash: string | null;
      password_changed_at?: Date | null;
      must_change_password?: boolean;
      area: string;
      lat: number;
      lng: number;
      categories: string[];
      min_order: string;
      delivers: boolean;
      consent_at: Date | null;
      created_at: Date;
      deleted_at?: Date | null;
    }>(
      `SELECT *, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng
       FROM public.wholesaler WHERE id = $1 LIMIT 1`,
      [id]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      phone: r.phone,
      email: r.email,
      passwordHash: r.password_hash,
      passwordChangedAt: r.password_changed_at ? r.password_changed_at.toISOString() : null,
      mustChangePassword: Boolean(r.must_change_password),
      area: r.area,
      location: { lat: Number(r.lat), lng: Number(r.lng) },
      categories: r.categories,
      minOrder: Number(r.min_order),
      delivers: r.delivers,
      consentAt: r.consent_at ? r.consent_at.toISOString() : null,
      createdAt: r.created_at.toISOString(),
      deletedAt: r.deleted_at ? r.deleted_at.toISOString() : null,
      compliance: complianceFromRow(r as unknown as WholesalerComplianceRow),
      uiTheme: (r as unknown as { ui_theme?: string | null }).ui_theme ?? null,
    };
  }
  return getStore().wholesalers.find((w) => w.id === id) || null;
}

export async function listWholesalersRepo(includeDeleted = false): Promise<Wholesaler[]> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      name: string;
      phone: string;
      email: string | null;
      password_hash: string | null;
      password_changed_at?: Date | null;
      must_change_password?: boolean;
      area: string;
      lat: number;
      lng: number;
      categories: string[];
      min_order: string;
      delivers: boolean;
      consent_at: Date | null;
      created_at: Date;
      deleted_at?: Date | null;
    }>(
      `SELECT *, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng
       FROM public.wholesaler ORDER BY created_at DESC`
    );
    const mapped: Wholesaler[] = res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      email: r.email,
      passwordHash: r.password_hash,
      passwordChangedAt: r.password_changed_at ? r.password_changed_at.toISOString() : null,
      mustChangePassword: Boolean(r.must_change_password),
      area: r.area,
      location: { lat: Number(r.lat), lng: Number(r.lng) },
      categories: r.categories,
      minOrder: Number(r.min_order),
      delivers: r.delivers,
      consentAt: r.consent_at ? r.consent_at.toISOString() : null,
      createdAt: r.created_at.toISOString(),
      deletedAt: r.deleted_at ? r.deleted_at.toISOString() : null,
      compliance: complianceFromRow(r as unknown as WholesalerComplianceRow),
      uiTheme: (r as unknown as { ui_theme?: string | null }).ui_theme ?? null,
    }));
    return includeDeleted ? mapped : mapped.filter((w) => !w.deletedAt);
  }
  return [...getStore().wholesalers]
    .filter((w) => includeDeleted || !w.deletedAt)
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
}

export async function findWholesalerByPhoneRepo(phone: string): Promise<Wholesaler | null> {
  const norm = normalizePhone(phone);
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      name: string;
      phone: string;
      email: string | null;
      password_hash: string | null;
      password_changed_at?: Date | null;
      must_change_password?: boolean;
      area: string;
      lat: number;
      lng: number;
      categories: string[];
      min_order: string;
      delivers: boolean;
      consent_at: Date | null;
      created_at: Date;
    }>(
      `SELECT *, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng
       FROM public.wholesaler WHERE phone = $1 LIMIT 1`,
      [norm]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      phone: r.phone,
      email: r.email,
      passwordHash: r.password_hash,
      passwordChangedAt: r.password_changed_at ? r.password_changed_at.toISOString() : null,
      mustChangePassword: Boolean(r.must_change_password),
      area: r.area,
      location: { lat: Number(r.lat), lng: Number(r.lng) },
      categories: r.categories,
      minOrder: Number(r.min_order),
      delivers: r.delivers,
      consentAt: r.consent_at ? r.consent_at.toISOString() : null,
      createdAt: r.created_at.toISOString(),
      compliance: complianceFromRow(r as unknown as WholesalerComplianceRow),
      uiTheme: (r as unknown as { ui_theme?: string | null }).ui_theme ?? null,
    };
  }
  return getStore().wholesalers.find((w) => normalizePhone(w.phone) === norm) || null;
}

export async function findWholesalerByEmailRepo(email: string): Promise<Wholesaler | null> {
  const norm = email.trim().toLowerCase();
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      name: string;
      phone: string;
      email: string | null;
      password_hash: string | null;
      password_changed_at?: Date | null;
      must_change_password?: boolean;
      area: string;
      lat: number;
      lng: number;
      categories: string[];
      min_order: string;
      delivers: boolean;
      consent_at: Date | null;
      created_at: Date;
    }>(
      `SELECT *, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng
       FROM public.wholesaler WHERE LOWER(email) = $1 LIMIT 1`,
      [norm]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      phone: r.phone,
      email: r.email,
      passwordHash: r.password_hash,
      passwordChangedAt: r.password_changed_at ? r.password_changed_at.toISOString() : null,
      mustChangePassword: Boolean(r.must_change_password),
      area: r.area,
      location: { lat: Number(r.lat), lng: Number(r.lng) },
      categories: r.categories,
      minOrder: Number(r.min_order),
      delivers: r.delivers,
      consentAt: r.consent_at ? r.consent_at.toISOString() : null,
      createdAt: r.created_at.toISOString(),
      compliance: complianceFromRow(r as unknown as WholesalerComplianceRow),
      uiTheme: (r as unknown as { ui_theme?: string | null }).ui_theme ?? null,
    };
  }
  return getStore().wholesalers.find((w) => (w.email || "").toLowerCase() === norm) || null;
}

export async function createWholesalerRepo(params: {
  name: string;
  phone: string;
  email: string;
  passwordHash: string;
  area: string;
  location: { lat: number; lng: number };
  categories?: string[];
}): Promise<Wholesaler> {
  const normPhone = normalizePhone(params.phone);
  const categories = (params.categories || []).filter((c) => c && c.trim()).slice(0, 10);
  const normEmail = params.email.trim().toLowerCase();
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      name: string;
      phone: string;
      email: string | null;
      password_hash: string | null;
      password_changed_at?: Date | null;
      must_change_password?: boolean;
      area: string;
      lat: number;
      lng: number;
      categories: string[];
      min_order: string;
      delivers: boolean;
      consent_at: Date | null;
      created_at: Date;
    }>(
      `INSERT INTO public.wholesaler (name, phone, email, password_hash, area, location, categories, min_order, delivers, consent_at)
       VALUES ($1, $2, $3, $4, $5, ST_SetSRID(ST_MakePoint($6, $7), 4326)::geography, $8::text[], 0, true, NOW())
       RETURNING *, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng`,
      [params.name, normPhone, normEmail, params.passwordHash, params.area, params.location.lng, params.location.lat, categories]
    );
    const r = res.rows[0];
    return {
      id: r.id,
      name: r.name,
      phone: r.phone,
      email: r.email,
      passwordHash: r.password_hash,
      passwordChangedAt: r.password_changed_at ? r.password_changed_at.toISOString() : null,
      mustChangePassword: Boolean(r.must_change_password),
      area: r.area,
      location: { lat: Number(r.lat), lng: Number(r.lng) },
      categories: r.categories,
      minOrder: Number(r.min_order),
      delivers: r.delivers,
      consentAt: r.consent_at ? r.consent_at.toISOString() : null,
      createdAt: r.created_at.toISOString(),
      compliance: complianceFromRow(r as unknown as WholesalerComplianceRow),
      uiTheme: (r as unknown as { ui_theme?: string | null }).ui_theme ?? null,
    };
  }

  const state = getStore();
  const created: Wholesaler = {
    id: makeId("ws"),
    name: params.name,
    phone: normPhone,
    email: normEmail,
    passwordHash: params.passwordHash,
    area: params.area,
    location: params.location,
    categories: categories.length > 0 ? categories : ["Kirana"],
    minOrder: 0,
    delivers: true,
    consentAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  state.wholesalers.push(created);
  saveStore(state);
  return created;
}

export async function setWholesalerPasswordRepo(
  wholesalerId: string,
  passwordHash: string,
  mustChangePassword = false
): Promise<void> {
  const nowIso = new Date().toISOString();
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    await pool.query(
      `UPDATE public.wholesaler
       SET password_hash = $2, password_changed_at = NOW(), must_change_password = $3
       WHERE id = $1`,
      [wholesalerId, passwordHash, mustChangePassword]
    );
    return;
  }
  const state = getStore();
  const ws = state.wholesalers.find((w) => w.id === wholesalerId);
  if (ws) {
    ws.passwordHash = passwordHash;
    ws.passwordChangedAt = nowIso;
    ws.mustChangePassword = mustChangePassword;
    saveStore(state);
  }
}

export async function linkWholesalerPhoneRepo(
  wholesalerId: string,
  phone: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const norm = normalizePhone(phone);
  const existing = await findWholesalerByPhoneRepo(norm);
  if (existing && existing.id !== wholesalerId) {
    return { ok: false, error: "यह मोबाइल नंबर पहले से किसी अन्य होलसेलर से जुड़ा है।" };
  }
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    await pool.query(`UPDATE public.wholesaler SET phone = $2 WHERE id = $1`, [wholesalerId, norm]);
    return { ok: true };
  }
  const state = getStore();
  const ws = state.wholesalers.find((w) => w.id === wholesalerId);
  if (!ws) return { ok: false, error: "Wholesaler not found" };
  ws.phone = norm;
  saveStore(state);
  return { ok: true };
}

export async function listFreshWholesaleRatesRepo(): Promise<WholesaleRate[]> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const rows = await db
      .select()
      .from(wholesaleRate)
      .where(eq(wholesaleRate.approved, true))
      .orderBy(desc(wholesaleRate.validOn));
    const cutoff = Date.now() - 2 * 24 * 60 * 60 * 1000;
    return rows
      .filter((r) => new Date(`${r.validOn}T23:59:59Z`).getTime() >= cutoff)
      .map((r) => ({
        id: r.id,
        wholesalerId: r.wholesalerId,
        catalogItemId: r.catalogItemId,
        packSize: r.packSize,
        rate: Number(r.rate),
        validOn: r.validOn,
        source: r.source as WholesaleRate["source"],
        approved: r.approved,
        createdAt: r.createdAt.toISOString(),
      }));
  }
  return getFreshWholesaleRates(getStore());
}

export async function createWholesaleOrderRepo(
  input: Omit<WholesaleOrder, "id" | "status" | "createdAt">
): Promise<WholesaleOrder> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [r] = await db
      .insert(wholesaleOrder)
      .values({
        shopId: input.shopId,
        wholesalerId: input.wholesalerId,
        lines: input.lines,
        total: String(input.total),
        status: "sent",
      })
      .returning();
    return {
      id: r.id,
      shopId: r.shopId,
      wholesalerId: r.wholesalerId,
      lines: r.lines as WholesaleOrder["lines"],
      total: Number(r.total),
      status: r.status as WholesaleOrder["status"],
      rejectionReason: r.rejectionReason,
      createdAt: r.createdAt.toISOString(),
    };
  }
  const state = getStore();
  const order: WholesaleOrder = {
    ...input,
    id: makeId("wo"),
    status: "sent",
    createdAt: new Date().toISOString(),
  };
  state.wholesaleOrders.push(order);
  saveStore(state);
  return order;
}

/** Save a wholesaler's GPS pin (and optionally area and categories) from their dashboard. */
export async function updateWholesalerLocationRepo(
  wholesalerId: string,
  params: { lat: number; lng: number; area?: string; categories?: string[] }
): Promise<void> {
  const cats = params.categories?.filter((c) => c && c.trim()).slice(0, 10);
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    await pool.query(
      `UPDATE public.wholesaler
         SET location = ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography,
             area = COALESCE($4, area),
             categories = COALESCE($5::text[], categories)
       WHERE id = $1`,
      [wholesalerId, params.lng, params.lat, params.area?.trim() || null, cats && cats.length > 0 ? cats : null]
    );
    return;
  }
  const state = getStore();
  const ws = state.wholesalers.find((w) => w.id === wholesalerId);
  if (!ws) return;
  ws.location = { lat: params.lat, lng: params.lng };
  if (params.area?.trim()) ws.area = params.area.trim();
  if (cats && cats.length > 0) ws.categories = cats;
  saveStore(state);
}

/** Updates a wholesaler's delivery availability flag (`delivers`). */
export async function updateWholesalerDeliveryRepo(
  wholesalerId: string,
  delivers: boolean
): Promise<void> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    await pool.query(
      `UPDATE public.wholesaler SET delivers = $2 WHERE id = $1`,
      [wholesalerId, delivers]
    );
    return;
  }
  const state = getStore();
  const ws = state.wholesalers.find((w) => w.id === wholesalerId);
  if (!ws) return;
  ws.delivers = delivers;
  saveStore(state);
}

/**
 * Saves the wholesaler's public page template.
 * Needs supabase/migrations/20261223000100_wholesaler_ui_theme.sql on Supabase.
 * and 20261223000300_wholesaler_ui_theme_10.sql for the 5 newer designs.
 * Returns false when the column or the newer designs are missing (migration not run yet).
 */
export async function updateWholesalerUiThemeRepo(wholesalerId: string, uiTheme: string): Promise<boolean> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    try {
      await pool.query(`UPDATE public.wholesaler SET ui_theme = $2 WHERE id = $1`, [wholesalerId, uiTheme]);
      return true;
    } catch (err) {
      const code = (err as { code?: string }).code;
      // 42703 undefined_column (first SQL not run), 23514 check_violation (15-design SQL not run)
      if (code === "42703" || code === "23514") return false;
      throw err;
    }
  }
  const state = getStore();
  const ws = state.wholesalers.find((w) => w.id === wholesalerId);
  if (!ws) return false;
  ws.uiTheme = uiTheme;
  saveStore(state);
  return true;
}

// ---------------------------------------------------------------------------
// Medical / trade compliance (drug licence 20B/21B, GSTIN, photos).
// Needs supabase/migrations/20261222000100_wholesaler_compliance.sql on Supabase.
// ---------------------------------------------------------------------------

/** Saves the wholesaler's own compliance details and puts them in the admin queue. */
export async function updateWholesalerComplianceRepo(
  wholesalerId: string,
  input: Required<ComplianceInput>
): Promise<void> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    await pool.query(
      `UPDATE public.wholesaler
         SET drug_license_20b = $2, drug_license_21b = $3, drug_license_valid_till = $4::date,
             gstin = $5, licence_holder_name = $6, pharmacist_name = $7, pharmacist_reg_no = $8,
             address = $9, pincode = $10,
             compliance_status = 'submitted', compliance_submitted_at = NOW(),
             compliance_verified_at = NULL, compliance_rejection_reason = NULL
       WHERE id = $1`,
      [
        wholesalerId,
        input.drugLicense20b,
        input.drugLicense21b,
        input.drugLicenseValidTill,
        input.gstin,
        input.licenceHolderName,
        input.pharmacistName,
        input.pharmacistRegNo,
        input.address,
        input.pincode,
      ]
    );
    return;
  }
  const state = getStore();
  const ws = state.wholesalers.find((w) => w.id === wholesalerId);
  if (!ws) return;
  ws.compliance = {
    ...(ws.compliance || emptyWholesalerCompliance()),
    ...input,
    status: "submitted",
    submittedAt: new Date().toISOString(),
    verifiedAt: null,
    rejectionReason: null,
  };
  saveStore(state);
}

/** Stores the private-storage key of a vendor or licence photo; sends it back for review. */
export async function setWholesalerCompliancePhotoRepo(
  wholesalerId: string,
  kind: "vendor" | "licence",
  storageKey: string
): Promise<void> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const col = kind === "vendor" ? "vendor_photo_url" : "licence_photo_url";
    await pool.query(
      `UPDATE public.wholesaler
         SET ${col} = $2,
             compliance_status = CASE WHEN compliance_status = 'not_submitted' THEN 'not_submitted' ELSE 'submitted' END,
             compliance_verified_at = NULL
       WHERE id = $1`,
      [wholesalerId, storageKey]
    );
    return;
  }
  const state = getStore();
  const ws = state.wholesalers.find((w) => w.id === wholesalerId);
  if (!ws) return;
  const c: WholesalerCompliance = { ...(ws.compliance || emptyWholesalerCompliance()) };
  if (kind === "vendor") c.vendorPhotoPath = storageKey;
  else c.licencePhotoPath = storageKey;
  if (c.status !== "not_submitted") {
    c.status = "submitted";
    c.verifiedAt = null;
  }
  ws.compliance = c;
  saveStore(state);
}

/** Admin decision on a wholesaler's compliance details. */
export async function reviewWholesalerComplianceRepo(
  wholesalerId: string,
  decision: "approve" | "reject",
  reason?: string | null
): Promise<boolean> {
  const rejectReason =
    decision === "reject" ? (reason || "").trim() || "जानकारी या फ़ोटो साफ़ नहीं है। कृपया सुधारकर दोबारा भेजें।" : null;
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query(
      `UPDATE public.wholesaler
         SET compliance_status = $2,
             compliance_verified_at = CASE WHEN $2 = 'verified' THEN NOW() ELSE NULL END,
             compliance_rejection_reason = $3
       WHERE id = $1`,
      [wholesalerId, decision === "approve" ? "verified" : "rejected", rejectReason]
    );
    return (res.rowCount || 0) > 0;
  }
  const state = getStore();
  const ws = state.wholesalers.find((w) => w.id === wholesalerId);
  if (!ws) return false;
  ws.compliance = {
    ...(ws.compliance || emptyWholesalerCompliance()),
    status: decision === "approve" ? "verified" : "rejected",
    verifiedAt: decision === "approve" ? new Date().toISOString() : null,
    rejectionReason: rejectReason,
  };
  saveStore(state);
  return true;
}

/** Permanently deletes a wholesaler registration (and cascaded rows on Supabase). */
export async function deleteWholesalerRepo(wholesalerId: string): Promise<boolean> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query(`DELETE FROM public.wholesaler WHERE id = $1`, [wholesalerId]);
    return (res.rowCount || 0) > 0;
  }
  const state = getStore();
  const before = state.wholesalers.length;
  state.wholesalers = state.wholesalers.filter((w) => w.id !== wholesalerId);
  if (state.wholesalers.length === before) return false;
  state.wholesaleRates = state.wholesaleRates.filter((r) => r.wholesalerId !== wholesalerId);
  saveStore(state);
  return true;
}

const WS_TRASH_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/** Moves a wholesaler into the 30-day Trash (falls back to permanent delete if deleted_at column not yet migrated). */
export async function softDeleteWholesalerRepo(wholesalerId: string): Promise<boolean> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    try {
      const res = await pool.query(
        `UPDATE public.wholesaler SET deleted_at = NOW() WHERE id = $1`,
        [wholesalerId]
      );
      return (res.rowCount || 0) > 0;
    } catch {
      return deleteWholesalerRepo(wholesalerId);
    }
  }
  const state = getStore();
  const ws = state.wholesalers.find((w) => w.id === wholesalerId);
  if (!ws) return false;
  ws.deletedAt = new Date().toISOString();
  saveStore(state);
  return true;
}

/** Restores a wholesaler from the 30-day Trash. */
export async function restoreWholesalerRepo(wholesalerId: string): Promise<boolean> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    try {
      const res = await pool.query(
        `UPDATE public.wholesaler SET deleted_at = NULL WHERE id = $1`,
        [wholesalerId]
      );
      return (res.rowCount || 0) > 0;
    } catch {
      return false;
    }
  }
  const state = getStore();
  const ws = state.wholesalers.find((w) => w.id === wholesalerId);
  if (!ws) return false;
  ws.deletedAt = null;
  saveStore(state);
  return true;
}

/** Permanently purges wholesalers whose 30-day Trash window has expired. */
export async function purgeExpiredWholesalerTrashRepo(now = new Date()): Promise<number> {
  const all = await listWholesalersRepo(true);
  const nowMs = now.getTime();
  let purged = 0;
  for (const w of all) {
    if (!w.deletedAt) continue;
    const purgeAtMs = new Date(w.deletedAt).getTime() + WS_TRASH_DAYS_MS;
    if (Number.isFinite(purgeAtMs) && purgeAtMs <= nowMs) {
      if (await deleteWholesalerRepo(w.id)) purged += 1;
    }
  }
  return purged;
}

export async function listWholesaleOrdersForWholesalerRepo(
  wholesalerId: string
): Promise<WholesaleOrder[]> {
  if (getDataBackend() === "supabase") {
    const rows = await getDb()
      .select()
      .from(wholesaleOrder)
      .where(eq(wholesaleOrder.wholesalerId, wholesalerId))
      .orderBy(desc(wholesaleOrder.createdAt));
    return rows.map((r) => ({
      id: r.id,
      shopId: r.shopId,
      wholesalerId: r.wholesalerId,
      lines: r.lines as WholesaleOrder["lines"],
      total: Number(r.total),
      status: r.status as WholesaleOrder["status"],
      rejectionReason: r.rejectionReason ?? undefined,
      createdAt: r.createdAt.toISOString(),
    }));
  }
  return getStore()
    .wholesaleOrders.filter((o) => o.wholesalerId === wholesalerId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listWholesaleRatesForWholesalerRepo(
  wholesalerId: string
): Promise<WholesaleRate[]> {
  if (getDataBackend() === "supabase") {
    const rows = await getDb()
      .select()
      .from(wholesaleRate)
      .where(eq(wholesaleRate.wholesalerId, wholesalerId))
      .orderBy(desc(wholesaleRate.validOn), desc(wholesaleRate.createdAt));
    return rows.map((r) => ({
      id: r.id,
      wholesalerId: r.wholesalerId,
      catalogItemId: r.catalogItemId,
      packSize: r.packSize,
      rate: Number(r.rate),
      validOn: r.validOn,
      source: r.source as WholesaleRate["source"],
      approved: r.approved,
      createdAt: r.createdAt.toISOString(),
    }));
  }
  return getStore()
    .wholesaleRates.filter((r) => r.wholesalerId === wholesalerId)
    .sort((a, b) => b.validOn.localeCompare(a.validOn) || b.createdAt.localeCompare(a.createdAt));
}

export async function decideWholesaleOrderRepo(
  wholesalerId: string,
  orderId: string,
  decision: "accepted" | "rejected" | "delivered",
  reason?: string
): Promise<WholesaleOrder | null> {
  if (getDataBackend() === "supabase") {
    const [updated] = await getDb()
      .update(wholesaleOrder)
      .set({
        status: decision,
        rejectionReason: decision === "rejected" ? reason || "होलसेलर ने मना किया" : null,
      })
      .where(and(eq(wholesaleOrder.id, orderId), eq(wholesaleOrder.wholesalerId, wholesalerId)))
      .returning();
    if (!updated) return null;
    return {
      id: updated.id,
      shopId: updated.shopId,
      wholesalerId: updated.wholesalerId,
      lines: updated.lines as WholesaleOrder["lines"],
      total: Number(updated.total),
      status: updated.status as WholesaleOrder["status"],
      rejectionReason: updated.rejectionReason ?? undefined,
      createdAt: updated.createdAt.toISOString(),
    };
  }
  const state = getStore();
  const order = state.wholesaleOrders.find(
    (o) => o.id === orderId && o.wholesalerId === wholesalerId
  );
  if (!order) return null;
  order.status = decision;
  if (decision === "rejected") {
    order.rejectionReason = reason || "होलसेलर ने मना किया";
  }
  saveStore(state);
  return order;
}

export async function upsertWholesaleRateRepo(params: {
  wholesalerId: string;
  catalogItemId: string;
  packSize: string;
  rate: number;
  validOn: string;
  source?: "admin" | "voice";
}): Promise<{ rate: WholesaleRate; created: boolean }> {
  const source = params.source || "admin";
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const existing = await db
      .select()
      .from(wholesaleRate)
      .where(
        and(
          eq(wholesaleRate.wholesalerId, params.wholesalerId),
          eq(wholesaleRate.catalogItemId, params.catalogItemId),
          eq(wholesaleRate.packSize, params.packSize)
        )
      )
      .limit(1);
    if (existing[0]) {
      const [row] = await db
        .update(wholesaleRate)
        .set({
          rate: String(params.rate),
          validOn: params.validOn,
          approved: true,
          source,
        })
        .where(eq(wholesaleRate.id, existing[0].id))
        .returning();
      return {
        created: false,
        rate: {
          id: row.id,
          wholesalerId: row.wholesalerId,
          catalogItemId: row.catalogItemId,
          packSize: row.packSize,
          rate: Number(row.rate),
          validOn: row.validOn,
          source: row.source as WholesaleRate["source"],
          approved: row.approved,
          createdAt: row.createdAt.toISOString(),
        },
      };
    }
    const [row] = await db
      .insert(wholesaleRate)
      .values({
        wholesalerId: params.wholesalerId,
        catalogItemId: params.catalogItemId,
        packSize: params.packSize,
        rate: String(params.rate),
        validOn: params.validOn,
        source,
        approved: true,
      })
      .returning();
    return {
      created: true,
      rate: {
        id: row.id,
        wholesalerId: row.wholesalerId,
        catalogItemId: row.catalogItemId,
        packSize: row.packSize,
        rate: Number(row.rate),
        validOn: row.validOn,
        source: row.source as WholesaleRate["source"],
        approved: row.approved,
        createdAt: row.createdAt.toISOString(),
      },
    };
  }
  const state = getStore();
  const existing = state.wholesaleRates.find(
    (r) =>
      r.wholesalerId === params.wholesalerId &&
      r.catalogItemId === params.catalogItemId &&
      r.packSize === params.packSize
  );
  if (existing) {
    existing.rate = params.rate;
    existing.validOn = params.validOn;
    existing.approved = true;
    existing.source = source;
    saveStore(state);
    return { created: false, rate: existing };
  }
  const created: WholesaleRate = {
    id: makeId("wr"),
    wholesalerId: params.wholesalerId,
    catalogItemId: params.catalogItemId,
    packSize: params.packSize,
    rate: params.rate,
    validOn: params.validOn,
    source,
    approved: true,
    createdAt: new Date().toISOString(),
  };
  state.wholesaleRates.push(created);
  saveStore(state);
  return { created: true, rate: created };
}
