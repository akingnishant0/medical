import { createHash, randomBytes } from "node:crypto";
import { getDataBackend, getPool } from "@/db";
import { getStore, makeId, saveStore } from "@/lib/store";
import { normalizePhone } from "@/lib/security";
import type {
  ShopBooking,
  ShopBookingItem,
  ShopBookingKind,
  ShopBookingMode,
  ShopBookingStatus,
  ShopReview,
} from "@/lib/types";

export function hashBookingToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function generateBookingToken(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString("base64url");
  return { rawToken, tokenHash: hashBookingToken(rawToken) };
}

interface DbBookingRow {
  id: string;
  shop_id: string;
  kind: ShopBookingKind;
  mode: ShopBookingMode;
  resource_id: string | null;
  resource_name_snapshot: string | null;
  items: ShopBookingItem[];
  booking_date: string | Date | null;
  slot_start: string | null;
  window_label: string | null;
  contact_name: string;
  contact_phone: string;
  booked_for: "self" | "family" | null;
  locality: string | null;
  landmark: string | null;
  status: ShopBookingStatus;
  proposed_date: string | Date | null;
  proposed_slot: string | null;
  proposed_window: string | null;
  shop_note: string | null;
  consent_version: string;
  consent_at: Date;
  status_token_hash: string;
  created_at: Date;
  updated_at: Date;
  purge_after: string | Date;
}

function fmtDateOnly(d: string | Date | null | undefined): string | null {
  if (!d) return null;
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  return String(d).slice(0, 10);
}

function mapDbBooking(r: DbBookingRow): ShopBooking {
  return {
    id: r.id,
    shopId: r.shop_id,
    kind: r.kind,
    mode: r.mode,
    resourceId: r.resource_id,
    resourceNameSnapshot: r.resource_name_snapshot,
    items: Array.isArray(r.items) ? r.items : [],
    bookingDate: fmtDateOnly(r.booking_date),
    slotStart: r.slot_start ? String(r.slot_start).slice(0, 5) : null,
    windowLabel: r.window_label,
    contactName: r.contact_name,
    contactPhone: r.contact_phone,
    bookedFor: r.booked_for,
    locality: r.locality,
    landmark: r.landmark,
    status: r.status,
    proposedDate: fmtDateOnly(r.proposed_date),
    proposedSlot: r.proposed_slot ? String(r.proposed_slot).slice(0, 5) : null,
    proposedWindow: r.proposed_window,
    shopNote: r.shop_note,
    consentVersion: r.consent_version,
    consentAt: r.consent_at.toISOString(),
    statusTokenHash: r.status_token_hash,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
    purgeAfter: fmtDateOnly(r.purge_after) || "",
  };
}

export const ACTIVE_BOOKING_STATUSES: ShopBookingStatus[] = ["requested", "confirmed", "rescheduled"];

export async function listShopBookingsRepo(shopId: string): Promise<ShopBooking[]> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbBookingRow>(
      `SELECT * FROM public.shop_booking WHERE shop_id = $1 ORDER BY booking_date DESC NULLS LAST, slot_start ASC NULLS LAST, created_at DESC LIMIT 300`,
      [shopId]
    );
    return res.rows.map(mapDbBooking);
  }
  const state = getStore();
  return (state.shopBookings || [])
    .filter((b) => b.shopId === shopId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function countPhoneBookingsForRateLimitRepo(
  shopId: string,
  phone: string,
  todayDateStr: string
): Promise<{ activeForShop: number; todayTotal: number }> {
  const norm = normalizePhone(phone);
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{ active_shop: string; today_total: string }>(
      `SELECT
        COUNT(*) FILTER (
          WHERE shop_id = $1 AND contact_phone = $2
            AND status IN ('requested', 'confirmed', 'rescheduled')
            AND (booking_date IS NULL OR booking_date >= $3::date)
        ) AS active_shop,
        COUNT(*) FILTER (
          WHERE contact_phone = $2 AND created_at >= ($3::date)::timestamptz - interval '5 hours 30 minutes'
        ) AS today_total
       FROM public.shop_booking`,
      [shopId, norm, todayDateStr]
    );
    return {
      activeForShop: Number(res.rows[0]?.active_shop || 0),
      todayTotal: Number(res.rows[0]?.today_total || 0),
    };
  }
  const state = getStore();
  const list = state.shopBookings || [];
  const activeForShop = list.filter(
    (b) =>
      b.shopId === shopId &&
      b.contactPhone === norm &&
      ACTIVE_BOOKING_STATUSES.includes(b.status) &&
      (!b.bookingDate || b.bookingDate >= todayDateStr)
  ).length;
  const todayTotal = list.filter(
    (b) => b.contactPhone === norm && b.createdAt.slice(0, 10) === todayDateStr
  ).length;
  return { activeForShop, todayTotal };
}

