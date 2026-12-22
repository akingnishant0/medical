/**
 * Building blocks for the 5 public page templates (medical store, wholesaler, hospital, clinic, lab, ambulance).
 * No hooks here, so these work in both server pages (/w/[id]) and client pages (/s/[slug]).
 */
import type { ReactNode } from "react";
import {
  Phone,
  MessageCircle,
  MapPin,
  Clock,
  ShieldCheck,
  BadgeCheck,
  CalendarCheck,
  Siren,
  Pill,
  FlaskConical,
  Stethoscope,
  ExternalLink,
  Star,
  Activity,
  Truck,
  Ambulance,
  HeartPulse,
} from "lucide-react";
import type { ShopThemeDef } from "@/lib/shop-themes";

export type ActionIcon = "call" | "whatsapp" | "directions" | "book" | "emergency" | "inquiry";

export interface StoreAction {
  key: string;
  label: string;
  icon: ActionIcon;
  href?: string;
  onClick?: () => void;
  external?: boolean;
  primary?: boolean;
}

export interface StoreStat {
  label: string;
  value: string;
  sub?: string;
}

export type BadgeTone = "ok" | "warn" | "danger" | "info";

export interface StoreBadge {
  label: string;
  tone: BadgeTone;
}

export type StoreKind = "pharmacy" | "wholesaler" | "hospital" | "clinic" | "lab" | "ambulance" | "other";

export interface StoreHeroProps {
  theme: ShopThemeDef;
  kind: StoreKind;
  name: string;
  kindLabel: string;
  address: string;
  hoursLabel: string;
  open: boolean;
  openLabel: string;
  tagline: string;
  badges: StoreBadge[];
  actions: StoreAction[];
  stats: StoreStat[];
  verifiedCount: number;
  licenceHref?: string;
  rating?: { value: number; count: number } | null;
  photoUrl?: string | null;
  topRight?: ReactNode;
  search?: ReactNode;
}

const ICONS: Record<ActionIcon, typeof Phone> = {
  call: Phone,
  whatsapp: MessageCircle,
  directions: MapPin,
  book: CalendarCheck,
  emergency: Siren,
  inquiry: MessageCircle,
};

const KIND_ICON: Record<StoreKind, typeof Pill> = {
  pharmacy: Pill,
  wholesaler: Truck,
  hospital: HeartPulse,
  clinic: Stethoscope,
  lab: FlaskConical,
  ambulance: Ambulance,
  other: Activity,
};

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

function toneCls(theme: ShopThemeDef, tone: BadgeTone): string {
  if (theme.dark) {
    return {
      ok: "bg-green-500/15 text-green-300 border border-green-500/30",
      warn: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
      danger: "bg-red-500/20 text-red-200 border border-red-500/40",
      info: "bg-sky-500/15 text-sky-200 border border-sky-500/30",
    }[tone];
  }
  return {
    ok: "bg-emerald-100 text-emerald-800",
    warn: "bg-amber-100 text-amber-900",
    danger: "bg-red-100 text-red-800",
    info: "bg-sky-100 text-sky-900",
  }[tone];
}

export function ActionButton({
  action,
  className,
  iconCls = "w-4 h-4",
  hideLabel = false,
}: {
  action: StoreAction;
  className: string;
  iconCls?: string;
  hideLabel?: boolean;
}) {
  const Icon = ICONS[action.icon];
  const inner = (
    <>
      <Icon className={cx(iconCls, "shrink-0")} aria-hidden />
      {hideLabel ? <span className="sr-only">{action.label}</span> : <span>{action.label}</span>}
    </>
  );
  if (action.href) {
    return (
      <a
        href={action.href}
        target={action.external ? "_blank" : undefined}
        rel={action.external ? "noreferrer" : undefined}
        className={className}
      >
        {inner}
      </a>
    );
  }
  return (
    <button type="button" onClick={action.onClick} className={cx(className, "cursor-pointer")}>
      {inner}
    </button>
  );
}

