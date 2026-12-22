"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X, List, Map as MapIcon, Store, ArrowRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { shopsQuery, useSearchRadius, useUserLocation } from "@/lib/location";
import { CATEGORIES, categoriesForShop, getCategory } from "@/lib/categories";
import { isRetailShopCategory } from "@/config/categories";
import { CardSkeletons, PageHeader } from "@/components/ui";
import { ShopCard, type ShopCardPropsData } from "@/components/ui/ShopCard";
import { ShopMapEmbed } from "@/components/ui/ShopMapEmbed";

export default function ShopsPage() {
  return (
    <Suspense fallback={<CardSkeletons count={4} />}>
      <ShopsInner />
    </Suspense>
  );
}

function ShopsInner() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const { location } = useUserLocation();
  const { radiusKm } = useSearchRadius();

  const selectedCat = params.get("cat") || "all";
  const openOnly = params.get("open") === "1";
  const deliveryOnly = params.get("delivery") === "1";

  const [shops, setShops] = useState<ShopCardPropsData[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  useEffect(() => {
    fetch(`/api/shops?${shopsQuery(location, radiusKm, { category: "all" })}`)
      .then((r) => r.json())
      .then((d: { shops: ShopCardPropsData[] }) => setShops(d.shops || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [location, radiusKm]);

  const updateUrlParams = (patch: { cat?: string; open?: boolean; delivery?: boolean }) => {
    const next = new URLSearchParams(params.toString());
    if (patch.cat !== undefined) {
      if (patch.cat === "all") next.delete("cat");
      else next.set("cat", patch.cat);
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
    router.replace(str ? `/shops?${str}` : "/shops", { scroll: false });
  };

  const cat = getCategory(selectedCat);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return shops
      .filter((s) =>
        selectedCat === "all"
          ? isRetailShopCategory((s as { categoryId?: string }).categoryId || s.category, s.name)
          : categoriesForShop(s.category).includes(selectedCat)
      )
      .filter((s) => {
        const hay = `${s.name} ${s.address || ""} ${s.area || ""}`.toLowerCase();
        if (q && !hay.includes(q)) return false;
        if (openOnly && !s.openNow) return false;
        if (deliveryOnly && !s.homeDelivery) return false;
        return true;
      });
  }, [shops, selectedCat, query, openOnly, deliveryOnly]);

  const title =
    selectedCat === "all"
      ? t("नज़दीकी दुकानें", "Nearby shops")
      : lang === "hi"
        ? cat?.hi || "दुकानें"
        : cat?.en || "Shops";

  const subtitle = location?.label
    ? t(`${location.label} के आसपास — दूरी के हिसाब से`, `Near ${location.label} — sorted by distance`)
    : t("आपके आसपास की दुकानें — दूरी के हिसाब से", "Nearby shops — sorted by distance");

  return (
    <div className="space-y-4">
      <PageHeader emoji={cat?.emoji || "📍"} title={title} subtitle={subtitle} />

      {/* Mobile sticky category bar + filter sheet trigger */}
      <div className="lg:hidden sticky top-16 z-20 -mx-4 px-4 py-2 bg-[var(--background)]/95 backdrop-blur border-b border-[var(--border)] flex items-center gap-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setMobileFilterOpen(true)}
          className="min-h-[48px] shrink-0 inline-flex items-center gap-1.5 px-3.5 rounded-full bg-[var(--navy)] text-white text-[13px] font-bold cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>{t("फ़िल्टर", "Filter")}</span>
        </button>
        {CATEGORIES.map((c) => {
          const active = selectedCat === c.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onClick={() => updateUrlParams({ cat: c.id })}
              className={`min-h-[48px] shrink-0 inline-flex items-center gap-1.5 px-3.5 rounded-full border text-[13px] font-semibold cursor-pointer transition ${
                active
                  ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                  : "bg-[var(--surface)] text-[var(--foreground)] border-[var(--border)]"
              }`}
            >
              <span>{c.emoji}</span>
              <span>{lang === "hi" ? c.hi : c.en}</span>
            </button>
          );
        })}
      </div>

      {/* Desktop 2-column layout: 260px sticky sidebar + main grid */}
      <div className="lg:grid lg:grid-cols-[260px_1fr] lg:gap-6 lg:items-start">
        <aside className="hidden lg:block sticky top-20 bg-[var(--surface)] rounded-[var(--radius-card)] border border-[var(--border)] shadow-card p-4 space-y-5">
          <div className="space-y-2">
            <h2 className="text-[14px] font-bold text-[var(--navy)]">{t("फ़िल्टर", "Filters")}</h2>
            <button
              type="button"
              aria-pressed={openOnly}
              onClick={() => updateUrlParams({ open: !openOnly })}
              className={`w-full min-h-[48px] px-3.5 rounded-xl border text-[13px] font-semibold flex items-center justify-between cursor-pointer transition ${
                openOnly
                  ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                  : "bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]"
              }`}
            >
              <span>{t("अभी खुली", "Open now")}</span>
              <span>{openOnly ? "✓" : ""}</span>
            </button>
            <button
              type="button"
              aria-pressed={deliveryOnly}
              onClick={() => updateUrlParams({ delivery: !deliveryOnly })}
              className={`w-full min-h-[48px] px-3.5 rounded-xl border text-[13px] font-semibold flex items-center justify-between cursor-pointer transition ${
                deliveryOnly
                  ? "bg-[var(--emerald)] text-white border-[var(--emerald)]"
                  : "bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]"
              }`}
            >
              <span>{t("होम डिलीवरी", "Home delivery")}</span>
              <span>{deliveryOnly ? "✓" : ""}</span>
            </button>
          </div>

          <div className="space-y-2 border-t border-[var(--border)] pt-4">
            <h3 className="text-[13px] font-bold text-[var(--muted)]">{t("श्रेणियाँ", "Categories")}</h3>
            <div className="space-y-1 max-h-[360px] overflow-y-auto pr-1">
              {CATEGORIES.map((c) => {
                const active = selectedCat === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateUrlParams({ cat: c.id })}
                    className={`w-full min-h-[44px] px-3 rounded-xl text-[13px] font-semibold flex items-center gap-2 text-left cursor-pointer transition ${
                      active
                        ? "bg-[var(--navy-soft)] text-[var(--navy)] font-bold"
                        : "text-[var(--foreground)] hover:bg-[var(--background)]"
                    }`}
                  >
                    <span>{c.emoji}</span>
                    <span className="truncate">{lang === "hi" ? c.hi : c.en}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        <div className="space-y-4">
          {/* Search + List/Map toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex-1 min-w-[200px] min-h-[48px] flex items-center gap-2 bg-[var(--surface)] rounded-[var(--radius-card)] border border-[var(--border)] px-3.5 shadow-card focus-within:border-[var(--navy)]">
              <Search className="w-4 h-4 text-[var(--muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("नाम या पता से खोजें…", "Search by name or area…")}
                className="flex-1 min-w-0 bg-transparent text-[14px] outline-none"
              />
            </label>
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
          ) : filtered.length === 0 ? (
            <div className="bg-[var(--surface)] rounded-[var(--radius-card)] border border-[var(--border)] shadow-card p-6 sm:p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[var(--navy-soft)] text-[var(--navy)] flex items-center justify-center mx-auto">
                <Store className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="text-lg font-bold text-[var(--navy)]">
                  {t("इस श्रेणी में अभी कोई दुकान नहीं जुड़ी है", "No shops listed in this category yet")}
                </h2>
                <p className="text-[14px] text-[var(--muted)]">
                  {t(
                    "अगर आपकी दुकान या सेवा है तो अभी जोड़ें, या पास की दूसरी श्रेणियाँ देखें।",
                    "List your shop now, or browse other categories nearby."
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
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    updateUrlParams({ cat: "all", open: false, delivery: false });
                  }}
                  className="min-h-[48px] inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--navy-soft)] text-[var(--navy)] text-[14px] font-bold cursor-pointer"
                >
                  <span>{t("पास की दूसरी श्रेणियाँ", "Other nearby categories")}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : viewMode === "map" ? (
            <ShopMapEmbed shops={filtered} areaLabel={location?.label} />
          ) : (
            <>
              <p className="text-[13px] text-[var(--muted)] tabular-nums">
                {t(`${filtered.length} जगहें मिलीं`, `${filtered.length} places found`)}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filtered.map((shop) => (
                  <ShopCard key={shop.id} shop={shop} />
                ))}
              </div>
            </>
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
                aria-pressed={openOnly}
                onClick={() => updateUrlParams({ open: !openOnly })}
                className={`min-h-[48px] px-3 rounded-xl border text-[13px] font-bold cursor-pointer ${
                  openOnly ? "bg-[var(--navy)] text-white border-[var(--navy)]" : "bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]"
                }`}
              >
                {t("अभी खुली", "Open now")}
              </button>
              <button
                type="button"
                aria-pressed={deliveryOnly}
                onClick={() => updateUrlParams({ delivery: !deliveryOnly })}
                className={`min-h-[48px] px-3 rounded-xl border text-[13px] font-bold cursor-pointer ${
                  deliveryOnly ? "bg-[var(--emerald)] text-white border-[var(--emerald)]" : "bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]"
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