export async function createShopBookingWithCapacityLockRepo(params: {
  shopId: string;
  kind: ShopBookingKind;
  mode: ShopBookingMode;
  resourceId?: string | null;
  resourceNameSnapshot?: string | null;
  items?: ShopBookingItem[];
  bookingDate?: string | null;
  slotStart?: string | null;
  windowLabel?: string | null;
  contactName: string;
  contactPhone: string;
  bookedFor?: "self" | "family" | null;
  locality?: string | null;
  landmark?: string | null;
  consentVersion: string;
  maxCapacity: number;
}): Promise<{ ok: true; booking: ShopBooking; rawToken: string } | { ok: false; code: "SLOT_FULL" }> {
  const phone = normalizePhone(params.contactPhone);
  const { rawToken, tokenHash } = generateBookingToken();
  const now = new Date();
  const baseDate = params.bookingDate ? new Date(`${params.bookingDate}T00:00:00Z`) : now;
  const purgeDate = new Date(baseDate.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const lockKey = `${params.shopId}:${params.resourceId || ""}:${params.bookingDate || ""}:${params.slotStart || params.windowLabel || ""}`;
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [lockKey]);

      if (params.mode !== "none" && params.bookingDate) {
        const capRes = await client.query<{ cnt: string }>(
          `SELECT COUNT(*) AS cnt FROM public.shop_booking
           WHERE shop_id = $1
             AND COALESCE(resource_id, '') = COALESCE($2, '')
             AND booking_date = $3::date
             AND status IN ('requested', 'confirmed', 'rescheduled')
             AND (
               ($4::text IS NOT NULL AND slot_start = $4::time)
               OR ($5::text IS NOT NULL AND window_label = $5)
             )`,
          [
            params.shopId,
            params.resourceId || null,
            params.bookingDate,
            params.slotStart || null,
            params.windowLabel || null,
          ]
        );
        if (Number(capRes.rows[0]?.cnt || 0) >= params.maxCapacity) {
          await client.query("ROLLBACK");
          return { ok: false, code: "SLOT_FULL" };
        }
      }

      const ins = await client.query<DbBookingRow>(
        `INSERT INTO public.shop_booking (
          shop_id, kind, mode, resource_id, resource_name_snapshot, items,
          booking_date, slot_start, window_label, contact_name, contact_phone,
          booked_for, locality, landmark, status, consent_version, consent_at,
          status_token_hash, purge_after
        ) VALUES (
          $1, $2, $3, $4, $5, $6::jsonb,
          $7::date, $8::time, $9, $10, $11,
          $12, $13, $14, 'requested', $15, $16,
          $17, $18::date
        ) RETURNING *`,
        [
          params.shopId,
          params.kind,
          params.mode,
          params.resourceId || null,
          params.resourceNameSnapshot || null,
          JSON.stringify((params.items || []).slice(0, 10)),
          params.bookingDate || null,
          params.slotStart || null,
          params.windowLabel || null,
          params.contactName.trim(),
          phone,
          params.bookedFor || null,
          params.locality ? params.locality.trim().slice(0, 80) : null,
          params.landmark ? params.landmark.trim().slice(0, 120) : null,
          params.consentVersion,
          now.toISOString(),
          tokenHash,
          purgeDate,
        ]
      );
      await client.query("COMMIT");
      return { ok: true, booking: mapDbBooking(ins.rows[0]), rawToken };
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }

  const state = getStore();
  if (!state.shopBookings) state.shopBookings = [];
  if (params.mode !== "none" && params.bookingDate) {
    const used = state.shopBookings.filter(
      (b) =>
        b.shopId === params.shopId &&
        (b.resourceId || "") === (params.resourceId || "") &&
        b.bookingDate === params.bookingDate &&
        ACTIVE_BOOKING_STATUSES.includes(b.status) &&
        ((params.slotStart && b.slotStart === params.slotStart) ||
          (params.windowLabel && b.windowLabel === params.windowLabel))
    ).length;
    if (used >= params.maxCapacity) {
      return { ok: false, code: "SLOT_FULL" };
    }
  }

  const created: ShopBooking = {
    id: makeId("bkg"),
    shopId: params.shopId,
    kind: params.kind,
    mode: params.mode,
    resourceId: params.resourceId || null,
    resourceNameSnapshot: params.resourceNameSnapshot || null,
    items: (params.items || []).slice(0, 10),
    bookingDate: params.bookingDate || null,
    slotStart: params.slotStart || null,
    windowLabel: params.windowLabel || null,
    contactName: params.contactName.trim(),
    contactPhone: phone,
    bookedFor: params.bookedFor || null,
    locality: params.locality ? params.locality.trim().slice(0, 80) : null,
    landmark: params.landmark ? params.landmark.trim().slice(0, 120) : null,
    status: "requested",
    proposedDate: null,
    proposedSlot: null,
    proposedWindow: null,
    shopNote: null,
    consentVersion: params.consentVersion,
    consentAt: now.toISOString(),
    statusTokenHash: tokenHash,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    purgeAfter: purgeDate,
  };
  state.shopBookings.unshift(created);
  saveStore(state);
  return { ok: true, booking: created, rawToken };
}