function Monogram({ theme, name, kind, photoUrl, size = "md" }: { theme: ShopThemeDef; name: string; kind: StoreKind; photoUrl?: string | null; size?: "md" | "lg" }) {
  const dim = size === "lg" ? "w-20 h-20 text-3xl" : "w-12 h-12 text-xl";
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photoUrl} alt={name} className={cx(dim, "object-cover shrink-0 border border-black/5", theme.hero === "minimal" ? "rounded-full" : "rounded-2xl")} />
    );
  }
  const Icon = KIND_ICON[kind];
  const letter = name.trim().charAt(0).toUpperCase() || "M";
  const map: Record<string, string> = {
    care: "bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-2xl",
    clinic: "bg-white text-sky-700 rounded-xl ring-1 ring-sky-100",
    trust: "bg-[#0F1F3D] text-[#E9D7A1] rounded-full ring-2 ring-[#C9A24B]",
    minimal: "bg-slate-900 text-white rounded-full",
    night: "bg-green-500 text-[#05210F] rounded-2xl",
  };
  return (
    <span className={cx(dim, map[theme.hero], "relative inline-flex items-center justify-center font-extrabold shrink-0", theme.fontHeading)}>
      {letter}
      <span className={cx("absolute -bottom-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center ring-2", theme.dark ? "bg-[#0B1220] ring-[#0B1220] text-green-400" : "bg-white ring-white text-emerald-600")}>
        <Icon className="w-3.5 h-3.5" aria-hidden />
      </span>
    </span>
  );
}

function VerifiedLink({ theme, count, href, light = false }: { theme: ShopThemeDef; count: number; href?: string; light?: boolean }) {
  if (count <= 0) return null;
  return (
    <a
      href={href || "#licences"}
      className={cx(
        "inline-flex items-center gap-1 text-[11px] font-bold hover:underline",
        light ? "text-white" : theme.dark ? "text-green-300" : "text-emerald-700"
      )}
    >
      <BadgeCheck className="w-3.5 h-3.5" aria-hidden /> {count} लाइसेंस सत्यापित
    </a>
  );
}

function RatingPill({ rating, light = false }: { rating?: { value: number; count: number } | null; light?: boolean }) {
  if (!rating || rating.count < 3) return null;
  return (
    <span className={cx("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold", light ? "bg-white/15 text-white" : "bg-amber-100 text-amber-900")}>
      <Star className="w-3 h-3 fill-current" aria-hidden /> {rating.value} ({rating.count})
    </span>
  );
}

