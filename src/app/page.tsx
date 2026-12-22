"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, ArrowRight, Ambulance, PhoneCall, Stethoscope, Store, ShieldCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { shopsQuery, useSearchRadius, useUserLocation } from "@/lib/location";
import { getMainBusinessCategories } from "@/data/marketplace";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ShopCard, type ShopCardPropsData } from "@/components/ui/ShopCard";
import { resolveCategoryId } from "@/config/categories";

/**
 * Home page for the medical app: medical stores, hospitals & clinics and
 * ambulances near the user, plus a medicine-list search box.
 */
export default function HomePage() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const { location } = useUserLocation();
  const { radiusKm } = useSearchRadius();
  const [query, setQuery] = useState("");
  const [shops, setShops] = useState<ShopCardPropsData[]>([]);
  const [loading, setLoading] = useState(true);
  const mainCategories = getMainBusinessCategories();

  useEffect(() => {
    const qs = `?${shopsQuery(location, radiusKm)}`;
    fetch(`/api/shops${qs}`)
      .then((r) => r.json())
      .catch(() => ({ shops: [] }))
      .then((sData) => {
        const all = (sData as { shops?: Array<ShopCardPropsData & { categoryId?: string }> }).shops || [];
        // Only medical stores, hospitals / clinics and ambulances belong on this app.
        setShops(all.filter((s) => resolveCategoryId(s.categoryId || s.category, s.name) !== "other"));
      })
      .finally(() => setLoading(false));
  }, [location, radiusKm]);

  const goSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = query.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  };

  const heroTitle = location?.label
    ? t(`${location.label} में आपके पास दवा, डॉक्टर और अस्पताल`, `Medicines, doctors and hospitals near ${location.label}`)
    : t("आपके पास दवा, डॉक्टर और अस्पताल", "Medicines, doctors and hospitals near you");

  return (
    <div className="space-y-6">
      <section className="rounded-[var(--radius-sheet)] bg-[var(--navy)] text-white p-5 sm:p-8 space-y-4">
        <h1 className="text-2xl sm:text-3xl font-bold leading-snug">{heroTitle}</h1>
        <p className="text-slate-200 text-sm sm:text-base">
          {t(
            "दवा की लिस्ट लिखें, हम बताएँगे कौन सा मेडिकल स्टोर पास में है और किसके पास स्टॉक है।",
            "Type your medicine list and we show which nearby medical store has it in stock."
          )}
        </p>
        <form onSubmit={goSearch} className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("जैसे: डोलो 650, ORS, विक्स", "e.g. Dolo 650, ORS, Vicks")}
            className="flex-1 min-h-[48px] rounded-xl px-4 text-stone-900 text-base"
          />
          <button
            type="submit"
            className="min-h-[48px] px-4 rounded-xl bg-[var(--emerald)] text-white font-bold inline-flex items-center gap-2"
          >
            <Search className="w-4 h-4" /> {t("खोजें", "Search")}
          </button>
        </form>
        <p className="text-xs text-slate-300">
          {t(
            "दवा की खुराक या इलाज के लिए हमेशा डॉक्टर या फ़ार्मासिस्ट से पूछें।",
            "Always ask a doctor or pharmacist about dosage or treatment."
          )}
        </p>
      </section>

      <section className="rounded-2xl border border-red-200 bg-red-50 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Ambulance className="w-6 h-6 text-red-700" />
          <div>
            <p className="font-bold text-red-900">{t("इमरजेंसी में 108 पर कॉल करें", "In an emergency, call 108")}</p>
            <p className="text-xs text-red-800">{t("सरकारी मुफ़्त एम्बुलेंस सेवा", "Free government ambulance service")}</p>
          </div>
        </div>
        <a
          href="tel:108"
          className="min-h-[44px] px-4 rounded-xl bg-red-700 text-white font-bold inline-flex items-center gap-2"
        >
          <PhoneCall className="w-4 h-4" /> 108
        </a>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-stone-900">{t("क्या चाहिए?", "What do you need?")}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {mainCategories.map((c) => (
            <Link
              key={c.id}
              href={c.href}
              className="rounded-2xl border border-stone-200 bg-white p-4 flex items-start gap-3 hover:bg-stone-50"
            >
              <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${c.accentClass}`}>
                <CategoryIcon name={c.iconName} />
              </span>
              <span className="space-y-0.5">
                <span className="block font-bold text-stone-900">{lang === "hi" ? c.hi : c.en}</span>
                <span className="block text-xs text-stone-500">{lang === "hi" ? c.descHi : c.descEn}</span>
              </span>
            </Link>
          ))}
          <Link
            href="/doctors"
            className="rounded-2xl border border-stone-200 bg-white p-4 flex items-start gap-3 hover:bg-stone-50"
          >
            <span className="w-10 h-10 rounded-xl flex items-center justify-center bg-teal-700 text-white">
              <Stethoscope className="w-5 h-5" />
            </span>
            <span className="space-y-0.5">
              <span className="block font-bold text-stone-900">{t("डॉक्टर खोजें", "Find a doctor")}</span>
              <span className="block text-xs text-stone-500">{t("OPD समय और अपॉइंटमेंट", "OPD timings and appointments")}</span>
            </span>
          </Link>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-stone-900">{t("आपके पास", "Near you")}</h2>
          <Link href="/category/medical" className="text-sm font-semibold text-[var(--emerald)] inline-flex items-center gap-1">
            {t("सभी देखें", "See all")} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-44 rounded-[var(--radius-card)] skeleton" />
            <div className="h-44 rounded-[var(--radius-card)] skeleton" />
          </div>
        ) : shops.length ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {shops.slice(0, 6).map((s) => (
              <ShopCard key={s.id} shop={s} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-stone-500">
            {t("अभी आपके पास कोई स्टोर या अस्पताल नहीं जुड़ा है।", "No store or hospital has joined near you yet.")}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Store className="w-6 h-6 text-stone-700" />
          <div>
            <p className="font-bold text-stone-900">
              {t("मेडिकल स्टोर, दवा होलसेलर, क्लिनिक या अस्पताल चलाते हैं?", "Run a medical store, wholesale, clinic or hospital?")}
            </p>
            <p className="text-xs text-stone-500 inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              {t("लाइसेंस जाँच के बाद ही पेज लाइव होता है", "Your page goes live only after licence checks")}
            </p>
          </div>
        </div>
        <Link href="/vendor" className="min-h-[44px] px-4 rounded-xl bg-stone-900 text-white font-bold inline-flex items-center">
          {t("रजिस्टर करें", "Register")}
        </Link>
      </section>
    </div>
  );
}