export async function findBookingByTokenRepo(rawToken: string): Promise<ShopBooking | null> {
  const tokenHash = hashBookingToken(rawToken);
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbBookingRow>(
      `SELECT * FROM public.shop_booking WHERE status_token_hash = $1 LIMIT 1`,
      [tokenHash]
    );
    return res.rows[0] ? mapDbBooking(res.rows[0]) : null;
  }
  return (getStore().shopBookings || []).find((b) => b.statusTokenHash === tokenHash) || null;
}

export async function findBookingByIdForShopRepo(shopId: string, bookingId: string): Promise<ShopBooking | null> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbBookingRow>(
      `SELECT * FROM public.shop_booking WHERE id = $1 AND shop_id = $2 LIMIT 1`,
      [bookingId, shopId]
    );
    return res.rows[0] ? mapDbBooking(res.rows[0]) : null;
  }
  return (getStore().shopBookings || []).find((b) => b.id === bookingId && b.shopId === shopId) || null;
}

export async function updateBookingStatusRepo(
  bookingId: string,
  patch: {
    status: ShopBookingStatus;
    proposedDate?: string | null;
    proposedSlot?: string | null;
    proposedWindow?: string | null;
    shopNote?: string | null;
  }
): Promise<ShopBooking | null> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbBookingRow>(
      `UPDATE public.shop_booking
       SET status = $2,
           proposed_date = COALESCE($3::date, proposed_date),
           proposed_slot = COALESCE($4::time, proposed_slot),
           proposed_window = COALESCE($5, proposed_window),
           shop_note = COALESCE($6, shop_note),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        bookingId,
        patch.status,
        patch.proposedDate || null,
        patch.proposedSlot || null,
        patch.proposedWindow || null,
        patch.shopNote ? patch.shopNote.slice(0, 120) : null,
      ]
    );
    return res.rows[0] ? mapDbBooking(res.rows[0]) : null;
  }
  const state = getStore();
  const item = (state.shopBookings || []).find((b) => b.id === bookingId);
  if (!item) return null;
  item.status = patch.status;
  if (patch.proposedDate !== undefined) item.proposedDate = patch.proposedDate;
  if (patch.proposedSlot !== undefined) item.proposedSlot = patch.proposedSlot;
  if (patch.proposedWindow !== undefined) item.proposedWindow = patch.proposedWindow;
  if (patch.shopNote !== undefined) item.shopNote = patch.shopNote ? patch.shopNote.slice(0, 120) : null;
  item.updatedAt = new Date().toISOString();
  saveStore(state);
  return item;
}

export async function createShopReviewRepo(input: {
  bookingId: string;
  shopId: string;
  rating: number;
  comment?: string | null;
}): Promise<ShopReview> {
  const cleanComment = input.comment ? input.comment.trim().slice(0, 200) : null;
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      booking_id: string;
      shop_id: string;
      rating: number;
      comment: string | null;
      hidden: boolean;
      created_at: Date;
    }>(
      `INSERT INTO public.shop_review (booking_id, shop_id, rating, comment)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [input.bookingId, input.shopId, input.rating, cleanComment]
    );
    const r = res.rows[0];
    return {
      id: r.id,
      bookingId: r.booking_id,
      shopId: r.shop_id,
      rating: r.rating,
      comment: r.comment,
      hidden: r.hidden,
      createdAt: r.created_at.toISOString(),
    };
  }
  const state = getStore();
  if (!state.shopReviews) state.shopReviews = [];
  if (state.shopReviews.some((r) => r.bookingId === input.bookingId)) {
    throw new Error("DUPLICATE_REVIEW");
  }
  const created: ShopReview = {
    id: makeId("rev"),
    bookingId: input.bookingId,
    shopId: input.shopId,
    rating: input.rating,
    comment: cleanComment,
    hidden: false,
    createdAt: new Date().toISOString(),
  };
  state.shopReviews.unshift(created);
  saveStore(state);
  return created;
}