function EcgLine({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 40" className={className} fill="none" aria-hidden>
      <path
        className="ecg-line"
        d="M0 20 H70 L80 20 L88 6 L98 34 L108 12 L116 20 H150 L158 14 L166 20 H240"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Hero: 5 layouts                                                      */
/* ------------------------------------------------------------------ */

export function StoreHero(props: StoreHeroProps) {
  switch (props.theme.hero) {
    case "clinic":
      return <HeroClinic {...props} />;
    case "trust":
      return <HeroTrust {...props} />;
    case "minimal":
      return <HeroMinimal {...props} />;
    case "night":
      return <HeroNight {...props} />;
    default:
      return <HeroCare {...props} />;
  }
}

/** 1. Care Green: rounded friendly banner, pill buttons, three soft stat bubbles. */
function HeroCare(p: StoreHeroProps) {
  const { theme } = p;
  return (
    <section className="space-y-3">
      <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 text-white p-5 sm:p-7 shadow-lift">
        <div className="absolute inset-0 bg-cross-grid opacity-60" aria-hidden />
        <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-white/10" aria-hidden />
        <div className="absolute right-6 bottom-4 w-24 h-24 rounded-full bg-white/10" aria-hidden />
        <div className="relative space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Monogram theme={theme} name={p.name} kind={p.kind} photoUrl={p.photoUrl} />
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-50/90">{p.kindLabel}</p>
                <h1 translate="no" className={cx("text-2xl sm:text-3xl font-extrabold leading-tight break-words", theme.fontHeading)}>
                  {p.name}
                </h1>
              </div>
            </div>
            {p.topRight}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={cx("px-3 py-1 rounded-full text-xs font-bold", p.open ? "bg-white text-emerald-700" : "bg-black/20 text-white")}>
              ● {p.openLabel}
            </span>
            {p.badges.map((b) => (
              <span key={b.label} className="px-3 py-1 rounded-full text-xs font-bold bg-white/15 text-white">
                {b.label}
              </span>
            ))}
            <RatingPill rating={p.rating} light />
          </div>
          <p className="text-sm text-emerald-50 max-w-xl">{p.tagline}</p>
          <div className="flex flex-wrap gap-2">
            {p.actions.map((a, i) => (
              <ActionButton
                key={a.key}
                action={a}
                className={cx(
                  "min-h-[46px] inline-flex items-center gap-2 px-5 rounded-full text-sm font-bold transition tap-scale",
                  a.icon === "emergency"
                    ? "bg-red-600 text-white"
                    : i === 0
                      ? "bg-white text-emerald-800 shadow-card"
                      : "bg-white/15 hover:bg-white/25 text-white"
                )}
              />
            ))}
          </div>
        </div>
      </div>
      {p.search}
      <div className="grid grid-cols-3 gap-2">
        {p.stats.slice(0, 3).map((s) => (
          <div key={s.label} className="rounded-3xl bg-white border border-emerald-100 p-3 text-center shadow-card">
            <div className={cx("text-sm sm:text-base font-extrabold text-emerald-800 leading-tight", theme.fontHeading)}>{s.value}</div>
            <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{s.label}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-emerald-600" aria-hidden /> {p.address}
        </span>
        <VerifiedLink theme={theme} count={p.verifiedCount} href={p.licenceHref} />
      </div>
    </section>
  );
}

/** 2. Clinic Blue: hospital header band, 4 square quick actions, hours panel. */
function HeroClinic(p: StoreHeroProps) {
  const { theme } = p;
  return (
    <section className="rounded-xl overflow-hidden bg-white border border-sky-100 shadow-card">
      <div className="relative bg-sky-700 text-white px-4 sm:px-6 pt-5 pb-14">
        <EcgLine className="absolute right-3 top-3 w-40 h-8 text-sky-300/60" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Monogram theme={theme} name={p.name} kind={p.kind} photoUrl={p.photoUrl} />
            <div className="min-w-0">
              <h1 translate="no" className="text-xl sm:text-2xl font-bold leading-tight break-words">
                {p.name}
              </h1>
              <p className="text-xs text-sky-100 mt-0.5">{p.kindLabel}</p>
            </div>
          </div>
          {p.topRight}
        </div>
      </div>
      <div className="px-3 sm:px-5 -mt-10 relative">
        <div className="grid grid-cols-4 gap-2">
          {p.actions.slice(0, 4).map((a) => (
            <ActionButton
              key={a.key}
              action={a}
              iconCls="w-5 h-5"
              className={cx(
                "flex flex-col items-center justify-center gap-1 min-h-[76px] rounded-lg text-[11px] sm:text-xs font-semibold text-center leading-tight shadow-card border transition tap-scale px-1",
                a.icon === "emergency"
                  ? "bg-red-600 border-red-600 text-white"
                  : a.primary
                    ? "bg-sky-600 border-sky-600 text-white"
                    : "bg-white border-sky-100 text-sky-900 hover:bg-sky-50"
              )}
            />
          ))}
        </div>
      </div>
      <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            <span className={cx("px-2.5 py-1 rounded-md text-[11px] font-bold", p.open ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600")}>
              {p.openLabel}
            </span>
            {p.badges.map((b) => (
              <span key={b.label} className={cx("px-2.5 py-1 rounded-md text-[11px] font-bold", toneCls(theme, b.tone))}>
                {b.label}
              </span>
            ))}
            <RatingPill rating={p.rating} />
          </div>
          <p className="text-sm text-slate-600">{p.tagline}</p>
          <p className="text-xs text-slate-500 inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" aria-hidden /> {p.address}
          </p>
        </div>
        <div className="rounded-lg bg-sky-50 border border-sky-100 p-3 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wide text-sky-800 inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" aria-hidden /> समय
          </div>
          <div className="text-sm font-bold text-sky-950">{p.hoursLabel}</div>
          <VerifiedLink theme={theme} count={p.verifiedCount} href={p.licenceHref} />
        </div>
      </div>
      {p.stats.length > 0 && (
        <div className="grid grid-cols-3 border-t border-sky-100 divide-x divide-sky-100">
          {p.stats.slice(0, 3).map((s) => (
            <div key={s.label} className="px-2 py-3 text-center">
              <div className="text-sm font-bold text-sky-900 leading-tight">{s.value}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>
      )}
      {p.search && <div className="px-4 pb-4 sm:px-5">{p.search}</div>}
    </section>
  );
}

/** 3. Premium Navy: full dark hero, serif heading, gold rule, counters row. */
function HeroTrust(p: StoreHeroProps) {
  const { theme } = p;
  return (
    <section className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl bg-[#0F1F3D] text-white px-5 py-7 sm:px-9 sm:py-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_10%,rgb(201_162_75/0.28),transparent_45%)]" aria-hidden />
        <div className="relative space-y-4">
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.2em] uppercase text-[#E9D7A1]">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden /> {p.kindLabel}
            </span>
            {p.topRight}
          </div>
          <div className="flex items-center gap-4">
            <Monogram theme={theme} name={p.name} kind={p.kind} photoUrl={p.photoUrl} size="lg" />
            <div className="min-w-0">
              <h1 translate="no" className={cx("text-3xl sm:text-4xl font-bold leading-tight break-words", theme.fontHeading)}>
                {p.name}
              </h1>
              <div className="mt-2 h-px w-24 bg-gradient-to-r from-[#C9A24B] to-transparent" aria-hidden />
            </div>
          </div>
          <p className="text-sm text-slate-300 max-w-xl">{p.tagline}</p>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className={cx("px-3 py-1 rounded-md border", p.open ? "border-emerald-400/50 text-emerald-300" : "border-white/20 text-slate-300")}>
              {p.openLabel} · {p.hoursLabel}
            </span>
            {p.badges.map((b) => (
              <span key={b.label} className="px-3 py-1 rounded-md border border-[#C9A24B]/50 text-[#E9D7A1]">
                {b.label}
              </span>
            ))}
            <RatingPill rating={p.rating} light />
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {p.actions.map((a, i) => (
              <ActionButton
                key={a.key}
                action={a}
                className={cx(
                  "min-h-[46px] inline-flex items-center gap-2 px-5 rounded-md text-sm font-semibold transition tap-scale",
                  a.icon === "emergency"
                    ? "bg-red-600 text-white"
                    : i === 0
                      ? "bg-[#C9A24B] hover:bg-[#D8B562] text-[#0F1F3D]"
                      : "border border-white/25 hover:bg-white/10 text-white"
                )}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 rounded-2xl bg-white border border-[#E7E1D3] divide-x divide-[#ECE6D8]">
        {p.stats.slice(0, 3).map((s) => (
          <div key={s.label} className="px-2 py-4 text-center">
            <div className={cx("text-base sm:text-lg font-bold text-[#0F1F3D] leading-tight", theme.fontHeading)}>{s.value}</div>
            <div className="text-[10px] uppercase tracking-wider text-[#8A8371] mt-1">{s.label}</div>
          </div>
        ))}
      </div>
      <p className="px-1 text-xs text-[#6B6656] inline-flex items-center gap-1.5">
        <MapPin className="w-3.5 h-3.5 text-[#8A6A1F] shrink-0" aria-hidden /> {p.address}
      </p>
      {p.search}
    </section>
  );
}

/** 4. Minimal White: centred monogram and name, big type, plain text buttons. */
function HeroMinimal(p: StoreHeroProps) {
  const { theme } = p;
  return (
    <section className="text-center space-y-4 pt-2 pb-5">
      <div className="flex justify-end">{p.topRight}</div>
      <div className="flex justify-center">
        <Monogram theme={theme} name={p.name} kind={p.kind} photoUrl={p.photoUrl} size="lg" />
      </div>
      <div className="space-y-1">
        <p className="text-[11px] tracking-[0.25em] uppercase text-slate-400">{p.kindLabel}</p>
        <h1 translate="no" className={cx("text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight break-words", theme.fontHeading)}>
          {p.name}
        </h1>
      </div>
      <p className="text-sm text-slate-500 max-w-md mx-auto">{p.tagline}</p>
      <div className="flex flex-wrap justify-center items-center gap-x-4 gap-y-1 text-xs text-slate-600">
        <span className={cx("font-semibold", p.open ? "text-teal-700" : "text-slate-500")}>● {p.openLabel}</span>
        <span>{p.hoursLabel}</span>
        {p.badges.map((b) => (
          <span key={b.label} className="text-slate-700">{b.label}</span>
        ))}
        <RatingPill rating={p.rating} />
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {p.actions.map((a, i) => (
          <ActionButton
            key={a.key}
            action={a}
            className={cx(
              "min-h-[44px] inline-flex items-center gap-2 px-5 rounded-full text-sm font-semibold transition tap-scale",
              a.icon === "emergency"
                ? "bg-red-600 text-white"
                : i === 0
                  ? "bg-slate-900 text-white hover:bg-black"
                  : "border border-slate-300 text-slate-900 hover:bg-slate-50"
            )}
          />
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 pt-2">
        {p.stats.slice(0, 3).map((s) => (
          <div key={s.label}>
            <div className={cx("text-base font-extrabold text-slate-900", theme.fontHeading)}>{s.value}</div>
            <div className="text-[11px] text-slate-400">{s.label}</div>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-500 inline-flex items-center gap-1.5 justify-center">
        <MapPin className="w-3.5 h-3.5" aria-hidden /> {p.address}
      </p>
      <div>
        <VerifiedLink theme={theme} count={p.verifiedCount} href={p.licenceHref} />
      </div>
      {p.search && <div className="max-w-md mx-auto text-left">{p.search}</div>}
    </section>
  );
}

/** 5. 24x7 Emergency: dark, huge call button first, live status board. */
function HeroNight(p: StoreHeroProps) {
  const { theme } = p;
  const callAction = p.actions.find((a) => a.icon === "call");
  const rest = p.actions.filter((a) => a !== callAction);
  return (
    <section className="space-y-3">
      <div className="rounded-2xl bg-[#111A2E] border border-[#1E2A44] p-4 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Monogram theme={theme} name={p.name} kind={p.kind} photoUrl={p.photoUrl} />
            <div className="min-w-0">
              <h1 translate="no" className="text-xl sm:text-2xl font-extrabold text-white leading-tight break-words">
                {p.name}
              </h1>
              <p className="text-xs text-slate-400">{p.kindLabel}</p>
            </div>
          </div>
          {p.topRight}
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-[#0B1220] border border-[#1E2A44] px-4 py-3">
          <span className="relative flex h-3 w-3 shrink-0">
            {p.open && <span className="absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-60 animate-ping" />}
            <span className={cx("relative inline-flex rounded-full h-3 w-3", p.open ? "bg-green-400" : "bg-slate-500")} />
          </span>
          <div className="min-w-0">
            <div className={cx("text-base font-extrabold", p.open ? "text-green-400" : "text-slate-300")}>{p.openLabel}</div>
            <div className="text-xs text-slate-400">{p.hoursLabel}</div>
          </div>
          <EcgLine className="ml-auto w-24 h-6 text-green-500/70 shrink-0" />
        </div>
        {callAction && (
          <ActionButton
            action={callAction}
            iconCls="w-6 h-6"
            className="w-full min-h-[60px] inline-flex items-center justify-center gap-3 rounded-xl bg-green-500 hover:bg-green-400 text-[#05210F] text-lg font-extrabold tap-scale"
          />
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {rest.map((a) => (
            <ActionButton
              key={a.key}
              action={a}
              className={cx(
                "min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold tap-scale",
                a.icon === "emergency" ? "bg-red-600 text-white" : "bg-[#1A2540] hover:bg-[#22304F] text-slate-100 border border-[#2A3A5E]"
              )}
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {p.badges.map((b) => (
            <span key={b.label} className={cx("px-2.5 py-1 rounded-lg text-[11px] font-bold", toneCls(theme, b.tone))}>
              {b.label}
            </span>
          ))}
          <RatingPill rating={p.rating} />
        </div>
        <p className="text-sm text-slate-300">{p.tagline}</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {p.stats.slice(0, 3).map((s) => (
          <div key={s.label} className="rounded-xl bg-[#111A2E] border border-[#1E2A44] p-3">
            <div className="text-sm font-extrabold text-green-400 leading-tight">{s.value}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-green-400 shrink-0" aria-hidden /> {p.address}
        </span>
        <VerifiedLink theme={theme} count={p.verifiedCount} href={p.licenceHref} />
      </div>
      {p.search}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Sections                                                             */
/* ------------------------------------------------------------------ */

export function SectionCard({
  theme,
  title,
  icon,
  right,
  children,
  id,
  className,
}: {
  theme: ShopThemeDef;
  title?: ReactNode;
  icon?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
}) {
  const minimal = theme.hero === "minimal";
  return (
    <section id={id} className={cx(theme.cardCls, theme.radiusCls, minimal ? "pt-5 pb-2" : "p-4 sm:p-5", "space-y-3 scroll-mt-20", className)}>
      {(title || right) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {title && (
            <h2
              className={cx(
                "flex items-center gap-2",
                theme.titleCls,
                theme.fontHeading,
                minimal ? "text-lg font-extrabold" : theme.hero === "trust" ? "text-lg font-bold" : "text-base font-extrabold"
              )}
            >
              {icon}
              {title}
            </h2>
          )}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export interface CatalogEntry {
  key: string;
  title: string;
  sub?: string;
  price?: number | null;
  mrp?: number | null;
  priceLabel?: string;
  badge?: StoreBadge;
  href?: string;
  hrefLabel?: string;
  icon?: "pill" | "test" | "service" | "truck";
}

const ENTRY_ICON = { pill: Pill, test: FlaskConical, service: Stethoscope, truck: Truck } as const;

function PriceTag({ theme, e }: { theme: ShopThemeDef; e: CatalogEntry }) {
  if (e.priceLabel) return <span className={cx("font-extrabold text-sm", theme.accentTextCls)}>{e.priceLabel}</span>;
  const price = e.price ?? e.mrp;
  if (price === null || price === undefined) return null;
  const discount = e.price != null && e.mrp != null && e.price < e.mrp;
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className={cx("font-extrabold text-sm tabular-nums", theme.accentTextCls)}>₹{price}</span>
      {discount && <span className={cx("text-[11px] line-through tabular-nums", theme.mutedCls)}>₹{e.mrp}</span>}
    </span>
  );
}

export function CatalogView({ theme, entries }: { theme: ShopThemeDef; entries: CatalogEntry[] }) {
  const linkBtn = (e: CatalogEntry, extra = "") =>
    e.href ? (
      <a href={e.href} target="_blank" rel="noreferrer" className={cx("inline-flex items-center justify-center text-center text-[11px] font-bold px-3 py-2", theme.btnRadiusCls, theme.accentBtnCls, extra)}>
        {e.hrefLabel || "WhatsApp पर पूछें"}
      </a>
    ) : null;

  if (theme.catalog === "rows") {
    return (
      <div className={cx("divide-y rounded-lg border overflow-hidden", theme.dividerCls, "divide-sky-100")}>
        {entries.map((e) => {
          const Icon = ENTRY_ICON[e.icon || "pill"];
          return (
            <div key={e.key} className="flex items-center gap-3 px-3 py-2.5 bg-white">
              <span className="w-9 h-9 rounded-md bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className={cx("text-sm font-semibold truncate", theme.titleCls)}>{e.title}</div>
                <div className={cx("text-[11px] truncate", theme.mutedCls)}>
                  {e.badge && <span className={cx("mr-1.5 px-1.5 py-px rounded text-[10px] font-bold", toneCls(theme, e.badge.tone))}>{e.badge.label}</span>}
                  {e.sub}
                </div>
              </div>
              <div className="text-right shrink-0 space-y-1">
                <PriceTag theme={theme} e={e} />
                {e.href && (
                  <a href={e.href} target="_blank" rel="noreferrer" className="block text-[11px] font-bold text-sky-700 hover:underline">
                    {e.hrefLabel || "पूछें"} →
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (theme.catalog === "list") {
    return (
      <ul className="divide-y divide-slate-100">
        {entries.map((e) => (
          <li key={e.key} className="py-3 flex items-baseline gap-3">
            <div className="min-w-0 flex-1">
              <div className={cx("text-[15px] font-semibold text-slate-900", theme.fontHeading)}>{e.title}</div>
              <div className="text-xs text-slate-400">
                {e.sub}
                {e.badge && <span className="ml-2 text-teal-700">· {e.badge.label}</span>}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <PriceTag theme={theme} e={e} />
              {e.href && (
                <a href={e.href} target="_blank" rel="noreferrer" className="block text-[11px] font-semibold text-slate-900 underline underline-offset-4">
                  {e.hrefLabel || "पूछें"}
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
    );
  }

  if (theme.catalog === "cards") {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {entries.map((e) => (
          <div key={e.key} className="rounded-xl border border-[#ECE6D8] bg-[#FBFAF6] p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className={cx("font-bold text-[15px] leading-snug text-[#0F1F3D]", theme.fontHeading)}>{e.title}</div>
                <div className="text-[11px] text-[#8A8371] mt-0.5">{e.sub}</div>
              </div>
              {e.badge && <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F3EEDF] text-[#6B5418]">{e.badge.label}</span>}
            </div>
            <div className="h-px bg-gradient-to-r from-[#C9A24B]/60 to-transparent" aria-hidden />
            <div className="flex items-center justify-between gap-2">
              <PriceTag theme={theme} e={e} />
              {linkBtn(e)}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (theme.catalog === "tiles") {
    return (
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
        {entries.map((e) => (
          <div key={e.key} className="rounded-xl bg-[#0F1729] border border-[#1E2A44] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-1">
              {e.badge ? <span className={cx("px-1.5 py-0.5 rounded text-[10px] font-bold", toneCls(theme, e.badge.tone))}>{e.badge.label}</span> : <span />}
              <PriceTag theme={theme} e={e} />
            </div>
            <div className="text-sm font-bold text-white leading-snug line-clamp-2">{e.title}</div>
            <div className="text-[11px] text-slate-400 truncate">{e.sub}</div>
            {e.href && (
              <a href={e.href} target="_blank" rel="noreferrer" className="mt-auto text-center text-[11px] font-bold py-2 rounded-lg bg-[#1A2540] text-green-300 border border-[#2A3A5E]">
                {e.hrefLabel || "पूछें"}
              </a>
            )}
          </div>
        ))}
      </div>
    );
  }

  // grid (Care Green)
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {entries.map((e) => {
        const Icon = ENTRY_ICON[e.icon || "pill"];
        return (
          <div key={e.key} className="rounded-3xl bg-white border border-emerald-100 p-3 flex flex-col gap-2 hover:shadow-card transition">
            <div className="relative h-20 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 flex items-center justify-center">
              <Icon className="w-8 h-8 text-emerald-500" aria-hidden />
              {e.badge && <span className={cx("absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold", toneCls(theme, e.badge.tone))}>{e.badge.label}</span>}
            </div>
            <div className={cx("text-xs font-bold leading-snug line-clamp-2 text-emerald-950", theme.fontHeading)}>{e.title}</div>
            <div className="text-[11px] text-slate-500 truncate">{e.sub}</div>
            <div className="mt-auto space-y-2">
              <PriceTag theme={theme} e={e} />
              {linkBtn(e, "w-full")}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function FilterChips({
  theme,
  options,
  active,
  onPick,
}: {
  theme: ShopThemeDef;
  options: Array<{ id: string; label: string }>;
  active: string;
  onPick: (id: string) => void;
}) {
  return (
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onPick(o.id)}
          className={cx("shrink-0 px-3 py-1.5 text-xs font-bold cursor-pointer", theme.btnRadiusCls === "rounded-none" ? "rounded-full" : theme.btnRadiusCls, active === o.id ? theme.chipActiveCls : theme.chipIdleCls)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export interface LicenceEntry {
  id: string;
  title: string;
  number?: string | null;
  authority?: string | null;
  validTill?: string | null;
  verified: boolean;
  statusLabel: string;
  fileUrl?: string | null;
}

/** Licences / verification block. Shown on every template. */
export function LicencePanel({
  theme,
  entries,
  heading = "लाइसेंस और सर्टिफ़िकेट",
  emptyText = "अभी कोई पब्लिक दस्तावेज़ नहीं जोड़ा गया है।",
  note = "आधार, PAN जैसे निजी नंबर इस पेज पर कभी नहीं दिखाए जाते।",
  children,
}: {
  theme: ShopThemeDef;
  entries: LicenceEntry[];
  heading?: string;
  emptyText?: string;
  note?: string;
  children?: ReactNode;
}) {
  const verified = entries.filter((e) => e.verified).length;
  return (
    <SectionCard
      theme={theme}
      id="licences"
      title={heading}
      icon={<ShieldCheck className={cx("w-5 h-5", theme.dark ? "text-green-400" : theme.hero === "trust" ? "text-[#8A6A1F]" : "text-emerald-600")} aria-hidden />}
      right={
        entries.length > 0 ? (
          <span className={cx("px-2.5 py-1 rounded-full text-[11px] font-bold", verified > 0 ? toneCls(theme, "ok") : toneCls(theme, "warn"))}>
            {verified}/{entries.length} सत्यापित
          </span>
        ) : null
      }
    >
      {children}
      {entries.length === 0 ? (
        children ? null : <p className={cx("text-xs", theme.mutedCls)}>{emptyText}</p>
      ) : (
        <div className={cx("grid gap-2", theme.hero === "minimal" ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2")}>
          {entries.map((d) => (
            <div key={d.id} className={cx(theme.tileCls, "rounded-xl p-3 space-y-1 text-xs")}>
              <div className="flex items-start justify-between gap-2">
                <div className={cx("font-bold", theme.titleCls)}>{d.title}</div>
                <span className={cx("shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold", toneCls(theme, d.verified ? "ok" : "warn"))}>
                  {d.verified && <BadgeCheck className="w-3 h-3" aria-hidden />}
                  {d.statusLabel}
                </span>
              </div>
              {d.number && <div className={cx("font-mono text-[11px]", theme.mutedCls)}>नंबर: {d.number}</div>}
              {d.authority && <div className={cx("text-[11px]", theme.mutedCls)}>{d.authority}</div>}
              {d.validTill && <div className={cx("text-[11px]", theme.mutedCls)}>मान्य: {d.validTill} तक</div>}
              {d.fileUrl && (
                <a href={d.fileUrl} target="_blank" rel="noreferrer" className={cx("inline-flex items-center gap-1 font-semibold hover:underline", theme.accentTextCls)}>
                  फ़ाइल देखें <ExternalLink className="w-3 h-3" aria-hidden />
                </a>
              )}
            </div>
          ))}
        </div>
      )}
      {note && <p className={cx("text-[11px]", theme.mutedCls)}>{note}</p>}
    </SectionCard>
  );
}

export function InfoTiles({ theme, items }: { theme: ShopThemeDef; items: Array<{ label: string; value: ReactNode; mono?: boolean }> }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
      {items.map((it) => (
        <div key={it.label} className={cx(theme.tileCls, "rounded-xl p-3 text-xs")}>
          <div className={cx("text-[11px]", theme.mutedCls)}>{it.label}</div>
          <div className={cx("font-bold mt-0.5", theme.titleCls, it.mono && "font-mono")}>{it.value}</div>
        </div>
      ))}
    </div>
  );
}

export function MapCard({ theme, title, embedUrl, directionsUrl }: { theme: ShopThemeDef; title: string; embedUrl: string | null; directionsUrl: string }) {
  return (
    <SectionCard
      theme={theme}
      title="नक्शा"
      icon={<MapPin className={cx("w-5 h-5", theme.accentTextCls)} aria-hidden />}
      right={
        <a href={directionsUrl} target="_blank" rel="noreferrer" className={cx("text-xs font-semibold inline-flex items-center gap-1 hover:underline", theme.accentTextCls)}>
          रास्ता देखें <ExternalLink className="w-3 h-3" aria-hidden />
        </a>
      }
    >
      {embedUrl ? (
        <iframe title={title} src={embedUrl} className={cx("w-full h-56 border-0", theme.hero === "minimal" ? "" : "rounded-xl", theme.dark && "opacity-90 invert-[0.9] hue-rotate-180")} loading="lazy" />
      ) : (
        <p className={cx("text-xs", theme.mutedCls)}>नक्शे की लोकेशन अभी नहीं जोड़ी गई है।</p>
      )}
    </SectionCard>
  );
}

export function MobileActionBar({ theme, actions }: { theme: ShopThemeDef; actions: StoreAction[] }) {
  if (actions.length === 0) return null;
  return (
    <div className={cx("md:hidden fixed bottom-0 inset-x-0 z-40 px-3 py-2 flex items-center gap-2 shadow-lg pb-[max(0.5rem,env(safe-area-inset-bottom))]", theme.barCls)}>
      {actions.slice(0, 3).map((a, i) => (
        <ActionButton
          key={a.key}
          action={a}
          className={cx(
            "min-h-[48px] inline-flex items-center justify-center gap-1.5 text-sm font-bold tap-scale",
            theme.btnRadiusCls === "rounded-full" ? "rounded-full" : "rounded-xl",
            i === 0 ? cx("flex-1", theme.barPrimaryCls) : cx("px-4", theme.barSecondaryCls)
          )}
        />
      ))}
    </div>
  );
}
