"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Search,
  SlidersHorizontal,
  X,
  List,
  Map as MapIcon,
  Store,
  ArrowRight,
} from "lucide-react";
import { MAIN_BUSINESS_CATEGORIES } from "@/data/marketplace";
import { CategoryIcon } from "@/components/CategoryIcon";
import { useI18n } from "@/lib/i18n";
import { shopsQuery, useSearchRadius, useUserLocation } from "@/lib/location";
import { ShopCard, type ShopCardPropsData } from "@/components/ui/ShopCard";
import { ShopMapEmbed } from "@/components/ui/ShopMapEmbed";

export default function CategoryListingPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-28 rounded-[var(--radius-sheet)] skeleton" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-44 rounded-[var(--radius-card)] skeleton" />
            <div className="h-44 rounded-[var(--radius-card)] skeleton" />
          </div>
        </div>
      }
    >
      <CategoryListingInner />
    </Suspense>
  );
}

function CategoryListingInner() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { lang, t } = useI18n();
  const { location } = useUserLocation();
  const { radiusKm } = useSearchRadius();

  const selectedSub = searchParams.get("sub") || "";
  const onlyOpen = searchParams.get("open") === "1";
  const onlyDelivery = searchParams.get("delivery") === "1";

  const [shops, setShops] = useState<ShopCardPropsData[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const category = MAIN_BUSINESS_CATEGORIES.find((c) => c.id === id);

  useEffect(() => {
    let active = true;
    const queryStr = `?${shopsQuery(location, radiusKm)}`;

    fetch(`/api/shops${queryStr}`)
      .then((r) => r.json())
      .then((d: { shops: ShopCardPropsData[] }) => {
        if (!active) return;
        const all = d.shops || [];
        if (!category) {
          setShops(all);
        } else {
          const matched = all.filter((s) =>
            category.matchKeywords.some((k) => s.category.toLowerCase().includes(k.toLowerCase()))
          );
          setShops(matched);
        }
      })
      .catch(() => {
        if (active) setShops([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category, location, radiusKm]);

  const updateUrlParams = (patch: { sub?: string; open?: boolean; delivery?: boolean }) => {
    const next = new URLSearchParams(searchParams.toString());
    if (patch.sub !== undefined) {
      if (!patch.sub) next.delete("sub");
      else next.set("sub", patch.sub);
    }
    if (patch.open !== undefined) {
      if (patch.open) next.set("open", "1");
      else next.delete("open");
    }
    if (patch.delivery !== undefined) {
      if (patch.delivery) next.set("delivery", "1");
      else next.delete("delivery");
    }
    const str = next.toString();
    router.replace(str ? `/category/${id}?${str}` : `/category/${id}`, { scroll: false });
  };

  const activeSubObj = category?.subcategories.find((s) => s.id === selectedSub);

  const visible = useMemo(() => {
    return shops.filter((s) => {
      if (onlyOpen && !s.openNow) return false;
      if (onlyDelivery && !s.homeDelivery) return false;
      if (activeSubObj) {
        const hay = `${s.name} ${s.category} ${s.address || ""}`.toLowerCase();
        const terms = [activeSubObj.id.replace(/-/g, " "), activeSubObj.en.toLowerCase(), activeSubObj.hi];
        if (!terms.some((term) => hay.includes(term))) return false;
      }
      return true;
    });
  }, [shops, onlyOpen, onlyDelivery, activeSubObj]);

  if (!category) {
    return (
      <div className="max-w-md mx-auto mt-10 bg-[var(--surface)] rounded-[var(--radius-sheet)] border border-[var(--border)] p-8 text-center space-y-3">
        <h1 className="font-bold text-lg text-[var(--navy)]">{t("कैटेगरी नहीं मिली", "Category not found")}</h1>
        <Link
          href="/"
          className="min-h-[48px] inline-flex items-center px-5 py-2.5 rounded-xl bg-[var(--navy)] text-white text-[14px] font-bold"
        >
          {t("होम पर जाएँ", "Back home")}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        href="/"
        className="min-h-[48px] inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--muted)] hover:text-[var(--navy)]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t("सभी कैटेगरी", "All categories")}</span>
      </Link>

      {/* Category Hero */}
      <section className="rounded-[var(--radius-sheet)] bg-[var(--navy)] text-white p-5 sm:p-6 shadow-lift flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <CategoryIcon name={category.iconName} className="w-7 h-7 text-[var(--emerald)]" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">
              {lang === "hi" ? category.hi : category.en}
            </h1>
            <p className="text-[13px] sm:text-sm text-slate-200 mt-0.5">
              {lang === "hi" ? category.descHi : category.descEn}
            </p>
          </div>
        </div>
        {category.isShopping && (
          <Link
            href="/search?mode=list"
            className="min-h-[48px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--emerald)] hover:bg-[var(--emerald-dark)] text-white text-[14px] font-bold transition"
          >
            <Search className="w-4 h-4" />
            <span>{t("AI लिस्ट खोजें", "AI List Search")}</span>
          </Link>
        )}
      </section>

      {/* Mobile sticky chip bar + Filter sheet button */}
      <div className="lg:hidden sticky top-16 z-20 -mx-4 px-4 py-2 bg-[var(--background)]/95 backdrop-blur border-b border-[var(--border)] flex items-center gap-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setMobileFilterOpen(true)}
          className="min-h-[48px] shrink-0 inline-flex items-center gap-1.5 px-3.5 rounded-full bg-[var(--navy)] text-white text-[13px] font-bold cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>{t("फ़िल्टर", "Filter")}</span>
        </button>
        {category.subcategories.map((sub) => {
          const active = selectedSub === sub.id;
          return (
            <button
              key={sub.id}
              type="button"
              aria-pressed={active}
              onClick={() => updateUrlParams({ sub: active ? "" : sub.id })}
              className={`min-h-[48px] shrink-0 px-3.5 rounded-full border text-[13px] font-semibold cursor-pointer transition ${
                active
                  ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                  : "bg-[var(--surface)] text-[var(--foreground)] border-[var(--border)]"
              }`}
            >
              {lang === "hi" ? sub.hi : sub.en}
            </button>
          );
        })}
      </div>

      {/* Desktop 2-column layout: sticky 260px sidebar + main grid */}
      <div className="lg:grid lg:grid-cols-[260px_1fr] lg:gap-6 lg:items-start">
        <aside className="hidden lg:block sticky top-20 bg-[var(--surface)] rounded-[var(--radius-card)] border border-[var(--border)] shadow-card p-4 space-y-5">
          <div className="space-y-2">
            <h2 className="text-[14px] font-bold text-[var(--navy)]">{t("फ़िल्टर", "Filters")}</h2>
            <button
              type="button"
              aria-pressed={onlyOpen}
              onClick={() => updateUrlParams({ open: !onlyOpen })}
              className={`w-full min-h-[48px] px-3.5 rounded-xl border text-[13px] font-semibold flex items-center justify-between cursor-pointer transition ${
                onlyOpen
                  ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                  : "bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]"
              }`}
            >
              <span>{t("अभी खुली", "Open now")}</span>
              <span>{onlyOpen ? "✓" : ""}</span>
            </button>
            <button
              type="button"
              aria-pressed={onlyDelivery}
              onClick={() => updateUrlParams({ delivery: !onlyDelivery })}
              className={`w-full min-h-[48px] px-3.5 rounded-xl border text-[13px] font-semibold flex items-center justify-between cursor-pointer transition ${
                onlyDelivery
                  ? "bg-[var(--emerald)] text-white border-[var(--emerald)]"
                  : "bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]"
              }`}
            >
              <span>{t("होम डिलीवरी", "Delivery")}</span>
              <span>{onlyDelivery ? "✓" : ""}</span>
            </button>
          </div>

          {category.subcategories.length > 0 && (
            <div className="space-y-2 border-t border-[var(--border)] pt-4">
              <h3 className="text-[13px] font-bold text-[var(--muted)]">{t("उप-श्रेणियाँ", "Subcategories")}</h3>
              <div className="flex flex-col gap-1.5">
                {category.subcategories.map((sub) => {
                  const active = selectedSub === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateUrlParams({ sub: active ? "" : sub.id })}
                      className={`w-full min-h-[44px] px-3 rounded-xl text-[13px] font-semibold text-left cursor-pointer transition ${
                        active
                          ? "bg-[var(--navy-soft)] text-[var(--navy)] font-bold"
                          : "text-[var(--foreground)] hover:bg-[var(--background)]"
                      }`}
                    >
                      {lang === "hi" ? sub.hi : sub.en}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        <div className="space-y-4">
          {/* Count + List/Map toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-[var(--muted)] tabular-nums">
              {loading
                ? t("दुकानें लोड हो रही हैं…", "Loading shops…")
                : t(`${visible.length} दुकानें मिलीं`, `${visible.length} shops found`)}
            </p>
            <div className="inline-flex rounded-xl bg-[var(--surface)] border border-[var(--border)] p-1">
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={`min-h-[40px] px-3 rounded-lg text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === "list" ? "bg-[var(--navy)] text-white" : "text-[var(--foreground)]"
                }`}
              >
                <List className="w-4 h-4" />
                <span>{t("लिस्ट", "List")}</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "map"}
                onClick={() => setViewMode("map")}
                className={`min-h-[40px] px-3 rounded-lg text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === "map" ? "bg-[var(--navy)] text-white" : "text-[var(--foreground)]"
                }`}
              >
                <MapIcon className="w-4 h-4" />
                <span>{t("मैप", "Map")}</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="h-44 rounded-[var(--radius-card)] skeleton" />
              <div className="h-44 rounded-[var(--radius-card)] skeleton" />
              <div className="h-44 rounded-[var(--radius-card)] skeleton" />
              <div className="h-44 rounded-[var(--radius-card)] skeleton" />
            </div>
          ) : visible.length === 0 ? (
            <div className="bg-[var(--surface)] rounded-[var(--radius-card)] border border-[var(--border)] shadow-card p-6 sm:p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[var(--navy-soft)] text-[var(--navy)] flex items-center justify-center mx-auto">
                <Store className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="font-bold text-lg text-[var(--navy)]">
                  {t("इस श्रेणी में अभी कोई दुकान नहीं जुड़ी है", "No shops listed in this category yet")}
                </h2>
                <p className="text-[14px] text-[var(--muted)]">
                  {t(
                    "अगर आपका व्यवसाय इस श्रेणी में है तो अभी जोड़ें, या पास की दूसरी श्रेणियाँ देखें।",
                    "Own a business in this category? Add your shop or browse other categories."
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/vendor"
                  className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--emerald)] hover:bg-[var(--emerald-dark)] text-white text-[14px] font-bold transition"
                >
                  <Store className="w-4 h-4" />
                  <span>{t("अपनी दुकान जोड़ें", "Add your shop")}</span>
                </Link>
                <Link
                  href="/shops"
                  className="min-h-[48px] inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--navy-soft)] text-[var(--navy)] text-[14px] font-bold transition"
                >
                  <span>{t("पास की दूसरी श्रेणियाँ", "Other nearby categories")}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ) : viewMode === "map" ? (
            <ShopMapEmbed shops={visible} areaLabel={location?.label} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {visible.map((shop) => (
                <ShopCard key={shop.id} shop={shop} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Bottom Filter Sheet */}
      {mobileFilterOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("फ़िल्टर", "Filters")}
          className="lg:hidden fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end"
          onClick={() => setMobileFilterOpen(false)}
        >
          <div
            className="w-full bg-[var(--surface)] rounded-t-[var(--radius-sheet)] p-5 space-y-4 shadow-lift"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--navy)]">{t("फ़िल्टर चुनें", "Choose Filters")}</h2>
              <button
                type="button"
                aria-label={t("बंद करें", "Close")}
                onClick={() => setMobileFilterOpen(false)}
                className="min-w-[48px] min-h-[48px] rounded-xl flex items-center justify-center text-[var(--foreground)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                aria-pressed={onlyOpen}
                onClick={() => updateUrlParams({ open: !onlyOpen })}
                className={`min-h-[48px] px-3 rounded-xl border text-[13px] font-bold cursor-pointer ${
                  onlyOpen ? "bg-[var(--navy)] text-white border-[var(--navy)]" : "bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]"
                }`}
              >
                {t("अभी खुली", "Open now")}
              </button>
              <button
                type="button"
                aria-pressed={onlyDelivery}
                onClick={() => updateUrlParams({ delivery: !onlyDelivery })}
                className={`min-h-[48px] px-3 rounded-xl border text-[13px] font-bold cursor-pointer ${
                  onlyDelivery ? "bg-[var(--emerald)] text-white border-[var(--emerald)]" : "bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]"
                }`}
              >
                {t("होम डिलीवरी", "Delivery")}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setMobileFilterOpen(false)}
              className="w-full min-h-[48px] rounded-xl bg-[var(--navy)] text-white text-[14px] font-bold cursor-pointer"
            >
              {t("परिणाम देखें", "Show results")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
