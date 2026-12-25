"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  ArrowRight,
  PhoneCall,
  Stethoscope,
  Store,
  ShieldCheck,
  BadgeCheck,
  Clock,
  HeartPulse,
  Pill,
  Siren,
  LayoutTemplate,
  Sparkles,
  Hospital,
  Ambulance,
  MapPin,
  IndianRupee,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { shopsQuery, useSearchRadius, useUserLocation } from "@/lib/location";
import { getMainBusinessCategories } from "@/data/marketplace";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ShopCard, type ShopCardPropsData } from "@/components/ui/ShopCard";
import { resolveCategoryId } from "@/config/categories";
import { PlatformFeaturesShowcase } from "@/components/features/PlatformFeaturesShowcase";

interface HomeDoctor {
  id: string;
  doctorName: string;
  qualification: string;
  councilName: string;
  clinicName: string;
  clinicAddress: string;
  district: string;
  timings: string;
  feesInr: number | null;
  verified: boolean;
}

type HomeTab = "all" | "medical" | "health" | "doctors" | "ambulance";

const QUICK_MEDICINES = ["Dolo 650", "ORS", "Crocin", "Pan-D", "Azithral"];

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
  const [doctors, setDoctors] = useState<HomeDoctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<HomeTab>("all");
  const mainCategories = getMainBusinessCategories();

  useEffect(() => {
    const qs = `?${shopsQuery(location, radiusKm)}`;
    Promise.all([
      fetch(`/api/shops${qs}`)
        .then((r) => r.json())
        .catch(() => ({ shops: [] })),
      fetch("/api/features")
        .then((r) => (r.ok ? r.json() : {}))
        .then((f: { FEATURE_DOCTOR_DIRECTORY?: boolean }) =>
          f.FEATURE_DOCTOR_DIRECTORY
            ? fetch("/api/doctors")
                .then((r) => (r.ok ? r.json() : { doctors: [] }))
                .catch(() => ({ doctors: [] }))
            : { doctors: [] }
        )
        .catch(() => ({ doctors: [] })),
    ])
      .then(([sData, dData]) => {
        const all = (sData as { shops?: Array<ShopCardPropsData & { categoryId?: string }> }).shops || [];
        // Only medical stores, hospitals / clinics and ambulances belong on this app.
        setShops(all.filter((s) => resolveCategoryId(s.categoryId || s.category, s.name) !== "other"));
        setDoctors((dData as { doctors?: HomeDoctor[] }).doctors || []);
      })
      .finally(() => setLoading(false));
  }, [location, radiusKm]);

  const goSearch = (e?: React.FormEvent, overrideQuery?: string) => {
    if (e) e.preventDefault();
    const q = (overrideQuery ?? query).trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  };

  const counts = useMemo(() => {
    let medical = 0;
    let health = 0;
    let ambulance = 0;
    for (const s of shops) {
      const cat = resolveCategoryId(s.categoryId || s.category, s.name);
      if (cat === "medical") medical++;
      else if (cat === "health") health++;
      else if (cat === "ambulance") ambulance++;
    }
    return { medical, health, ambulance, doctors: doctors.length };
  }, [shops, doctors.length]);

  const filteredShops = useMemo(() => {
    if (activeTab === "all") return shops;
    if (activeTab === "doctors") return [];
    return shops.filter((s) => resolveCategoryId(s.categoryId || s.category, s.name) === activeTab);
  }, [shops, activeTab]);

  const heroTitle = location?.label
    ? t(`${location.label} में आपके पास दवा, डॉक्टर और अस्पताल`, `Medicines, doctors and hospitals near ${location.label}`)
    : t("आपके पास दवा, डॉक्टर और अस्पताल", "Medicines, doctors and hospitals near you");

  return (
    <div className="space-y-6">
      {/* Hero: medicine-list search */}
      <section className="relative overflow-hidden rounded-[var(--radius-sheet)] bg-gradient-to-br from-[#074457] via-[#0A5A72] to-[#0B8763] text-white p-5 sm:p-8">
        <div className="absolute inset-0 bg-cross-grid opacity-70" aria-hidden />
        <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-white/10" aria-hidden />
        <svg viewBox="0 0 240 40" className="absolute right-4 bottom-4 w-48 h-8 text-emerald-300/50" fill="none" aria-hidden>
          <path className="ecg-line" d="M0 20 H70 L80 20 L88 6 L98 34 L108 12 L116 20 H150 L158 14 L166 20 H240" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="relative space-y-4 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
            <HeartPulse className="w-3.5 h-3.5" aria-hidden /> {t("दवा • डॉक्टर • अस्पताल • एम्बुलेंस", "Medicines • Doctors • Hospitals • Ambulance")}
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold leading-snug">{heroTitle}</h1>
          <p className="text-emerald-50/90 text-sm sm:text-base">
            {t(
              "दवा की लिस्ट लिखें, हम बताएँगे कौन सा मेडिकल स्टोर पास में है और किसके पास स्टॉक है।",
              "Type your medicine list and we show which nearby medical store has it in stock."
            )}
          </p>
          <form onSubmit={(e) => goSearch(e)} className="flex gap-2 bg-white rounded-2xl p-1.5 shadow-lift">
            <label className="flex-1 flex items-center gap-2 px-2.5">
              <Pill className="w-5 h-5 text-[var(--emerald)] shrink-0" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("जैसे: डोलो 650, ORS, विक्स", "e.g. Dolo 650, ORS, Vicks")}
                className="w-full min-h-[44px] bg-transparent text-slate-900 text-base outline-none placeholder:text-slate-400"
              />
            </label>
            <button
              type="submit"
              className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-[var(--emerald)] hover:bg-[var(--emerald-dark)] text-white font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-4 h-4" /> <span className="max-[360px]:hidden">{t("खोजें", "Search")}</span>
            </button>
          </form>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-emerald-100 inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" aria-hidden /> {t("तुरंत खोजें:", "Quick:")}
            </span>
            {QUICK_MEDICINES.map((med) => (
              <button
                key={med}
                type="button"
                onClick={() => goSearch(undefined, med)}
                className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition cursor-pointer"
              >
                {med}
              </button>
            ))}
          </div>
          <p className="text-xs text-emerald-50/80">
            {t(
              "दवा की खुराक या इलाज के लिए हमेशा डॉक्टर या फ़ार्मासिस्ट से पूछें।",
              "Always ask a doctor or pharmacist about dosage or treatment."
            )}
          </p>
        </div>
      </section>

      {/* Emergency */}
      <section className="rounded-2xl bg-red-600 text-white p-4 flex items-center justify-between gap-3 shadow-card">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Siren className="w-6 h-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-bold">{t("इमरजेंसी में 108 पर कॉल करें", "In an emergency, call 108")}</p>
            <p className="text-xs text-red-100">{t("सरकारी मुफ़्त एम्बुलेंस सेवा, 24 घंटे", "Free government ambulance, 24 hours")}</p>
          </div>
        </div>
        <a
          href="tel:108"
          className="min-h-[48px] px-5 rounded-xl bg-white text-red-700 font-extrabold inline-flex items-center gap-2 shrink-0"
        >
          <PhoneCall className="w-4 h-4" /> 108
        </a>
      </section>

      {/* What do you need */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">{t("क्या चाहिए?", "What do you need?")}</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {mainCategories.map((c) => (
            <Link
              key={c.id}
              href={c.href}
              className="group rounded-2xl border border-[var(--border)] bg-white p-4 flex flex-col gap-3 hover:shadow-lift hover:-translate-y-0.5 transition"
            >
              <span className={`w-12 h-12 rounded-2xl flex items-center justify-center ${c.accentClass}`}>
                <CategoryIcon name={c.iconName} />
              </span>
              <span className="space-y-0.5">
                <span className="block font-bold text-slate-900 leading-snug">{lang === "hi" ? c.hi : c.en}</span>
                <span className="block text-xs text-slate-500 leading-snug">{lang === "hi" ? c.descHi : c.descEn}</span>
              </span>
            </Link>
          ))}
          <Link
            href="/doctors"
            className="group rounded-2xl border border-[var(--border)] bg-white p-4 flex flex-col gap-3 hover:shadow-lift hover:-translate-y-0.5 transition"
          >
            <span className="w-12 h-12 rounded-2xl flex items-center justify-center bg-teal-100 text-teal-700">
              <Stethoscope className="w-6 h-6" />
            </span>
            <span className="space-y-0.5">
              <span className="block font-bold text-slate-900 leading-snug">{t("डॉक्टर खोजें", "Find a doctor")}</span>
              <span className="block text-xs text-slate-500 leading-snug">{t("OPD समय और अपॉइंटमेंट", "OPD timings and appointments")}</span>
            </span>
          </Link>
        </div>
      </section>

      {/* Why trust */}
      <section className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          { icon: BadgeCheck, hi: "लाइसेंस जाँच के बाद लाइव", en: "Live after licence check" },
          { icon: ShieldCheck, hi: "फ़ार्मासिस्ट की जानकारी", en: "Pharmacist details" },
          { icon: Clock, hi: "आज का स्टॉक और समय", en: "Today's stock & hours" },
        ].map((f) => (
          <div key={f.en} className="rounded-2xl bg-[var(--navy-soft)] border border-[var(--border)] p-3 text-center">
            <f.icon className="w-5 h-5 mx-auto text-[var(--navy)]" aria-hidden />
            <p className="text-[11px] sm:text-xs font-semibold text-[var(--navy)] mt-1.5 leading-snug">{lang === "hi" ? f.hi : f.en}</p>
          </div>
        ))}
      </section>

      {/* Near you */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">{t("आपके पास", "Near you")}</h2>
          <Link
            href={activeTab === "doctors" ? "/doctors" : activeTab === "health" ? "/category/healthcare" : activeTab === "ambulance" ? "/category/ambulance" : "/category/medical"}
            className="text-sm font-semibold text-[var(--emerald-dark)] inline-flex items-center gap-1"
          >
            {t("सभी देखें", "See all")} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: "all" as const, label: t("सभी", "All"), count: shops.length, Icon: null },
            { id: "medical" as const, label: t("मेडिकल स्टोर", "Medical Stores"), count: counts.medical, Icon: Pill },
            { id: "health" as const, label: t("अस्पताल व क्लिनिक", "Hospitals & Clinics"), count: counts.health, Icon: Hospital },
            { id: "doctors" as const, label: t("डॉक्टर", "Doctors"), count: counts.doctors, Icon: Stethoscope },
            { id: "ambulance" as const, label: t("एम्बुलेंस", "Ambulance"), count: counts.ambulance, Icon: Ambulance },
          ].map((tab) => {
            const active = activeTab === tab.id;
            const TabIcon = tab.Icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition cursor-pointer ${
                  active
                    ? "bg-[var(--navy)] text-white shadow-sm"
                    : "bg-white border border-[var(--border)] text-slate-700 hover:bg-slate-50"
                }`}
              >
                {TabIcon && <TabIcon className={`w-3.5 h-3.5 ${active ? "text-[#34d399]" : "text-slate-500"}`} />}
                <span>{tab.label}</span>
                {!loading && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                      active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-44 rounded-[var(--radius-card)] skeleton" />
            <div className="h-44 rounded-[var(--radius-card)] skeleton" />
          </div>
        ) : activeTab === "doctors" ? (
          doctors.length ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {doctors.slice(0, 6).map((d) => (
                <Link
                  key={d.id}
                  href="/doctors"
                  className="bg-white rounded-[var(--radius-card)] border border-[var(--border)] shadow-[var(--shadow-card)] p-4 space-y-2.5 hover:shadow-lift transition block"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-[var(--navy-soft)] border border-[var(--border)] text-[var(--navy)] font-bold flex items-center justify-center shrink-0">
                        <Stethoscope className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--navy)] truncate">{d.doctorName}</p>
                        <p className="text-xs font-semibold text-[var(--emerald-dark)] truncate">{d.qualification}</p>
                        {d.clinicName && <p className="text-xs text-slate-500 truncate">{d.clinicName}</p>}
                      </div>
                    </div>
                    {d.verified && (
                      <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--emerald-soft)] text-[var(--emerald-dark)] text-[11px] font-bold">
                        <BadgeCheck className="w-3.5 h-3.5" /> {t("सत्यापित", "Verified")}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 pt-1">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80">
                      <Clock className="w-3.5 h-3.5 text-slate-500" /> {d.timings}
                    </span>
                    {d.feesInr !== null && (
                      <span className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-[var(--emerald-soft)] text-[var(--emerald-dark)] font-bold">
                        <IndianRupee className="w-3 h-3" /> {d.feesInr}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-slate-500 truncate">
                      <MapPin className="w-3.5 h-3.5 shrink-0" /> {d.clinicAddress}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-white p-6 text-center text-sm text-slate-500">
              {t("अभी कोई डॉक्टर सूचीबद्ध नहीं है।", "No doctors listed yet.")}
            </div>
          )
        ) : filteredShops.length ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredShops.slice(0, 6).map((s) => (
              <ShopCard key={s.id} shop={s} />
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-white p-5 text-center text-sm text-slate-600">
              {t("अभी आपके पास कोई स्टोर या अस्पताल नहीं जुड़ा है — नीचे देखें MediList क्या-क्या कर सकता है।", "No store or hospital has joined near you yet — see everything MediList can do below.")}
            </div>
            <PlatformFeaturesShowcase />
          </div>
        )}
      </section>

      {/* Compact Features Link Bar when listings exist */}
      {!loading && shops.length > 0 && (
        <div className="rounded-2xl bg-white border border-[var(--border)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-700">
            {t("अपना मेडिकल स्टोर वेबसाइट, QR पोस्टर, Marg स्टॉक व UP FSDA कम्प्लायंस शुरू करें", "Launch your pharmacy website, counter QR poster, Marg stock & UP FSDA compliance")}
          </span>
          <div className="flex items-center gap-3">
            <Link href="/features" className="font-bold text-[#0A5A72] hover:underline">
              {t("सभी फीचर्स →", "All Features →")}
            </Link>
            <Link href="/fsda-order" className="font-bold text-emerald-700 hover:underline">
              {t("UP FSDA गाइड →", "UP FSDA Guide →")}
            </Link>
          </div>
        </div>
      )}

      {/* Featured Verified Doctors Preview */}
      {activeTab === "all" && doctors.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-[var(--navy)]" />
              {t("प्रमुख सत्यापित डॉक्टर", "Featured Verified Doctors")}
            </h2>
            <Link href="/doctors" className="text-sm font-semibold text-[var(--emerald-dark)] inline-flex items-center gap-1">
              {t("सभी डॉक्टर", "All doctors")} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {doctors.slice(0, 3).map((d) => (
              <Link
                key={d.id}
                href="/doctors"
                className="bg-white rounded-2xl border border-[var(--border)] p-4 space-y-2 hover:shadow-lift transition block"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[var(--navy)] truncate">{d.doctorName}</p>
                    <p className="text-xs font-semibold text-[var(--emerald-dark)] truncate">{d.qualification}</p>
                  </div>
                  {d.verified && <BadgeCheck className="w-4 h-4 text-[var(--emerald)] shrink-0" />}
                </div>
                <p className="text-xs text-slate-500 truncate">{d.clinicName || d.clinicAddress}</p>
                <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                  <span className="text-slate-600 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {d.timings}
                  </span>
                  {d.feesInr !== null && <span className="font-bold text-[var(--emerald-dark)]">₹{d.feesInr}</span>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Vendor CTA */}
      <section className="relative overflow-hidden rounded-[var(--radius-sheet)] bg-gradient-to-br from-[#0F1F3D] to-[#0A5A72] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="absolute inset-0 bg-cross-grid opacity-40" aria-hidden />
        <div className="relative flex items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <Store className="w-6 h-6" aria-hidden />
          </span>
          <div>
            <p className="font-bold">
              {t("मेडिकल स्टोर, दवा होलसेलर, क्लिनिक या अस्पताल चलाते हैं?", "Run a medical store, wholesale, clinic or hospital?")}
            </p>
            <p className="text-xs text-slate-200 inline-flex items-center gap-1">
              <LayoutTemplate className="w-3.5 h-3.5" aria-hidden />
              {t("अपना पेज 10 डिज़ाइन में से चुनें, लाइसेंस जाँच के बाद लाइव", "Pick from 10 page designs, live after licence check")}
            </p>
          </div>
        </div>
        <Link href="/vendor" className="relative min-h-[48px] px-5 rounded-xl bg-white text-[#0F1F3D] font-bold inline-flex items-center gap-2">
          {t("रजिस्टर करें", "Register")} <ArrowRight className="w-4 h-4" />
        </Link>
      </section>
    </div>
  );
}
