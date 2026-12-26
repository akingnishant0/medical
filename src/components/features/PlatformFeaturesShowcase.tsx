"use client";

/**
 * Features page body: what MediList gives a business, the registration steps,
 * and what to keep ready. Product facts only (no rule claims, no prices).
 */
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Globe,
  LayoutTemplate,
  MessageCircle,
  QrCode,
  Search,
  Store,
  Truck,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { KEEP_READY, PLATFORM_FEATURES, REGISTRATION_STEPS, type PlatformFeatureItem } from "@/data/platform-features";
import { TemplateStrip } from "@/components/templates/TemplateGallery";
import { pricingLine } from "@/lib/compliance";

const FEATURE_ICONS: Record<PlatformFeatureItem["id"], typeof Globe> = {
  page: Globe,
  listing: Search,
  qr: QrCode,
  "store-panel": Store,
  "health-panel": Building2,
  "wholesale-panel": Truck,
};

const SUPPORT_WA =
  "https://wa.me/918527534903?text=%E0%A4%A8%E0%A4%AE%E0%A4%B8%E0%A5%8D%E0%A4%A4%E0%A5%87%2C%20%E0%A4%AE%E0%A5%81%E0%A4%9D%E0%A5%87%20MediList%20%E0%A4%AA%E0%A4%B0%20%E0%A4%85%E0%A4%AA%E0%A4%A8%E0%A4%BE%20%E0%A4%B8%E0%A5%8D%E0%A4%9F%E0%A5%8B%E0%A4%B0%20%E0%A4%B2%E0%A4%BF%E0%A4%B8%E0%A5%8D%E0%A4%9F%20%E0%A4%95%E0%A4%B0%E0%A4%A8%E0%A4%BE%20%E0%A4%B9%E0%A5%88%E0%A5%A4";

