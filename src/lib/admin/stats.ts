import type { Shop } from "@/lib/types";
import type { BookingCountRow, LeadCountRow } from "@/lib/repo/controls";

const DAY = 86_400_000;

export interface CategoryCounts {
  categoryId: string;
  total: number;
  active: number;
  verificationPending: number;
  unclaimed: number;
  expiringIn7: number;
  expired: number;
}

export type ShopListStatus = "active" | "pending" | "unclaimed" | "expiring" | "expired" | "paused";

export function shopListStatus(shop: Shop, nowMs = Date.now()): ShopListStatus {
  if (shop.status === "unclaimed") return "unclaimed";
  if (shop.status === "paused") return "paused";
  if (shop.planStatus === "expired") return "expired";
  if (shop.planStatus === "active") {
    const until = shop.paidUntil ? new Date(shop.paidUntil).getTime() : null;
    if (until !== null && until < nowMs) return "expired";
    if (until !== null && until - nowMs <= 7 * DAY) return "expiring";
    return "active";
  }
  return "pending";
}

export function computeCategoryCounts(shops: Shop[], nowMs = Date.now()): CategoryCounts[] {
  const map = new Map<string, CategoryCounts>();
  for (const s of shops) {
    if (s.status === "deleted") continue;
    const cat = s.categoryId || "other";
    const row =
      map.get(cat) ||
      ({ categoryId: cat, total: 0, active: 0, verificationPending: 0, unclaimed: 0, expiringIn7: 0, expired: 0 } as CategoryCounts);
    row.total += 1;
    const st = shopListStatus(s, nowMs);
    if (st === "active") row.active += 1;
    else if (st === "expiring") {
      row.active += 1;
      row.expiringIn7 += 1;
    } else if (st === "pending") row.verificationPending += 1;
    else if (st === "unclaimed") row.unclaimed += 1;
    else if (st === "expired") row.expired += 1;
    map.set(cat, row);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

export function shopSubcategory(shop: Shop): string | null {
  const p = (shop.profile || {}) as Record<string, unknown>;
  const v = p.subtype ?? p.facilityType ?? p.serviceType ?? p.institutionType ?? null;
  return typeof v === "string" && v ? v : null;
}

export interface ShopFilter {
  categoryId?: string;
  subcategory?: string;
  status?: ShopListStatus;
  district?: string;
  plan?: string;
  q?: string;
}

export function filterShopsForAdmin(shops: Shop[], f: ShopFilter, nowMs = Date.now()): Shop[] {
  const q = f.q?.trim().toLowerCase();
  return shops.filter((s) => {
    if (s.status === "deleted") return false;
    if (f.categoryId && (s.categoryId || "other") !== f.categoryId) return false;
    if (f.subcategory && shopSubcategory(s) !== f.subcategory) return false;
    if (f.status && shopListStatus(s, nowMs) !== f.status) return false;
    if (f.district && (s.district || "").toLowerCase() !== f.district.toLowerCase()) return false;
    if (f.plan && (s.planStatus || "") !== f.plan) return false;
    if (q) {
      const hay = `${s.name} ${s.area} ${s.pincode || ""} ${s.district || ""} ${s.slug || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/** 9876543210 -> 98******10. Admin pages never show a full customer phone. */
export function maskPhone(phone?: string | null): string {
  const d = (phone || "").replace(/\D/g, "");
  if (d.length < 4) return "****";
  return `${d.slice(0, 2)}${"*".repeat(Math.max(2, d.length - 4))}${d.slice(-2)}`;
}

export interface BookingCountCell {
  day: string;
  categoryId: string;
  count: number;
}

export function countBookingsByDayAndCategory(
  rows: BookingCountRow[],
  shopCategory: Map<string, string>
): BookingCountCell[] {
  const m = new Map<string, BookingCountCell>();
  for (const r of rows) {
    const cat = shopCategory.get(r.shopId) || "other";
    const key = `${r.day}|${cat}`;
    const cell = m.get(key) || { day: r.day, categoryId: cat, count: 0 };
    cell.count += 1;
    m.set(key, cell);
  }
  return [...m.values()].sort((a, b) => b.day.localeCompare(a.day) || a.categoryId.localeCompare(b.categoryId));
}

export interface LeadCountCell {
  categoryId: string;
  stage: string;
  count: number;
}

/** Counts only: no lead names or phones ever leave this function. */
export function countLeadsByCategoryAndStage(
  rows: LeadCountRow[],
  shopCategory: Map<string, string>
): LeadCountCell[] {
  const m = new Map<string, LeadCountCell>();
  for (const r of rows) {
    const cat = shopCategory.get(r.shopId) || "other";
    const key = `${cat}|${r.stage}`;
    const cell = m.get(key) || { categoryId: cat, stage: r.stage, count: 0 };
    cell.count += 1;
    m.set(key, cell);
  }
  return [...m.values()].sort((a, b) => a.categoryId.localeCompare(b.categoryId) || a.stage.localeCompare(b.stage));
}
