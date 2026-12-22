import { createHash, randomBytes } from "node:crypto";
import { getDataBackend, getPool } from "@/db";
import { getStore, makeId, saveStore } from "@/lib/store";
import { normalizePhone } from "@/lib/security";
import type { ShopAppointment, ShopAppointmentStatus } from "@/lib/types";

export function hashAppointmentToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function generateAppointmentToken(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString("base64url");
  return { rawToken, tokenHash: hashAppointmentToken(rawToken) };
}

export const ACTIVE_APPOINTMENT_STATUSES: ShopAppointmentStatus[] = [
  "requested",
  "confirmed",
  "rescheduled",
];

interface DbApptRow {
  id: string;
  shop_id: string;
  doctor_id: string;
  doctor_name_snapshot: string | null;
  department: string | null;
  appt_date: string | Date;
  slot_start: string;
  slot_minutes: number;
  contact_name: string;
  contact_phone: string;
  booked_for: "self" | "family" | null;
  status: ShopAppointmentStatus;
  proposed_date: string | Date | null;
  proposed_slot: string | null;
  hospital_note: string | null;
  consent_version: string;
  consent_at: Date;
  status_token_hash: string;
  created_at: Date;
  updated_at: Date;
  purge_after: string | Date;
}

function fmtDate(d: string | Date | null | undefined): string | null {
  if (!d) return null;
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  return String(d).slice(0, 10);
}

function mapDbAppt(r: DbApptRow): ShopAppointment {
  return {
    id: r.id,
    shopId: r.shop_id,
    doctorId: r.doctor_id,
    doctorNameSnapshot: r.doctor_name_snapshot,
    department: r.department,
    apptDate: fmtDate(r.appt_date) || "",
    slotStart: String(r.slot_start).slice(0, 5),
    slotMinutes: Number(r.slot_minutes),
    contactName: r.contact_name,
    contactPhone: r.contact_phone,
    bookedFor: r.booked_for,
    status: r.status,
    proposedDate: fmtDate(r.proposed_date),
    proposedSlot: r.proposed_slot ? String(r.proposed_slot).slice(0, 5) : null,
    hospitalNote: r.hospital_note,
    consentVersion: r.consent_version,
    consentAt: r.consent_at.toISOString(),
    statusTokenHash: r.status_token_hash,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
    purgeAfter: fmtDate(r.purge_after) || "",
  };
}

export async function listShopAppointmentsRepo(shopId: string): Promise<ShopAppointment[]> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbApptRow>(
      `SELECT * FROM public.shop_appointment WHERE shop_id = $1 ORDER BY appt_date DESC, slot_start ASC LIMIT 300`,
      [shopId]
    );
    return res.rows.map(mapDbAppt);
  }
  return (getStore().shopAppointments || [])
    .filter((a) => a.shopId === shopId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function getBookedSlotCountsForDoctorRepo(
  shopId: string,
  doctorId: string
): Promise<Map<string, number>> {
  const list = await listShopAppointmentsRepo(shopId);
  const counts = new Map<string, number>();
  for (const a of list) {
    if (a.doctorId !== doctorId) continue;
    if (!ACTIVE_APPOINTMENT_STATUSES.includes(a.status)) continue;
    const key = `${a.apptDate}|${a.slotStart.slice(0, 5)}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

export async function countPhoneAppointmentsForRateLimitRepo(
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
            AND appt_date >= $3::date
        ) AS active_shop,
        COUNT(*) FILTER (
          WHERE contact_phone = $2 AND created_at >= ($3::date)::timestamptz - interval '5 hours 30 minutes'
        ) AS today_total
       FROM public.shop_appointment`,
      [shopId, norm, todayDateStr]
    );
    return {
      activeForShop: Number(res.rows[0]?.active_shop || 0),
      todayTotal: Number(res.rows[0]?.today_total || 0),
    };
  }
  const list = getStore().shopAppointments || [];
  const activeForShop = list.filter(
    (a) =>
      a.shopId === shopId &&
      a.contactPhone === norm &&
      ACTIVE_APPOINTMENT_STATUSES.includes(a.status) &&
      a.apptDate >= todayDateStr
  ).length;
  const todayTotal = list.filter(
    (a) => a.contactPhone === norm && a.createdAt.slice(0, 10) === todayDateStr
  ).length;
  return { activeForShop, todayTotal };
}