export function PlatformFeaturesShowcase() {
  const { t } = useI18n();

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-[var(--radius-sheet)] bg-gradient-to-br from-[#0F1F3D] to-[#0A5A72] text-white p-5 sm:p-8">
        <div className="absolute inset-0 bg-cross-grid opacity-40" aria-hidden />
        <div className="relative max-w-2xl space-y-3">
          <h1 className="text-2xl sm:text-4xl font-bold leading-snug">
            {t("MediList पर क्या मिलता है और कैसे जुड़ें", "What MediList gives you and how to join")}
          </h1>
          <p className="text-sm sm:text-base text-slate-200">
            {t(
              "मेडिकल स्टोर, अस्पताल, क्लिनिक, लैब, एम्बुलेंस और दवा होलसेलर के लिए।",
              "For medical stores, hospitals, clinics, labs, ambulances and medicine wholesalers."
            )}
          </p>
          <p className="inline-flex items-center px-3 py-1.5 rounded-xl bg-emerald-400/20 border border-emerald-300/40 text-sm font-bold text-emerald-50">
            {t(`${pricingLine("hi")}। मरीज़ों से कोई पैसा नहीं।`, `${pricingLine("en")}. Patients never pay.`)}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href="/vendor" className="min-h-[48px] px-5 rounded-xl bg-white text-[#0F1F3D] font-bold inline-flex items-center gap-2">
              {t("रजिस्टर करें", "Register")} <ArrowRight className="w-4 h-4" aria-hidden />
            </Link>
            <a href="#steps" className="min-h-[48px] px-5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold inline-flex items-center gap-2">
              {t("रजिस्ट्रेशन के स्टेप", "Registration steps")}
            </a>
          </div>
        </div>
      </section>

      {/* What we give */}
      <section className="space-y-3" aria-labelledby="what-we-give">
        <h2 id="what-we-give" className="text-lg font-bold text-slate-900">{t("हम क्या देते हैं", "What we give you")}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {PLATFORM_FEATURES.map((f) => {
            const Icon = FEATURE_ICONS[f.id];
            return (
              <div key={f.id} className="bg-white rounded-2xl border border-[var(--border)] p-4 sm:p-5 space-y-2 shadow-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="w-10 h-10 rounded-xl bg-[var(--navy-soft)] text-[var(--navy)] inline-flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden />
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--emerald-soft)] text-[var(--emerald-dark)] text-[11px] font-bold">
                    {t(f.forHi, f.forEn)}
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">{t(f.titleHi, f.titleEn)}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{t(f.descHi, f.descEn)}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Registration steps */}
      <section id="steps" className="scroll-mt-24 bg-white rounded-3xl border border-[var(--border)] p-4 sm:p-6 space-y-4 shadow-card" aria-labelledby="reg-steps">
        <h2 id="reg-steps" className="text-lg font-bold text-slate-900">
          {t(`रजिस्ट्रेशन के ${REGISTRATION_STEPS.length} स्टेप`, `Registration in ${REGISTRATION_STEPS.length} steps`)}
        </h2>
        <ol className="space-y-0">
          {REGISTRATION_STEPS.map((s, i) => (
            <li key={s.titleEn} className="relative flex gap-3 pb-5 last:pb-0">
              {i < REGISTRATION_STEPS.length - 1 && (
                <span className="absolute left-4 top-8 bottom-0 w-0.5 bg-[var(--border)]" aria-hidden />
              )}
              <span className="relative w-8 h-8 rounded-full bg-[var(--navy)] text-white text-sm font-extrabold flex items-center justify-center shrink-0">
                {i + 1}
              </span>
              <div className="pt-1">
                <p className="text-sm font-bold text-slate-900">{t(s.titleHi, s.titleEn)}</p>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{t(s.descHi, s.descEn)}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link href="/vendor" className="min-h-[48px] px-5 rounded-xl bg-[var(--navy)] hover:bg-[var(--navy-dark)] text-white font-bold inline-flex items-center gap-2">
          {t("अभी रजिस्टर करें", "Register now")} <ArrowRight className="w-4 h-4" aria-hidden />
        </Link>
      </section>

      {/* Keep ready */}
      <section className="space-y-3" aria-labelledby="keep-ready">
        <h2 id="keep-ready" className="text-lg font-bold text-slate-900">{t("रजिस्टर करने से पहले ये तैयार रखें", "Keep these ready before you register")}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {KEEP_READY.map((k) => (
            <div key={k.en} className="rounded-2xl bg-white border border-[var(--border)] p-4 space-y-2">
              <p className="text-sm font-bold text-slate-900">{t(k.hi, k.en)}</p>
              <ul className="space-y-1.5">
                {k.itemsHi.map((item, i) => (
                  <li key={item} className="flex items-start gap-2 text-xs sm:text-sm text-slate-700">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[var(--emerald)]" aria-hidden />
                    {t(item, k.itemsEn[i] || item)}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          {t("आधार, PAN जैसे निजी नंबर किसी पेज पर नहीं दिखाए जाते।", "Private numbers like Aadhaar or PAN are never shown on any page.")}
        </p>
      </section>

      {/* Designs */}
      <section className="space-y-3" aria-labelledby="designs">
        <h2 id="designs" className="text-lg font-bold text-slate-900 inline-flex items-center gap-2">
          <LayoutTemplate className="w-5 h-5 text-[var(--navy)]" aria-hidden /> {t("10 पेज डिज़ाइन", "10 page designs")}
        </h2>
        <TemplateStrip />
      </section>

      <section className="rounded-3xl bg-white border border-[var(--border)] p-5 flex flex-wrap items-center justify-between gap-3 shadow-card">
        <p className="text-sm font-semibold text-slate-800">{t("कोई सवाल है? हम हिंदी में मदद करते हैं।", "Have a question? We help in Hindi and English.")}</p>
        <a
          href={SUPPORT_WA}
          target="_blank"
          rel="noreferrer"
          className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-1.5"
        >
          <MessageCircle className="w-4 h-4" aria-hidden /> WhatsApp: +91 85275 34903
        </a>
      </section>
    </div>
  );
}
