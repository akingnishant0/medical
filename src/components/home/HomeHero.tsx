"use client";

/**
 * Home page hero: clear heading, a large medicine search, tidy quick chips,
 * three plain trust points and (on larger screens) an example result card.
 * The card is marked as an example; no real shop, number or review is shown.
 * Pure CSS/SVG, no images, so it stays light on phones.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Check,
  HeartPulse,
  MapPin,
  MessageCircle,
  Phone,
  Pill,
  PhoneCall,
  Search,
  ShieldCheck,
  Siren,
  Store,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";

const QUICK_MEDICINES = ["Dolo 650", "ORS", "Crocin", "Pan-D", "Azithral"];

function ExampleResultCard() {
  const { t } = useI18n();
  const rows = [
    { hi: "डोलो 650", en: "Dolo 650", ok: true },
    { hi: "ORS घोल", en: "ORS", ok: true },
    { hi: "विक्स", en: "Vicks", ok: false },
  ];
  return (
    <div className="relative w-full max-w-sm" aria-hidden>
      <div className="absolute -inset-4 rounded-[2rem] bg-white/10 blur-xl" />
      <div className="relative rounded-3xl bg-white text-slate-900 shadow-2xl p-4 space-y-3 rotate-[1.5deg]">
        <div className="flex items-center justify-between">
          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-500">
            {t("उदाहरण", "Example")}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--emerald-soft)] text-[10px] font-bold text-[var(--emerald-dark)]">
            ● {t("अभी खुला", "Open now")}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[var(--emerald)] to-[var(--navy)] text-white flex items-center justify-center shrink-0">
            <Pill className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="font-bold leading-tight">{t("आपके पास का मेडिकल स्टोर", "A medical store near you")}</p>
            <p className="text-xs text-slate-500 inline-flex items-center gap-1">
              <MapPin className="w-3 h-3" /> {t("दूरी और रास्ता", "Distance and directions")}
            </p>
          </div>
        </div>
        <div className="rounded-2xl bg-slate-50 border border-slate-100 divide-y divide-slate-100">
          {rows.map((r) => (
            <div key={r.en} className="flex items-center justify-between px-3 py-2 text-sm">
              <span className="font-semibold text-slate-800">{t(r.hi, r.en)}</span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                  r.ok ? "text-[var(--emerald-dark)]" : "text-amber-700"
                }`}
              >
                {r.ok ? <Check className="w-3.5 h-3.5" /> : null}
                {r.ok ? t("स्टॉक में", "In stock") : t("पूछें", "Ask")}
              </span>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <span className="min-h-[38px] rounded-xl bg-[var(--navy)] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5">
            <Phone className="w-3.5 h-3.5" /> {t("कॉल", "Call")}
          </span>
          <span className="min-h-[38px] rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5">
            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
          </span>
        </div>
      </div>
      <div className="absolute -left-6 bottom-8 rounded-2xl bg-white shadow-lift px-3 py-2 flex items-center gap-2 -rotate-3">
        <BadgeCheck className="w-5 h-5 text-[var(--emerald)]" />
        <span className="text-[11px] font-bold text-slate-800 leading-tight">
          {t("लाइसेंस जाँच के बाद", "Shown after")}
          <br />
          {t("ही हरा निशान", "a licence check")}
        </span>
      </div>
    </div>
  );
}

export function HomeHero({ locationLabel }: { locationLabel?: string | null }) {
  const { t } = useI18n();
  const router = useRouter();
  const [query, setQuery] = useState("");

  const goSearch = (q: string) => {
    const v = q.trim();
    router.push(v ? `/search?q=${encodeURIComponent(v)}` : "/search");
  };

  return (
    <div className="space-y-3">
      <section className="relative overflow-hidden rounded-[var(--radius-sheet)] bg-[#06384A] text-white">
        {/* Background: soft colour glow + light grid, no images */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,#0B8763_0%,transparent_55%),radial-gradient(ellipse_at_bottom_right,#0A5A72_0%,transparent_60%)]" aria-hidden />
        <div className="absolute inset-0 bg-cross-grid opacity-40" aria-hidden />

        <div className="relative grid lg:grid-cols-[1.25fr_1fr] gap-8 items-center p-5 sm:p-8 lg:p-10">
          <div className="space-y-5 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-emerald-100">
              <HeartPulse className="w-3.5 h-3.5 text-emerald-300" aria-hidden />
              {locationLabel
                ? t(`${locationLabel} और आसपास`, `${locationLabel} and nearby`)
                : t("दवा • डॉक्टर • अस्पताल • एम्बुलेंस", "Medicines • Doctors • Hospitals • Ambulance")}
            </span>

            <h1 className="text-[1.9rem] leading-[1.15] sm:text-5xl sm:leading-[1.1] font-extrabold tracking-tight">
              {t("पास की दवा दुकान,", "The nearest pharmacy,")}
              <br />
              <span className="text-emerald-300">{t("डॉक्टर और अस्पताल", "doctor and hospital")}</span>
              <br className="hidden sm:block" /> {t("एक जगह", "in one place")}
            </h1>

            <p className="text-sm sm:text-lg text-emerald-50/85 max-w-xl">
              {t(
                "दवा का नाम लिखें। हम बताएँगे पास के किस मेडिकल स्टोर पर मिलेगी, और आप सीधे कॉल कर सकें।",
                "Type a medicine name. We show which nearby medical store has it, so you can call them directly."
              )}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                goSearch(query);
              }}
              className="rounded-2xl bg-white p-2 shadow-2xl ring-4 ring-white/10"
            >
              <label htmlFor="hero-search" className="sr-only">
                {t("दवा का नाम", "Medicine name")}
              </label>
              <div className="flex items-center gap-2">
                <span className="hidden sm:flex w-11 h-11 rounded-xl bg-[var(--emerald-soft)] text-[var(--emerald-dark)] items-center justify-center shrink-0">
                  <Pill className="w-5 h-5" aria-hidden />
                </span>
                <input
                  id="hero-search"
                  type="search"
                  enterKeyHint="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("दवा का नाम लिखें, जैसे डोलो 650", "Type a medicine, e.g. Dolo 650")}
                  className="flex-1 min-w-0 min-h-[48px] px-2 bg-transparent text-slate-900 text-base sm:text-lg outline-none placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  className="min-h-[48px] px-4 sm:px-6 rounded-xl bg-[var(--emerald)] hover:bg-[var(--emerald-dark)] text-white font-bold inline-flex items-center gap-2 cursor-pointer transition shrink-0"
                >
                  <Search className="w-5 h-5" aria-hidden />
                  <span className="max-[380px]:sr-only">{t("खोजें", "Search")}</span>
                </button>
              </div>
            </form>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
              <span className="text-xs font-semibold text-emerald-100/80 shrink-0">{t("लोग खोजते हैं:", "Popular:")}</span>
              {QUICK_MEDICINES.map((med) => (
                <button
                  key={med}
                  type="button"
                  onClick={() => goSearch(med)}
                  className="shrink-0 min-h-[34px] px-3 rounded-full border border-white/25 bg-white/5 hover:bg-white hover:text-[#06384A] text-xs font-bold text-white transition cursor-pointer"
                >
                  {med}
                </button>
              ))}
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              {[
                { Icon: ShieldCheck, hi: "लाइसेंस जाँच के बाद ही हरा निशान", en: "Green mark only after a licence check" },
                { Icon: Phone, hi: "सीधे दुकान से बात, कोई बीच वाला नहीं", en: "Talk to the store directly, no middleman" },
                { Icon: Store, hi: "मरीज़ों के लिए पूरी तरह मुफ़्त", en: "Completely free for patients" },
              ].map(({ Icon, hi, en }) => (
                <li key={en} className="flex items-center gap-2 text-xs sm:text-[13px] font-semibold text-emerald-50/90">
                  <span className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-emerald-300" aria-hidden />
                  </span>
                  {t(hi, en)}
                </li>
              ))}
            </ul>
          </div>

          <div className="hidden lg:flex justify-center">
            <ExampleResultCard />
          </div>
        </div>

        <div className="relative border-t border-white/10 px-5 sm:px-8 lg:px-10 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="text-emerald-50/70">
            {t("दवा की खुराक या इलाज के लिए हमेशा डॉक्टर या फ़ार्मासिस्ट से पूछें।", "Always ask a doctor or pharmacist about dosage or treatment.")}
          </p>
          <a href="#for-business" className="font-bold text-white inline-flex items-center gap-1.5 hover:underline underline-offset-4">
            <Store className="w-3.5 h-3.5" aria-hidden /> {t("अपना स्टोर या अस्पताल जोड़ें →", "Add your store or hospital →")}
          </a>
        </div>
      </section>

      {/* Emergency */}
      <section className="rounded-2xl bg-red-600 text-white p-3 sm:p-4 flex items-center justify-between gap-3 shadow-card">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Siren className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden />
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
          <PhoneCall className="w-4 h-4" aria-hidden /> 108
        </a>
      </section>
    </div>
  );
}
