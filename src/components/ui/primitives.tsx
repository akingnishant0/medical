"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { MapPin, Phone, ShieldCheck, X } from "lucide-react";
import { getCategoryConfig } from "@/config/categories";

export function CategoryTile({
  href,
  emoji,
  label,
  tintClass,
}: {
  href: string;
  emoji: string;
  label: string;
  tintClass?: string;
}) {
  return (
    <Link
      href={href}
      className={`rounded-2xl border border-[#DDEAEF] p-3 flex flex-col items-center justify-center text-center gap-1.5 min-h-[84px] shadow-card hover:shadow-lift transition ${
        tintClass || "bg-white text-[#0A5A72]"
      }`}
    >
      <span className="text-2xl" aria-hidden>
        {emoji}
      </span>
      <span className="text-xs font-bold leading-normal line-clamp-2">{label}</span>
    </Link>
  );
}

export function StatusChip({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "success" | "warning" | "danger" | "neutral";
}) {
  const cls =
    tone === "success"
      ? "bg-emerald-100 text-emerald-900"
      : tone === "warning"
        ? "bg-amber-100 text-amber-900"
        : tone === "danger"
          ? "bg-red-100 text-red-900"
          : "bg-slate-100 text-slate-800";
  return <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${cls}`}>{label}</span>;
}

export interface ShopCardData {
  id: string;
  slug?: string;
  name: string;
  category: string;
  categoryId?: string;
  area: string;
  address?: string;
  phone?: string;
  openNow?: boolean;
  homeDelivery?: boolean;
  distanceKm?: number;
  verified?: boolean;
  rating?: number | null;
  reviewsCount?: number;
  profile?: Record<string, unknown>;
  liveStatus?: Record<string, unknown>;
}

export function ShopCard({ shop }: { shop: ShopCardData }) {
  const cfg = getCategoryConfig(shop.categoryId || shop.category, shop.name);
  const fields = cfg.listingCard?.fields || [];
  const p = shop.profile || {};
  const live = shop.liveStatus || {};

  return (
    <div className="bg-white rounded-2xl border border-[#DDEAEF] p-4 shadow-card space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            href={`/s/${shop.slug || shop.id}`}
            translate="no"
            className="font-bold text-base text-[#0A5A72] hover:underline block truncate"
          >
            {shop.name}
          </Link>
          <p className="text-xs text-slate-600 truncate">
            {cfg.emoji} {cfg.labelHi} • {shop.area}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {shop.verified && (
            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-bold">
              <ShieldCheck className="w-3 h-3" /> सत्यापित
            </span>
          )}
          <StatusChip
            label={shop.openNow ? "खुला है" : "बंद"}
            tone={shop.openNow ? "success" : "neutral"}
          />
        </div>
      </div>

      {/* Config-driven listingCard highlights */}
      <div className="flex flex-wrap gap-1.5 text-xs">
        {fields.includes("emergencyOpen") && Boolean(live.emergencyOpen) && (
          <StatusChip label="इमरजेंसी चालू" tone="danger" />
        )}
        {fields.includes("availableToday") && (
          <StatusChip
            label={live.availableToday !== false ? "आज उपलब्ध" : "आज छुट्टी"}
            tone={live.availableToday !== false ? "success" : "warning"}
          />
        )}
        {fields.includes("foodType") && Boolean(p.foodType) && (
          <StatusChip
            label={p.foodType === "veg" ? "🟢 शुद्ध शाकाहारी" : "शाकाहारी व मांसाहारी"}
            tone="neutral"
          />
        )}
        {fields.includes("thaliPrice") && Boolean(p.thaliPrice) && (
          <StatusChip label={`थाली ₹${String(p.thaliPrice)}`} tone="neutral" />
        )}
        {fields.includes("todayFresh") && Array.isArray(p.todayFresh) && (p.todayFresh as string[]).length > 0 && (
          <StatusChip label={`आज ताज़ा: ${(p.todayFresh as string[])[0]}`} tone="success" />
        )}
        {fields.includes("vehicleDelivery") && Boolean(p.vehicleDelivery) && (
          <StatusChip label="गाड़ी से डिलीवरी" tone="success" />
        )}
        {fields.includes("homeDelivery") && Boolean(shop.homeDelivery) && (
          <StatusChip label="होम डिलीवरी" tone="success" />
        )}
        {typeof shop.reviewsCount === "number" && shop.reviewsCount >= 3 && shop.rating !== null && (
          <StatusChip label={`★ ${shop.rating} (${shop.reviewsCount})`} tone="warning" />
        )}
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
        <span className="inline-flex items-center gap-1 text-slate-600">
          <MapPin className="w-3.5 h-3.5" />
          {typeof shop.distanceKm === "number" ? `${shop.distanceKm} किमी` : shop.area}
        </span>
        <div className="flex items-center gap-2">
          {shop.phone && (
            <a
              href={`tel:${shop.phone}`}
              className="min-h-[36px] px-3 rounded-xl bg-slate-100 text-slate-900 font-bold inline-flex items-center gap-1"
            >
              <Phone className="w-3.5 h-3.5" /> कॉल
            </a>
          )}
          <Link
            href={`/s/${shop.slug || shop.id}`}
            className="min-h-[36px] px-3.5 rounded-xl bg-[#0A5A72] text-white font-bold inline-flex items-center"
          >
            देखें →
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ChipBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky top-0 z-20 max-w-full bg-[#F3F8F9]/95 backdrop-blur-sm py-2 flex gap-2 overflow-x-auto no-scrollbar">
      {children}
    </div>
  );
}

export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-4 pb-6 space-y-3 shadow-xl max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function FilterSheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} title="फ़िल्टर चुनें">
      {children}
    </BottomSheet>
  );
}

export function StickyCTA({ children }: { children: ReactNode }) {
  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 px-3 py-2 flex items-center gap-2 shadow-lg">
      {children}
    </div>
  );
}

export function DateChips({
  dates,
  selected,
  onSelect,
}: {
  dates: Array<{ date: string; label: string; disabled?: boolean }>;
  selected: string;
  onSelect: (d: string) => void;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {dates.map((d) => (
        <button
          key={d.date}
          type="button"
          disabled={d.disabled}
          onClick={() => onSelect(d.date)}
          className={`shrink-0 min-h-[48px] px-3.5 rounded-xl border text-sm font-semibold ${
            selected === d.date
              ? "bg-[#0A5A72] text-white border-[#0A5A72]"
              : d.disabled
                ? "bg-slate-100 text-slate-400 line-through"
                : "bg-white text-slate-800 border-slate-300"
          }`}
        >
          {d.label}
        </button>
      ))}
    </div>
  );
}

export function SlotGrid({
  slots,
  selected,
  onSelect,
}: {
  slots: Array<{ start: string; full?: boolean }>;
  selected: string;
  onSelect: (s: string) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {slots.map((s) => (
        <button
          key={s.start}
          type="button"
          disabled={s.full}
          onClick={() => onSelect(s.start)}
          className={`min-h-[48px] rounded-xl border text-sm font-bold ${
            s.full
              ? "bg-slate-100 text-slate-400 line-through"
              : selected === s.start
                ? "bg-[#0A5A72] text-white border-[#0A5A72]"
                : "bg-white text-slate-900 border-slate-300"
          }`}
        >
          {s.start}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ step, total, label }: { step: number; total: number; label: string }) {
  return (
    <p className="text-xs font-semibold text-[#0A5A72]">
      चरण {step} / {total} • {label}
    </p>
  );
}

export function RateRow({
  name,
  rateLabel,
  inCart,
  onToggle,
}: {
  name: string;
  rateLabel: string;
  inCart: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="p-3 rounded-2xl border border-slate-200 flex items-center justify-between gap-3">
      <div>
        <p className="font-bold text-base text-slate-900">{name}</p>
        <p className="text-sm font-semibold text-[#0A5A72]">{rateLabel}</p>
      </div>
      <button
        type="button"
        onClick={onToggle}
        className={`min-h-[44px] px-4 rounded-xl text-sm font-bold ${
          inCart ? "bg-slate-900 text-white" : "bg-[#E7F3F6] text-[#0A5A72]"
        }`}
      >
        {inCart ? "हटाएँ −" : "जोड़ें +"}
      </button>
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  ctaHref,
  ctaLabel,
}: {
  title: string;
  hint?: string;
  ctaHref?: string;
  ctaLabel?: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-[#DDEAEF] p-6 text-center space-y-2.5">
      <p className="text-base font-bold text-slate-800">{title}</p>
      {hint && <p className="text-sm text-slate-500">{hint}</p>}
      {ctaHref && ctaLabel && (
        <Link
          href={ctaHref}
          className="inline-flex min-h-[44px] px-5 items-center rounded-xl bg-[#0A5A72] text-white text-sm font-bold"
        >
          {ctaLabel}
        </Link>
      )}
    </div>
  );
}

export function Skeleton({ className = "h-24" }: { className?: string }) {
  return <div className={`rounded-2xl bg-slate-200/70 animate-pulse ${className}`} />;
}