export async function createAppointmentWithLockRepo(params: {
  shopId: string;
  doctorId: string;
  doctorNameSnapshot: string;
  department?: string | null;
  apptDate: string;
  slotStart: string;
  slotMinutes: number;
  contactName: string;
  contactPhone: string;
  bookedFor: "self" | "family";
  consentVersion: string;
  maxPerSlot: number;
}): Promise<{ ok: true; appointment: ShopAppointment; rawToken: string } | { ok: false; code: "SLOT_FULL" }> {
  const phone = normalizePhone(params.contactPhone);
  const { rawToken, tokenHash } = generateAppointmentToken();
  const now = new Date();
  const purgeAfter = new Date(new Date(`${params.apptDate}T00:00:00Z`).getTime() + 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const lockKey = `appt:${params.shopId}:${params.doctorId}:${params.apptDate}:${params.slotStart}`;
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [lockKey]);

      const capRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM public.shop_appointment
         WHERE shop_id = $1 AND doctor_id = $2 AND appt_date = $3::date AND slot_start = $4::time
           AND status IN ('requested', 'confirmed', 'rescheduled')`,
        [params.shopId, params.doctorId, params.apptDate, params.slotStart]
      );
      if (Number(capRes.rows[0]?.cnt || 0) >= params.maxPerSlot) {
        await client.query("ROLLBACK");
        return { ok: false, code: "SLOT_FULL" };
      }

      const ins = await client.query<DbApptRow>(
        `INSERT INTO public.shop_appointment (
          shop_id, doctor_id, doctor_name_snapshot, department, appt_date, slot_start, slot_minutes,
          contact_name, contact_phone, booked_for, status, consent_version, consent_at, status_token_hash, purge_after
        ) VALUES (
          $1, $2, $3, $4, $5::date, $6::time, $7,
          $8, $9, $10, 'requested', $11, $12, $13, $14::date
        ) RETURNING *`,
        [
          params.shopId,
          params.doctorId,
          params.doctorNameSnapshot,
          params.department || null,
          params.apptDate,
          params.slotStart,
          params.slotMinutes,
          params.contactName.trim(),
          phone,
          params.bookedFor,
          params.consentVersion,
          now.toISOString(),
          tokenHash,
          purgeAfter,
        ]
      );
      await client.query("COMMIT");
      return { ok: true, appointment: mapDbAppt(ins.rows[0]), rawToken };
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }

  const state = getStore();
  if (!state.shopAppointments) state.shopAppointments = [];
  const used = state.shopAppointments.filter(
    (a) =>
      a.shopId === params.shopId &&
      a.doctorId === params.doctorId &&
      a.apptDate === params.apptDate &&
      a.slotStart === params.slotStart &&
      ACTIVE_APPOINTMENT_STATUSES.includes(a.status)
  ).length;
  if (used >= params.maxPerSlot) {
    return { ok: false, code: "SLOT_FULL" };
  }

  const created: ShopAppointment = {
    id: makeId("appt"),
    shopId: params.shopId,
    doctorId: params.doctorId,
    doctorNameSnapshot: params.doctorNameSnapshot,
    department: params.department || null,
    apptDate: params.apptDate,
    slotStart: params.slotStart,
    slotMinutes: params.slotMinutes,
    contactName: params.contactName.trim(),
    contactPhone: phone,
    bookedFor: params.bookedFor,
    status: "requested",
    proposedDate: null,
    proposedSlot: null,
    hospitalNote: null,
    consentVersion: params.consentVersion,
    consentAt: now.toISOString(),
    statusTokenHash: tokenHash,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    purgeAfter,
  };
  state.shopAppointments.unshift(created);
  saveStore(state);
  return { ok: true, appointment: created, rawToken };
}

export async function findAppointmentByTokenRepo(rawToken: string): Promise<ShopAppointment | null> {
  const tokenHash = hashAppointmentToken(rawToken);
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbApptRow>(
      `SELECT * FROM public.shop_appointment WHERE status_token_hash = $1 LIMIT 1`,
      [tokenHash]
    );
    return res.rows[0] ? mapDbAppt(res.rows[0]) : null;
  }
  return (getStore().shopAppointments || []).find((a) => a.statusTokenHash === tokenHash) || null;
}

export async function findAppointmentByIdForShopRepo(
  shopId: string,
  appointmentId: string
): Promise<ShopAppointment | null> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbApptRow>(
      `SELECT * FROM public.shop_appointment WHERE id = $1 AND shop_id = $2 LIMIT 1`,
      [appointmentId, shopId]
    );
    return res.rows[0] ? mapDbAppt(res.rows[0]) : null;
  }
  return (getStore().shopAppointments || []).find((a) => a.id === appointmentId && a.shopId === shopId) || null;
}

export async function updateAppointmentStatusRepo(
  appointmentId: string,
  patch: {
    status: ShopAppointmentStatus;
    proposedDate?: string | null;
    proposedSlot?: string | null;
    hospitalNote?: string | null;
  }
): Promise<ShopAppointment | null> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbApptRow>(
      `UPDATE public.shop_appointment
       SET status = $2,
           proposed_date = COALESCE($3::date, proposed_date),
           proposed_slot = COALESCE($4::time, proposed_slot),
           hospital_note = COALESCE($5, hospital_note),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        appointmentId,
        patch.status,
        patch.proposedDate || null,
        patch.proposedSlot || null,
        patch.hospitalNote ? patch.hospitalNote.slice(0, 120) : null,
      ]
    );
    return res.rows[0] ? mapDbAppt(res.rows[0]) : null;
  }
  const state = getStore();
  const appt = (state.shopAppointments || []).find((a) => a.id === appointmentId);
  if (!appt) return null;
  appt.status = patch.status;
  if (patch.proposedDate !== undefined) appt.proposedDate = patch.proposedDate;
  if (patch.proposedSlot !== undefined) appt.proposedSlot = patch.proposedSlot;
  if (patch.hospitalNote !== undefined) appt.hospitalNote = patch.hospitalNote ? patch.hospitalNote.slice(0, 120) : null;
  appt.updatedAt = new Date().toISOString();
  saveStore(state);
  return appt;
}
