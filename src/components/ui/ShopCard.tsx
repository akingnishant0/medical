"use client";

import Image from "next/image";
import Link from "next/link";
import { MapPin, Phone, MessageCircle, Navigation, ShieldCheck, Star } from "lucide-react";
import { getCategoryConfig } from "@/config/categories";
import { useI18n } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";

export interface ShopCardPropsData {
  id: string;
  slug?: string;
  name: string;
  category: string;
  categoryId?: string;
  area: string;
  address?: string;
  phone?: string;
  photoUrl?: string | null;
  openingHours?: string;
  openNow?: boolean;
  homeDelivery?: boolean;
  distanceKm?: number;
  verifiedDocsCount?: number;
  verified?: boolean;
  rating?: number | null;
  reviewsCount?: number;
  unclaimed?: boolean;
  isWholesaler?: boolean;
  href?: string;
  createdAt?: string;
  location?: { lat: number; lng: number } | null;
}

export function formatIstHoursChip(
  openingHours?: string,
  nowUtc = new Date(),
  lang: "hi" | "en" = "hi"
): { label: string; open: boolean } {
  const raw = (openingHours || "").trim();
  if (!raw || raw === "00:00-23:59" || /24\s*[x*×/]?\s*7|24\s*घंटे/i.test(raw)) {
    return {
      label: raw ? (lang === "en" ? "Open 24×7" : "24 घंटे खुला") : lang === "en" ? "Hours unavailable" : "समय उपलब्ध नहीं",
      open: Boolean(raw),
    };
  }
  const m = raw.match(/^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/);
  if (!m) {
    return { label: raw, open: true };
  }
  const openMin = Number(m[1]) * 60 + Number(m[2]);
  const closeMin = Number(m[3]) * 60 + Number(m[4]);

  // Convert UTC to Asia/Kolkata (+05:30)
  const istMs = nowUtc.getTime() + 330 * 60 * 1000;
  const ist = new Date(istMs);
  const curMin = ist.getUTCHours() * 60 + ist.getUTCMinutes();

  const fmtTime = (h: number, min: number) => {
    const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
    const minStr = min ? `:${String(min).padStart(2, "0")}` : "";
    if (lang === "en") {
      const ampm = h >= 12 ? "PM" : "AM";
      return `${h12}${minStr} ${ampm}`;
    }
    const period = h >= 12 ? (h >= 20 ? "रात" : h >= 16 ? "शाम" : "दोपहर") : "सुबह";
    return `${period} ${h12}${minStr}`;
  };

  const isOpen =
    closeMin > openMin
      ? curMin >= openMin && curMin < closeMin
      : curMin >= openMin || curMin < closeMin;

  if (isOpen) {
    const closeStr = fmtTime(Number(m[3]), Number(m[4]));
    return { label: lang === "en" ? `Open now, till ${closeStr}` : `अभी खुली, ${closeStr} तक`, open: true };
  }
  const openStr = fmtTime(Number(m[1]), Number(m[2]));
  return { label: lang === "en" ? `Closed, opens ${openStr}` : `बंद, ${openStr} बजे खुलेगी`, open: false };
}

export function isShopNew(createdAt?: string, nowMs = Date.now()): boolean {
  if (!createdAt) return false;
  const ts = new Date(createdAt).getTime();
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts < 30 * 86_400_000;
}