export async function findReviewByBookingIdRepo(bookingId: string): Promise<ShopReview | null> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      booking_id: string;
      shop_id: string;
      rating: number;
      comment: string | null;
      hidden: boolean;
      created_at: Date;
    }>(`SELECT * FROM public.shop_review WHERE booking_id = $1 LIMIT 1`, [bookingId]);
    const r = res.rows[0];
    return r
      ? {
          id: r.id,
          bookingId: r.booking_id,
          shopId: r.shop_id,
          rating: r.rating,
          comment: r.comment,
          hidden: r.hidden,
          createdAt: r.created_at.toISOString(),
        }
      : null;
  }
  return (getStore().shopReviews || []).find((r) => r.bookingId === bookingId) || null;
}

export async function getShopReviewSummaryRepo(
  shopId: string
): Promise<{ rating: number | null; reviewsCount: number }> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{ cnt: string; avg_rating: string | null }>(
      `SELECT COUNT(*) AS cnt, ROUND(AVG(rating)::numeric, 1) AS avg_rating
       FROM public.shop_review WHERE shop_id = $1 AND hidden = false`,
      [shopId]
    );
    const cnt = Number(res.rows[0]?.cnt || 0);
    return {
      reviewsCount: cnt,
      rating: cnt >= 3 && res.rows[0]?.avg_rating ? Number(res.rows[0].avg_rating) : null,
    };
  }
  const visible = (getStore().shopReviews || []).filter((r) => r.shopId === shopId && !r.hidden);
  const cnt = visible.length;
  if (cnt < 3) return { reviewsCount: cnt, rating: null };
  const avg = visible.reduce((sum, r) => sum + r.rating, 0) / cnt;
  return { reviewsCount: cnt, rating: Number(avg.toFixed(1)) };
}

export async function listVisibleShopReviewsRepo(shopId: string): Promise<Array<{ id: string; rating: number; comment: string | null; createdAt: string }>> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{ id: string; rating: number; comment: string | null; created_at: Date }>(
      `SELECT id, rating, comment, created_at FROM public.shop_review WHERE shop_id = $1 AND hidden = false ORDER BY created_at DESC LIMIT 20`,
      [shopId]
    );
    return res.rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.created_at.toISOString(),
    }));
  }
  return (getStore().shopReviews || [])
    .filter((r) => r.shopId === shopId && !r.hidden)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 20)
    .map((r) => ({ id: r.id, rating: r.rating, comment: r.comment ?? null, createdAt: r.createdAt }));
}
