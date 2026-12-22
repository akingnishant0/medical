"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/** Shared building blocks so every page looks like one app. */

export function PageHeader({
  emoji,
  title,
  subtitle,
  action,
}: {
  emoji?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-3 animate-rise">
      <div className="min-w-0">
        <h1 className="text-[1.45rem] sm:text-2xl font-bold text-stone-900 leading-tight flex items-center gap-2">
          {emoji && <span aria-hidden className="text-2xl">{emoji}</span>}
          <span>{title}</span>
        </h1>
        {subtitle && <p className="text-sm text-muted mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`bg-white rounded-3xl border border-line shadow-card ${className}`}>{children}</div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-bold text-[1.05rem] text-stone-900">{children}</h2>
      {action}
    </div>
  );
}

export function Chip({
  active,
  onClick,
  children,
  className = "",
}: {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-semibold whitespace-nowrap transition cursor-pointer border ${
        active
          ? "bg-stone-900 text-white border-stone-900 shadow-card"
          : "bg-white text-stone-700 border-line hover:border-orange-300"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function StockBadge({ maybe, hi, en, lang }: { maybe: boolean; hi?: string; en?: string; lang: string }) {
  return maybe ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
      {lang === "hi" ? hi || "शायद उपलब्ध" : en || "Maybe in stock"}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-trust-soft text-trust text-[11px] font-bold">
      <span className="w-1.5 h-1.5 rounded-full bg-trust" />
      {lang === "hi" ? "उपलब्ध" : "In stock"}
    </span>
  );
}

export function OpenBadge({ open, lang }: { open: boolean; lang: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
        open ? "bg-trust-soft text-trust" : "bg-stone-100 text-stone-500"
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${open ? "bg-trust animate-pulse" : "bg-stone-400"}`} />
      {open ? (lang === "hi" ? "अभी खुली" : "Open now") : lang === "hi" ? "बंद" : "Closed"}
    </span>
  );
}

export function DemoTag({ lang }: { lang: string }) {
  return (
    <span
      title={lang === "hi" ? "नमूना जानकारी, असली लिस्टिंग नहीं" : "Sample data, not a real listing"}
      className="px-1.5 py-0.5 rounded-md bg-stone-100 text-stone-500 text-[10px] font-bold tracking-wide"
    >
      {lang === "hi" ? "डेमो" : "DEMO"}
    </span>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-2xl ${className}`} />;
}

export function CardSkeletons({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white rounded-3xl border border-line p-4 space-y-3">
          <div className="flex gap-3">
            <Skeleton className="w-12 h-12 rounded-2xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  emoji,
  title,
  body,
  actionHref,
  actionLabel,
}: {
  emoji: string;
  title: string;
  body?: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="text-center py-10 px-6 rounded-3xl border-2 border-dashed border-orange-200 bg-white/60 animate-pop">
      <div className="text-5xl mb-3 animate-float inline-block" aria-hidden>
        {emoji}
      </div>
      <h3 className="font-bold text-stone-900">{title}</h3>
      {body && <p className="text-sm text-muted mt-1 max-w-sm mx-auto">{body}</p>}
      {actionHref && actionLabel && (
        <Link
          href={actionHref}
          className="inline-flex mt-4 px-4 py-2.5 rounded-2xl bg-brand text-white text-sm font-bold shadow-card hover:bg-brand-dark"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

/** Coloured round tile with an emoji or initial, used as a shop "logo". */
export function ShopAvatar({ name, emoji, className = "" }: { name: string; emoji?: string; className?: string }) {
  const palettes = [
    "from-orange-400 to-rose-500",
    "from-amber-400 to-orange-500",
    "from-emerald-400 to-teal-600",
    "from-sky-400 to-indigo-500",
    "from-fuchsia-400 to-purple-600",
  ];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const grad = palettes[h % palettes.length];
  return (
    <span
      aria-hidden
      className={`shrink-0 w-12 h-12 rounded-2xl bg-gradient-to-br ${grad} text-white flex items-center justify-center text-xl font-bold shadow-card ${className}`}
    >
      {emoji || name.trim().charAt(0)}
    </span>
  );
}

export function KmPill({ km, lang }: { km: number; lang: string }) {
  const walkMin = Math.max(1, Math.round((km / 4.5) * 60));
  return (
    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-stone-700">
      📍 {km} km
      {km <= 2 && (
        <span className="text-muted font-normal">
          • 🚶 {walkMin} {lang === "hi" ? "मिनट" : "min"}
        </span>
      )}
    </span>
  );
}
