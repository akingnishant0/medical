"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Phone,
  MessageCircle,
  Navigation,
  Clock,
  Truck,
  Search,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { CardSkeletons, EmptyState, OpenBadge, ShopAvatar, StockBadge } from "@/components/ui";

interface ShopDetailData {
  shop: {
    id: string;
    name: string;
    category: string;
    address: string;
    area: string;
    phone: string;
    location: { lat: number; lng: number };
    openingHours: string;
    openNow: boolean;
    homeDelivery: boolean;
    deliveryRadiusKm: number;
  };
  availableItems: Array<{
    catalogItemId: string;
    nameHi: string;
    nameEn: string;
    size: string;
    category: string;
    price: number | null;
    mrp: number;
    maybeAvailable: boolean;
    lastUpdatedHi: string;
    lastUpdatedEn: string;
  }>;
  coupons: Array<{
    id: string;
    code: string;
    titleHi: string | null;
    title: string;
    discount: string;
    conditions: string;
    validTill: string;
  }>;
}

export default function ShopDetailPage() {
  return (
    <Suspense fallback={<CardSkeletons count={2} />}>
      <ShopDetailInner />
    </Suspense>
  );
}

function ShopDetailInner() {
  const { id } = useParams<{ id: string }>();
  const { lang, t } = useI18n();
  const [data, setData] = useState<ShopDetailData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [itemQuery, setItemQuery] = useState("");
  const [itemCat, setItemCat] = useState("all");

  useEffect(() => {
    if (!id) return;
    fetch(`/api/shops/${id}`)
      .then(async (r) => {
        if (!r.ok) {
          setNotFound(true);
          return;
        }
        setData((await r.json()) as ShopDetailData);
      })
      .catch(() => setNotFound(true));
  }, [id]);

  if (notFound) {
    return (
      <EmptyState
        emoji="🏚️"
        title={t("ये दुकान नहीं मिली", "Shop not found")}
        body={t("हो सकता है दुकान हट गई हो या लिंक गलत हो।", "It may have been removed or the link is wrong.")}
        actionHref="/shops"
        actionLabel={t("सभी दुकानें देखें", "Back to shops")}
      />
    );
  }

  if (!data) {
    return <CardSkeletons count={2} />;
  }

  const { shop, availableItems } = data;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${shop.location.lat},${shop.location.lng}`;
  const q = itemQuery.trim().toLowerCase();
  const itemCats = Array.from(new Set(availableItems.map((i) => i.category)));
  const visibleItems = availableItems.filter(
    (i) =>
      (itemCat === "all" || i.category === itemCat) &&
      (!q || i.nameHi.toLowerCase().includes(q) || i.nameEn.toLowerCase().includes(q))
  );

  return (
    <div className="space-y-5">
      <Link href="/shops" className="inline-flex items-center gap-1 text-[13px] text-stone-600 hover:text-brand font-semibold">
        <ArrowLeft className="w-4 h-4" /> {t("सभी दुकानें", "All shops")}
      </Link>

      {/* Shop hero */}
      <div className="relative overflow-hidden rounded-[2rem] bg-white border border-line shadow-card animate-rise">
        <div className="h-24 bg-gradient-to-r from-orange-400 via-rose-400 to-fuchsia-500 relative">
          <div className="absolute inset-0 bg-dots opacity-60" aria-hidden />
        </div>
        <div className="px-5 pb-5 -mt-9 space-y-4">
          <div className="flex items-end justify-between gap-3">
            <ShopAvatar name={shop.name} className="w-18 h-18 text-3xl rounded-3xl ring-4 ring-white" />
            <OpenBadge open={shop.openNow} lang={lang} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 leading-snug">{shop.name}</h1>
            <p className="text-[13px] text-muted mt-1">{shop.address} • {shop.area}</p>
          </div>
          <div className="flex flex-wrap gap-2 text-[12.5px]">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-stone-100 text-stone-700 font-semibold">
              <Clock className="w-3.5 h-3.5" /> {shop.openingHours}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold ${
                shop.homeDelivery ? "bg-trust-soft text-trust" : "bg-stone-100 text-stone-600"
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              {shop.homeDelivery
                ? t(`${shop.deliveryRadiusKm} km तक होम डिलीवरी`, `Home delivery up to ${shop.deliveryRadiusKm} km`)
                : t("होम डिलीवरी नहीं", "Pickup only")}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 text-orange-800 font-semibold">
              📦 {t(`${availableItems.length} सामान`, `${availableItems.length} items`)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[13px]">
            <a href={`tel:+${shop.phone}`} className="flex flex-col items-center justify-center gap-1 py-3 rounded-2xl border border-line font-bold text-stone-800 hover:bg-stone-50">
              <Phone className="w-5 h-5" /> {t("कॉल करें", "Call")}
            </a>
            <a href={`https://wa.me/${shop.phone}`} target="_blank" rel="noreferrer" className="flex flex-col items-center justify-center gap-1 py-3 rounded-2xl bg-[#128C7E] hover:bg-[#075E54] text-white font-bold">
              <MessageCircle className="w-5 h-5" /> WhatsApp
            </a>
            <a href={directionsUrl} target="_blank" rel="noreferrer" className="flex flex-col items-center justify-center gap-1 py-3 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-bold">
              <Navigation className="w-5 h-5" /> {t("रास्ता", "Directions")}
            </a>
          </div>
        </div>
      </div>

      {/* Publicly Available Items (no exact stock counts or private ledger) */}
      <div className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-[1.05rem] text-stone-900">{t("दुकान में क्या-क्या है", "What's in stock")}</h2>
          <span className="text-[12px] text-muted">{visibleItems.length}</span>
        </div>
        <label className="flex items-center gap-2 bg-stone-50 rounded-2xl border border-line px-3 py-2 focus-within:border-orange-300">
          <Search className="w-4 h-4 text-stone-400" />
          <input
            value={itemQuery}
            onChange={(e) => setItemQuery(e.target.value)}
            placeholder={t("सामान खोजें…", "Search items…")}
            className="flex-1 min-w-0 bg-transparent text-[14px] outline-none"
          />
        </label>
        {itemCats.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {["all", ...itemCats].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setItemCat(c)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[12px] font-semibold border cursor-pointer ${
                  itemCat === c ? "bg-stone-900 text-white border-stone-900" : "bg-white border-line text-stone-700"
                }`}
              >
                {c === "all" ? t("सभी", "All") : c}
              </button>
            ))}
          </div>
        )}
        {visibleItems.length === 0 ? (
          <p className="text-[13px] text-muted text-center py-6">{t("इस नाम का सामान नहीं मिला", "No matching items")}</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {visibleItems.map((item) => (
              <div key={item.catalogItemId} className="p-3 rounded-2xl bg-orange-50/40 border border-line flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-white border border-line flex items-center justify-center text-lg shrink-0" aria-hidden>
                  {itemEmoji(item.category)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-[13.5px] text-stone-900 leading-snug">
                    {lang === "hi" ? item.nameHi : item.nameEn}
                  </div>
                  <div className="text-[11.5px] text-muted flex flex-wrap items-center gap-x-1.5">
                    <span className="font-semibold text-stone-600">{item.size}</span>
                    <span>• {lang === "hi" ? item.lastUpdatedHi : item.lastUpdatedEn}</span>
                  </div>
                  <div className="mt-1">
                    <StockBadge maybe={item.maybeAvailable} lang={lang} />
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-[15px] text-stone-900">₹{item.price !== null ? item.price : item.mrp}</div>
                  {item.price !== null && item.price < item.mrp ? (
                    <div className="text-[11px] text-muted line-through">₹{item.mrp}</div>
                  ) : item.price === null ? (
                    <div className="text-[10.5px] text-muted">MRP</div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function itemEmoji(category: string): string {
  const c = category.toLowerCase();
  if (c.includes("instant") || c.includes("noodle")) return "🍜";
  if (c.includes("biscuit") || c.includes("snack")) return "🍪";
  if (c.includes("dairy") || c.includes("milk")) return "🥛";
  if (c.includes("oil")) return "🫙";
  if (c.includes("atta") || c.includes("flour") || c.includes("grain") || c.includes("staple")) return "🌾";
  if (c.includes("veg") || c.includes("fruit")) return "🥬";
  if (c.includes("bever") || c.includes("tea") || c.includes("drink")) return "🥤";
  if (c.includes("spice") || c.includes("masala") || c.includes("salt")) return "🧂";
  if (c.includes("soap") || c.includes("care") || c.includes("clean")) return "🧼";
  return "📦";
}
