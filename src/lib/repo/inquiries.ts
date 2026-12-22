import { getDataBackend, getPool } from "@/db";
import { getStore, makeId, saveStore } from "@/lib/store";
import { normalizePhone } from "@/lib/security";
import type { ShopInquiry, ShopInquiryKind, ShopInquiryStatus } from "@/lib/types";

interface DbInquiryRow {
  id: string;
  shop_id: string;
  kind: ShopInquiryKind;
  contact_name: string;
  contact_phone: string;
  preferred_time: string | null;
  note: string | null;
  status: ShopInquiryStatus;
  created_at: Date;
  closed_at: Date | null;
}

function mapDbInquiry(r: DbInquiryRow): ShopInquiry {
  return {
    id: r.id,
    shopId: r.shop_id,
    kind: r.kind,
    contactName: r.contact_name,
    contactPhone: r.contact_phone,
    preferredTime: r.preferred_time,
    note: r.note,
    status: r.status,
    createdAt: r.created_at.toISOString(),
    closedAt: r.closed_at ? r.closed_at.toISOString() : null,
  };
}

export async function createShopInquiryRepo(input: {
  shopId: string;
  kind: ShopInquiryKind;
  contactName: string;
  contactPhone: string;
  preferredTime?: string | null;
  note?: string | null;
}): Promise<ShopInquiry> {
  const phone = normalizePhone(input.contactPhone);
  const note = input.note ? input.note.trim().slice(0, 200) : null;
  const preferredTime = input.preferredTime ? input.preferredTime.trim().slice(0, 80) : null;

  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbInquiryRow>(
      `INSERT INTO public.shop_inquiry (shop_id, kind, contact_name, contact_phone, preferred_time, note, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'new')
       RETURNING *`,
      [input.shopId, input.kind, input.contactName.trim(), phone, preferredTime, note]
    );
    return mapDbInquiry(res.rows[0]);
  }

  const state = getStore();
  if (!state.shopInquiries) state.shopInquiries = [];
  const created: ShopInquiry = {
    id: makeId("inq"),
    shopId: input.shopId,
    kind: input.kind,
    contactName: input.contactName.trim(),
    contactPhone: phone,
    preferredTime,
    note,
    status: "new",
    createdAt: new Date().toISOString(),
    closedAt: null,
  };
  state.shopInquiries.unshift(created);
  saveStore(state);
  return created;
}

export async function listShopInquiriesRepo(shopId: string): Promise<ShopInquiry[]> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbInquiryRow>(
      `SELECT * FROM public.shop_inquiry WHERE shop_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [shopId]
    );
    return res.rows.map(mapDbInquiry);
  }
  const state = getStore();
  return (state.shopInquiries || [])
    .filter((i) => i.shopId === shopId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 100);
}

export async function updateShopInquiryStatusRepo(
  shopId: string,
  inquiryId: string,
  status: ShopInquiryStatus
): Promise<ShopInquiry | null> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<DbInquiryRow>(
      `UPDATE public.shop_inquiry
       SET status = $3,
           closed_at = CASE WHEN $3 = 'closed' THEN NOW() ELSE NULL END
       WHERE id = $1 AND shop_id = $2
       RETURNING *`,
      [inquiryId, shopId, status]
    );
    return res.rows[0] ? mapDbInquiry(res.rows[0]) : null;
  }

  const state = getStore();
  const list = state.shopInquiries || [];
  const item = list.find((i) => i.id === inquiryId && i.shopId === shopId);
  if (!item) return null;
  item.status = status;
  item.closedAt = status === "closed" ? new Date().toISOString() : null;
  saveStore(state);
  return item;
}