export function ShopCard({ shop }: { shop: ShopCardPropsData }) {
  const { lang, t } = useI18n();
  const cfg = getCategoryConfig(shop.categoryId || shop.category, shop.name);
  const status = formatIstHoursChip(shop.openingHours, undefined, lang);
  const docsCount = shop.verifiedDocsCount ?? (shop.verified ? 1 : 0);
  const isNew = isShopNew(shop.createdAt);
  const showStars =
    typeof shop.reviewsCount === "number" && shop.reviewsCount >= 3 && shop.rating !== null && shop.rating !== undefined;
  const cleanPhone = (shop.phone || "").replace(/\D/g, "");
  const mapUrl = shop.location
    ? `https://www.google.com/maps/search/?api=1&query=${shop.location.lat},${shop.location.lng}`
    : shop.address || shop.area
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${shop.name} ${shop.address || shop.area}`)}`
      : null;

  const claimHref = `/vendor?claim=${encodeURIComponent(shop.name)}&cat=${encodeURIComponent(cfg.id)}&addr=${encodeURIComponent(shop.address || "")}`;
  const cardHref = shop.href
    ? shop.href
    : shop.unclaimed
      ? claimHref
      : `/s/${shop.slug || shop.id}`;

  const accentBar =
    cfg.id === "ambulance"
      ? "from-rose-600 to-red-500"
      : cfg.id === "health"
        ? "from-sky-600 to-blue-600"
        : "from-[var(--emerald)] to-teal-600";

  const avatarTint =
    cfg.id === "ambulance"
      ? "bg-rose-50 text-rose-700 border-rose-200"
      : cfg.id === "health"
        ? "bg-sky-50 text-sky-700 border-sky-200"
        : "bg-emerald-50 text-emerald-800 border-emerald-200";

  return (
    <article className="relative overflow-hidden bg-[var(--surface)] rounded-[var(--radius-card)] border border-[var(--border)] shadow-[var(--shadow-card)] p-4 pt-5 space-y-3 hover:border-[var(--navy)]/30 card-lift">
      <div className={`absolute top-0 inset-x-0 h-1 bg-gradient-to-r ${accentBar}`} aria-hidden />
      <Link
        href={cardHref}
        onClick={() =>
          trackEvent("business_profile_viewed", {
            category: cfg.id,
            entity_type: shop.isWholesaler ? "wholesaler" : "shop",
            source: "card",
          })
        }
        className="block space-y-3 group"
      >
        <div className="flex items-start gap-3.5">
          {shop.photoUrl ? (
            <div className="relative w-14 h-14 rounded-2xl overflow-hidden shrink-0 border border-[var(--border)]">
              <Image
                src={shop.photoUrl}
                alt={shop.name}
                fill
                sizes="56px"
                className="object-cover"
              />
            </div>
          ) : (
            <div
              className={`w-14 h-14 rounded-2xl shrink-0 flex flex-col items-center justify-center text-xl font-bold border ${avatarTint}`}
              aria-hidden
            >
              <span>{cfg.emoji}</span>
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span
                translate="no"
                className="font-bold text-base text-[var(--navy)] group-hover:underline block truncate"
              >
                {shop.name}
              </span>
              <span className="shrink-0 text-xs font-bold text-[var(--navy)]/80 group-hover:text-[var(--navy)]">
                {t("विवरण →", "Details →")}
              </span>
            </div>
            <p className="text-[13px] text-[var(--muted)] flex items-center gap-1.5 flex-wrap">
              <span>{shop.isWholesaler ? t("थोक विक्रेता (Wholesaler)", "Wholesaler") : lang === "en" ? cfg.labelEn : cfg.labelHi}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-0.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                {shop.area}
              </span>
              {typeof shop.distanceKm === "number" && (
                <>
                  <span>•</span>
                  <span className="tabular-nums font-semibold text-[var(--foreground)]">
                    {shop.distanceKm} {t("किमी", "km")}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Status & Trust Chips */}
        <div className="flex flex-wrap gap-1.5 text-[13px]">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold ${
              status.open
                ? "bg-[var(--emerald-soft)] text-[var(--emerald-dark)]"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            {status.open && <span className="w-2 h-2 rounded-full bg-[var(--emerald)] pulse-dot" aria-hidden />}
            {status.label}
          </span>
          {docsCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--emerald-soft)] text-[var(--emerald-dark)] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="tabular-nums">{docsCount}</span> {t("दस्तावेज़ जाँचे", "docs verified")}
            </span>
          )}
          {isNew && (
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--navy-soft)] text-[var(--navy)] font-semibold">
              {t("नया जुड़ा", "New")}
            </span>
          )}
          {showStars && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-900 font-semibold tabular-nums">
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              {shop.rating} ({shop.reviewsCount})
            </span>
          )}
          {shop.isWholesaler && (
            <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-900 font-semibold">
              🚛 थोक / डिस्ट्रीब्यूटर
            </span>
          )}
          {shop.unclaimed && (
            <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-900 font-semibold">
              {t("दुकानदार ने अभी दावा नहीं किया", "Unclaimed listing")}
            </span>
          )}
        </div>
      </Link>

      {/* Equal 48px action buttons (only when data exists) */}
      {(cleanPhone || mapUrl || shop.unclaimed) && (
        <div className="grid grid-cols-3 gap-2 pt-1">
          {shop.unclaimed ? (
            <Link
              href={claimHref}
              className="min-h-[48px] rounded-xl bg-[var(--navy)] text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5 tap-scale col-span-2"
            >
              {t("अपना स्टोर क्लेम करें", "Claim this store")}
            </Link>
          ) : null}

          {!shop.unclaimed && cleanPhone ? (
            <a
              href={`tel:${cleanPhone}`}
              onClick={() => trackEvent("phone_call_clicked", { category: cfg.id, source: "card" })}
              className="min-h-[48px] rounded-xl bg-[var(--navy-soft)] text-[var(--navy)] text-[13px] font-bold inline-flex items-center justify-center gap-1.5 tap-scale"
            >
              <Phone className="w-4 h-4" /> {t("कॉल", "Call")}
            </a>
          ) : null}

          {!shop.unclaimed && cleanPhone ? (
            <a
              href={`https://wa.me/${cleanPhone}`}
              target="_blank"
              rel="noreferrer"
              onClick={() => trackEvent("whatsapp_clicked", { category: cfg.id, source: "card" })}
              className="min-h-[48px] rounded-xl bg-[var(--emerald)] text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5 tap-scale"
            >
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </a>
          ) : null}

          {mapUrl ? (
            <a
              href={mapUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => trackEvent("directions_clicked", { category: cfg.id, source: "card" })}
              className="min-h-[48px] rounded-xl border border-[var(--border)] bg-white text-[var(--foreground)] text-[13px] font-bold inline-flex items-center justify-center gap-1.5 tap-scale"
            >
              <Navigation className="w-4 h-4" /> {t("रास्ता", "Directions")}
            </a>
          ) : null}
        </div>
      )}
    </article>
  );
}
