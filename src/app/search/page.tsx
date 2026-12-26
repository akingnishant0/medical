"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Search, Mic, Camera, Truck, MessageCircle, Navigation, X, Trophy, ChevronRight, PackageCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";
import { useSearchRadius, useUserLocation } from "@/lib/location";
import type { BuyerSearchResult } from "@/lib/search";
import { CATEGORIES, formatQty } from "@/lib/categories";
import { EmptyState, KmPill, ShopAvatar, Skeleton, StockBadge } from "@/components/ui";

type SR = new () => {
  lang: string;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  start: () => void;
};

export default function SearchPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-3xl" />}>
      <SearchInner />
    </Suspense>
  );
}

function SearchInner() {
  const { lang, t } = useI18n();
  const params = useSearchParams();
  const initialQ = params.get("q");
  const [rawList, setRawList] = useState(initialQ || "");
  const [areaQuery, setAreaQuery] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const { location: savedLocation } = useUserLocation();
  const { radiusKm } = useSearchRadius();
  const [locStatus, setLocStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BuyerSearchResult | null>(null);
  const [listening, setListening] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const autoRan = useRef(false);
  const [packTarget, setPackTarget] = useState<{ shopId: string; shopName: string } | null>(null);
  const [packFulfillment, setPackFulfillment] = useState<"pickup" | "delivery">("pickup");
  const [packEta, setPackEta] = useState("30 मिनट में");
  const [packNote, setPackNote] = useState("");
  const [packBusy, setPackBusy] = useState(false);
  const [packErr, setPackErr] = useState("");
  const [packNeedsLogin, setPackNeedsLogin] = useState(false);
  const [packSuccess, setPackSuccess] = useState<{ shopName: string; messageHi: string } | null>(null);

  const submitPackList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!packTarget) return;
    setPackErr("");
    setPackNeedsLogin(false);
    setPackBusy(true);
    try {
      const items = rawList
        .split(/[,،\n]|\sऔर\s|\sand\s/i)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((label) => ({ label }));
      const res = await fetch("/api/lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: packTarget.shopId,
          rawList,
          items,
          fulfillment: packFulfillment,
          eta: packEta,
          note: packNote,
        }),
      });
      const d = (await res.json()) as {
        ok?: boolean;
        error?: string;
        needsLogin?: boolean;
        messageHi?: string;
      };
      if (res.status === 401 || d.needsLogin) {
        setPackNeedsLogin(true);
        setPackErr(d.error || t("पहले ग्राहक लॉगिन करें।", "Please log in as a customer first."));
        return;
      }
      if (!res.ok || !d.ok) {
        setPackErr(d.error || t("लिस्ट भेजी नहीं जा सकी।", "Could not send list."));
        return;
      }
      setPackSuccess({
        shopName: packTarget.shopName,
        messageHi:
          d.messageHi ||
          `आपकी लिस्ट ${packTarget.shopName} को भेज दी गई है।`,
      });
      setPackTarget(null);
      setPackNote("");
    } finally {
      setPackBusy(false);
    }
  };

  const askLocation = () => {
    if (!navigator.geolocation) {
      setLocStatus(t("लोकेशन उपलब्ध नहीं है, शहर या इलाका लिखें।", "Location unavailable, type a city or area."));
      return;
    }
    setLocStatus(t("लोकेशन ले रहे हैं...", "Getting location..."));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocStatus(t("लाइव लोकेशन मिल गई (सेव नहीं की जाएगी)", "Live location active (never stored)"));
      },
      () => {
        setLocStatus(t("अनुमति नहीं मिली, शहर या इलाका लिखें।", "Permission denied, type a city or area."));
      }
    );
  };

  const handleVoiceInput = useCallback(() => {
    const w = window as unknown as { SpeechRecognition?: SR; webkitSpeechRecognition?: SR };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      setRawList("2 megi, 1 fortune oil, 1kg aloo, 20 wala biscuit");
      return;
    }
    const rec = new Rec();
    rec.lang = "hi-IN";
    setListening(true);
    rec.onresult = (e) => {
      const spoken = e.results?.[0]?.[0]?.transcript;
      if (spoken) setRawList(spoken);
    };
    rec.onend = () => setListening(false);
    rec.start();
  }, []);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // MVP stub: OCR extraction is pluggable; pre-fill realistic handwritten list demo
    setRawList("2 डोलो 650, 1 ORS, विक्स, डाइजीन");
    setLocStatus(t(`पर्ची फ़ोटो लोड हुई: ${file.name} (OCR डेमो)`, `Photo loaded: ${file.name} (OCR demo)`));
  };

  const runSearch = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (!rawList.trim()) return;
      setLoading(true);
      try {
        const buyerId =
          typeof window !== "undefined" ? window.localStorage.getItem("medical_app_buyer_id") || undefined : undefined;
        const res = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawList,
            areaQuery: areaQuery || savedLocation?.pincode || savedLocation?.district || undefined,
            lat: coords?.lat ?? savedLocation?.lat ?? undefined,
            lng: coords?.lng ?? savedLocation?.lng ?? undefined,
            buyerId,
            radiusKm: radiusKm ?? "all",
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as BuyerSearchResult;
          setResult(data);
          trackEvent("search_performed", {
            radius_km: String(radiusKm ?? "all"),
            result_count: data.bestCombo?.length ?? (data.singleShop ? 1 : 0),
            source: "search_page",
          });
        }
      } finally {
        setLoading(false);
      }
    },
    [rawList, areaQuery, coords, savedLocation, radiusKm]
  );

  // Deep links from the home page: ?q=…, ?voice=1, ?photo=1
  useEffect(() => {
    if (autoRan.current) return;
    autoRan.current = true;
    if (initialQ) setTimeout(() => runSearch(), 0);
    if (params.get("photo") === "1") photoRef.current?.click();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const whatsappPackUrl = (phone: string, shopName: string) => {
    const msg = encodeURIComponent(
      `नमस्ते ${shopName}, मैंने मेडिकल पर अपनी लिस्ट देखी। कृपया ये सामान पैक करके रखें:\n${rawList}`
    );
    return `https://wa.me/${phone}?text=${msg}`;
  };

  const items = rawList
    .split(/[,،\n]|\sऔर\s|\sand\s/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const foundCount = result ? result.perItem.filter((r) => r.shops.length > 0).length : 0;

  return (
    <div className="space-y-5">
      {/* Category switcher: list search is for medicines; other categories open the nearby listing */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
        <span className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-semibold bg-slate-900 text-white">
          💊 {t("दवा की लिस्ट", "Medicine list")}
        </span>
        {CATEGORIES.filter((c) => c.id !== "medical").map((c) => (
          <Link
            key={c.id}
            href={`/shops?cat=${c.id}`}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-semibold bg-white border border-line text-slate-700 hover:border-teal-300"
          >
            {c.emoji} {lang === "hi" ? c.hi : c.en}
          </Link>
        ))}
      </div>

      <form onSubmit={runSearch} className="bg-white rounded-[2rem] border border-line shadow-card p-4 sm:p-5 space-y-4 animate-rise">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">
              {t("दवा की लिस्ट लिखें", "Write your medicine list")}
            </h1>
            <p className="text-[13px] text-muted mt-0.5">
              {t("हिंदी, Hinglish, बोलकर या पर्ची की फ़ोटो — जैसे चाहें", "Hindi, Hinglish, voice or a photo of your list")}
            </p>
          </div>
        </div>

        <div className="relative">
          <textarea
            rows={3}
            value={rawList}
            onChange={(e) => setRawList(e.target.value)}
            aria-label={t("दवा की लिस्ट", "Medicine list")}
            placeholder={t(
              "जैसे: 2 डोलो 650, 1 ORS, विक्स, डाइजीन...",
              "e.g. 2 Dolo 650, 1 ORS, Vicks, Digene..."
            )}
            className="w-full rounded-3xl border-2 border-teal-100 focus:border-teal-400 bg-teal-50/40 p-4 pr-10 text-[16px] leading-relaxed outline-none transition resize-none"
          />
          {rawList && (
            <button
              type="button"
              onClick={() => setRawList("")}
              aria-label={t("लिस्ट साफ़ करें", "Clear list")}
              className="absolute top-3 right-3 w-7 h-7 rounded-full bg-white border border-line text-slate-500 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {items.length > 0 && (
          <div className="flex flex-wrap gap-1.5" aria-label={t("लिस्ट के सामान", "List items")}>
            {items.map((it, i) => (
              <span key={i} className="text-[12.5px] font-semibold px-2.5 py-1 rounded-full bg-teal-100/70 text-teal-900">
                {it}
              </span>
            ))}
          </div>
        )}

        <div className="grid grid-cols-[1fr_auto_auto] gap-2">
          <button
            type="submit"
            disabled={loading}
            className="h-13 inline-flex items-center justify-center gap-2 px-5 rounded-2xl bg-[var(--emerald)] hover:bg-[var(--emerald-dark)] text-white font-bold text-[15px] shadow-card hover:shadow-lift disabled:opacity-70 cursor-pointer transition"
          >
            <Search className="w-5 h-5" />
            {loading ? t("खोज रहे हैं…", "Searching…") : t("पास के स्टोर खोजें", "Find nearby stores")}
          </button>
          <button
            type="button"
            onClick={handleVoiceInput}
            aria-label={t("बोलें", "Speak")}
            className={`h-13 w-13 rounded-2xl border-2 flex items-center justify-center cursor-pointer transition ${
              listening ? "bg-red-500 border-red-500 text-white animate-pulse" : "bg-white border-teal-200 text-brand hover:bg-teal-50"
            }`}
          >
            <Mic className="w-5 h-5" />
          </button>
          <label
            aria-label={t("पर्ची फ़ोटो", "List photo")}
            className="h-13 w-13 rounded-2xl border-2 border-teal-200 bg-white text-brand flex items-center justify-center cursor-pointer hover:bg-teal-50"
          >
            <Camera className="w-5 h-5" />
            <input ref={photoRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
          </label>
        </div>
        {listening && <p className="text-[13px] font-semibold text-red-600">🎙️ {t("सुन रहे हैं… बोलिए", "Listening… speak now")}</p>}

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-line/70">
          <span className="text-[12px] text-muted pt-2">{t("कहाँ:", "Where:")}</span>
          <button
            type="button"
            onClick={askLocation}
            className="mt-2 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-trust-soft text-trust text-[12px] font-bold cursor-pointer"
          >
            <Navigation className="w-3.5 h-3.5" /> {coords ? t("मेरी लोकेशन ✓", "My location ✓") : t("मेरी लोकेशन", "My location")}
          </button>
          {!coords && (
            <input
              value={areaQuery}
              onChange={(e) => setAreaQuery(e.target.value)}
              placeholder={t("या शहर / इलाका लिखें", "or type city / area")}
              aria-label={t("शहर या इलाका", "City or area")}
              className="mt-2 w-40 rounded-full border border-line bg-slate-50 px-3 py-1.5 text-[12px] outline-none focus:border-teal-300"
            />
          )}
          {locStatus && <p className="w-full text-[12px] text-trust">{locStatus}</p>}
        </div>
      </form>

      {/* Loading */}
      {loading && (
        <div className="space-y-3" aria-live="polite">
          <p className="text-sm font-semibold text-slate-600 text-center">🔎 {t("पास की दुकानों में देख रहे हैं…", "Checking nearby shops…")}</p>
          <Skeleton className="h-32 rounded-3xl" />
          <Skeleton className="h-20 rounded-3xl" />
          <Skeleton className="h-20 rounded-3xl" />
        </div>
      )}

      {/* First visit */}
      {!loading && !result && (
        <EmptyState
          emoji="🛍️"
          title={t("लिस्ट डालिए, बाकी हम देख लेंगे", "Add your list, we'll do the rest")}
          body={t(
            "हम बताएँगे कि कौन सी एक दुकान पर सब मिलेगा, या कौन सी 2-3 दुकानें मिलकर पूरी लिस्ट पूरी करेंगी।",
            "We'll show one shop that has everything, or the best 2–3 shops that cover your whole list."
          )}
        />
      )}

      {!loading && result && (
        <div className="space-y-5 animate-rise">
          {/* Score line */}
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-lg text-slate-900">
              {t(`${result.perItem.length} में से ${foundCount} सामान मिले`, `${foundCount} of ${result.perItem.length} items found`)}
            </h2>
            <div className="h-2 w-24 rounded-full bg-teal-100 overflow-hidden" aria-hidden>
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-teal-600 rounded-full"
                style={{ width: `${result.perItem.length ? (foundCount / result.perItem.length) * 100 : 0}%` }}
              />
            </div>
          </div>

          {result.sponsoredAds.map((ad) => (
            <div key={ad.id} className="bg-gradient-to-r from-amber-100 to-yellow-50 border border-amber-200 rounded-3xl p-3.5 flex items-center justify-between gap-3 text-[13px]">
              <div>
                <span className="px-2 py-0.5 rounded-md bg-amber-300/70 text-amber-950 text-[10px] font-bold mr-2">
                  {t("प्रायोजित", "Sponsored")}
                </span>
                <span className="font-bold text-slate-900">{lang === "hi" ? ad.titleHi || ad.title : ad.title}</span>
                <p className="text-slate-600 mt-0.5">{ad.body} — {ad.sponsorName}</p>
              </div>
              <Link href={ad.ctaUrl} className="px-3 py-2 rounded-xl bg-slate-900 text-white font-semibold shrink-0">
                {ad.ctaLabel}
              </Link>
            </div>
          ))}

          {/* One shop has it all */}
          {result.singleShop ? (
            <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-emerald-500 to-teal-700 text-white p-5 shadow-lift">
              <div className="absolute inset-0 bg-dots opacity-50" aria-hidden />
              <div className="relative space-y-3">
                <div className="inline-flex items-center gap-1.5 bg-white/20 rounded-full px-3 py-1 text-[12px] font-bold">
                  <Trophy className="w-3.5 h-3.5" /> {t("एक ही दुकान पर पूरा सामान!", "One shop has everything!")}
                </div>
                <div className="flex items-start gap-3">
                  <ShopAvatar name={result.singleShop.name} className="ring-2 ring-white/50" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/shops/${result.singleShop.shopId}`} className="text-lg font-bold leading-snug hover:underline">
                      {result.singleShop.name}
                    </Link>
                    <div className="text-[13px] text-emerald-50 flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                      <span>📍 {result.singleShop.distanceKm} km</span>
                      <span className="inline-flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5" />
                        {result.singleShop.homeDelivery ? t("होम डिलीवरी", "Home delivery") : t("ख़ुद लेने जाएँ", "Pickup only")}
                      </span>
                    </div>
                  </div>
                  {result.singleShop.estimatedTotal !== null && (
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-emerald-100">{t("अनुमानित", "Approx.")}</div>
                      <div className="text-2xl font-bold">₹{result.singleShop.estimatedTotal}</div>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPackErr("");
                      setPackNeedsLogin(false);
                      setPackTarget({
                        shopId: result.singleShop!.shopId,
                        shopName: result.singleShop!.name,
                      });
                    }}
                    className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-[#0A5A72] text-white text-[14px] font-bold hover:bg-[#074457] cursor-pointer transition"
                  >
                    <PackageCheck className="w-5 h-5" />
                    {t("ऐप में भेजें (पैक करवाएँ)", "Send in app to pack")}
                  </button>
                  <a
                    href={whatsappPackUrl(result.singleShop.phone, result.singleShop.name)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-white text-emerald-800 text-[14px] font-bold hover:bg-emerald-50"
                  >
                    <MessageCircle className="w-5 h-5" />
                    {t("WhatsApp पर भेजें", "Send on WhatsApp")}
                  </a>
                </div>
              </div>
            </div>
          ) : result.bestCombo.length > 0 ? (
            <div className="space-y-2.5">
              <h3 className="font-bold text-[15px] text-slate-900">
                {t(`🧩 ${result.bestCombo.length} दुकानें मिलकर पूरी लिस्ट`, `🧩 ${result.bestCombo.length} shops cover your list`)}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {result.bestCombo.map((shop, idx) => (
                  <div key={shop.shopId} className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="relative">
                        <ShopAvatar name={shop.name} />
                        <span className="absolute -top-1.5 -left-1.5 w-6 h-6 rounded-full bg-slate-900 text-white text-[12px] font-bold flex items-center justify-center ring-2 ring-white">
                          {idx + 1}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link href={`/shops/${shop.shopId}`} className="font-bold text-slate-900 hover:text-brand leading-snug">
                          {shop.name}
                        </Link>
                        <div className="text-[12px] text-muted mt-0.5 flex flex-wrap gap-x-2">
                          <span className="font-semibold text-trust">
                            {t(`${shop.matchedItemIds.length} सामान`, `${shop.matchedItemIds.length} items`)}
                          </span>
                          <span>📍 {shop.distanceKm} km</span>
                          <span>{shop.homeDelivery ? t("🛵 डिलीवरी", "🛵 Delivery") : t("🚶 पिकअप", "🚶 Pickup")}</span>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPackErr("");
                          setPackNeedsLogin(false);
                          setPackTarget({ shopId: shop.shopId, shopName: shop.name });
                        }}
                        className="flex items-center justify-center gap-1.5 w-full py-2.5 rounded-2xl bg-[#0A5A72] hover:bg-[#074457] text-white text-[12.5px] font-bold cursor-pointer"
                      >
                        <PackageCheck className="w-4 h-4" /> {t("पैक करवाएँ", "Pack in app")}
                      </button>
                      <a
                        href={whatsappPackUrl(shop.phone, shop.name)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-center gap-1.5 w-full py-2.5 rounded-2xl bg-[#128C7E] hover:bg-[#075E54] text-white text-[12.5px] font-bold"
                      >
                        <MessageCircle className="w-4 h-4" /> {t("WhatsApp", "WhatsApp")}
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState
              emoji="🤔"
              title={t("आस-पास अभी ये सामान नहीं मिले", "Couldn't find these nearby yet")}
              body={t("नाम थोड़ा बदलकर या दूसरा इलाका चुनकर देखें।", "Try a different name or area.")}
            />
          )}

          {/* Item by item */}
          <div className="space-y-2.5">
            <h3 className="font-bold text-[15px] text-slate-900">{t("हर सामान का हाल", "Item by item")}</h3>
            {result.perItem.map((row, idx) => {
              const prices = row.shops.map((s) => s.price).filter((p): p is number => p !== null);
              const best = prices.length ? Math.min(...prices) : null;
              return (
                <details
                  key={idx}
                  open={idx < 2}
                  className="group bg-white rounded-3xl border border-line shadow-card overflow-hidden"
                >
                  <summary className="list-none cursor-pointer p-4 flex items-center gap-3">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-base shrink-0 ${
                        row.shops.length ? "bg-trust-soft" : "bg-red-50"
                      }`}
                      aria-hidden
                    >
                      {row.shops.length ? "✅" : "❌"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[15px] text-slate-900 truncate">
                        {lang === "hi" ? row.parsed.nameHi : row.parsed.nameEn}
                        {row.parsed.packSize && (
                          <span className="text-[12.5px] font-medium text-slate-500 ml-1.5">
                            ({row.parsed.packSize})
                          </span>
                        )}
                        <span className="text-[13px] font-semibold text-muted ml-2">
                          {formatQty(row.parsed.raw, row.parsed.quantity, row.parsed.unit)}
                        </span>
                      </div>
                      <div className="text-[12px] text-muted truncate">
                        {row.shops.length
                          ? t(`${row.shops.length} दुकानों में`, `In ${row.shops.length} shops`)
                          : t("पास में नहीं मिला", "Not found nearby")}
                        {best !== null && <span className="text-trust font-bold"> • {t("सबसे सस्ता", "Lowest")} ₹{best}</span>}
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-slate-400 transition group-open:rotate-90" />
                  </summary>
                  {row.shops.length > 0 && (
                    <div className="px-4 pb-3 divide-y divide-line/70 border-t border-line/70">
                      {row.shops.map((s) => (
                        <div key={s.shopId} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                          <div className="min-w-0">
                            <Link href={`/shops/${s.shopId}`} className="font-semibold text-slate-800 hover:text-brand">
                              {s.shopName}
                            </Link>
                            <div className="text-[11.5px] text-muted">
                              <KmPill km={s.distanceKm} lang={lang} /> • {lang === "hi" ? s.lastUpdatedLabelHi : s.lastUpdatedLabelEn}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <StockBadge maybe={s.maybeAvailable} lang={lang} />
                            {s.price !== null && (
                              <span
                                className={`font-bold px-2 py-0.5 rounded-lg ${
                                  s.price === best ? "bg-trust text-white" : "text-slate-900"
                                }`}
                              >
                                ₹{s.price}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </details>
              );
            })}
          </div>
        </div>
      )}

      {/* Confirmation banner after sending list */}
      {packSuccess && (
        <div className="bg-[#E3F6EF] border border-[#0FA67A]/40 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-semibold text-[#0B8763]">
            ✅ {packSuccess.messageHi}
          </div>
          <Link
            href="/account"
            className="px-3.5 py-2 rounded-xl bg-[#0A5A72] text-white text-xs font-bold shrink-0"
          >
            {t("स्टेटस देखें →", "Track status →")}
          </Link>
        </div>
      )}

      {/* Send Shopping List to Shopkeeper Modal */}
      {packTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={submitPackList}
            className="bg-white rounded-3xl w-full max-w-md p-5 sm:p-6 space-y-4 shadow-lift"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-bold text-base text-[#0A5A72]">
                  {t("दुकानदार को पैकिंग लिस्ट भेजें", "Send Packing List to Shop")}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{packTarget.shopName}</p>
              </div>
              <button
                type="button"
                onClick={() => setPackTarget(null)}
                className="p-1.5 rounded-xl bg-slate-100 text-slate-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#F3F8F9] rounded-xl p-3 text-xs text-[#1E3440] max-h-28 overflow-y-auto whitespace-pre-wrap">
              {rawList}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => setPackFulfillment("pickup")}
                className={`py-2.5 rounded-xl border cursor-pointer ${
                  packFulfillment === "pickup"
                    ? "bg-[#0A5A72] text-white border-[#0A5A72]"
                    : "bg-white text-slate-700 border-[#D4E6EC]"
                }`}
              >
                🚶 {t("दुकान से पिकअप", "Store Pickup")}
              </button>
              <button
                type="button"
                onClick={() => setPackFulfillment("delivery")}
                className={`py-2.5 rounded-xl border cursor-pointer ${
                  packFulfillment === "delivery"
                    ? "bg-[#0A5A72] text-white border-[#0A5A72]"
                    : "bg-white text-slate-700 border-[#D4E6EC]"
                }`}
              >
                🛵 {t("होम डिलीवरी", "Home Delivery")}
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                {t("आप कब पहुँचेंगे / कब चाहिए?", "When will you pick up / need it?")}
              </label>
              <input
                value={packEta}
                onChange={(e) => setPackEta(e.target.value)}
                placeholder="जैसे: 30 मिनट में"
                className="w-full rounded-xl border border-[#D4E6EC] px-3 py-2 text-sm outline-none focus:border-[#0FA67A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                {t("कोई खास निर्देश (वैकल्पिक)", "Special note (optional)")}
              </label>
              <input
                value={packNote}
                onChange={(e) => setPackNote(e.target.value)}
                placeholder={t("जैसे: 15 गोली वाला पत्ता दें", "e.g. Give the strip of 15")}
                className="w-full rounded-xl border border-[#D4E6EC] px-3 py-2 text-sm outline-none focus:border-[#0FA67A]"
              />
            </div>

            {packErr && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 space-y-2">
                <p className="font-semibold">{packErr}</p>
                {packNeedsLogin && (
                  <Link
                    href="/account?next=/search"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A5A72] text-white font-bold"
                  >
                    {t("ग्राहक लॉगिन करें →", "Customer Login →")}
                  </Link>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={packBusy}
              className="w-full py-3 rounded-xl bg-[#0FA67A] hover:bg-[#0B8763] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
            >
              {packBusy
                ? t("भेज रहे हैं…", "Sending…")
                : t("लिस्ट दुकानदार को भेजें", "Send list to shop")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
