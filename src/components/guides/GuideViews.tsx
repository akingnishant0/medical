"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileCheck2,
  LifeBuoy,
  Phone,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import {
  PHARMACY_GUIDES,
  UP_FSDA_CORE_REQUIREMENTS,
  UP_FSDA_FAQS,
  type PharmacyGuide,
} from "@/data/pharmacy-guides";

export function FsdaOrderView() {
  const { t } = useI18n();

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[var(--navy)]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t("होम पर वापस जाएँ", "Back to Home")}</span>
      </Link>

      <header className="rounded-[var(--radius-sheet)] bg-gradient-to-br from-[#074457] via-[#0A5A72] to-[#0B8763] text-white p-6 sm:p-8 space-y-3 shadow-lift">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
          <FileCheck2 className="w-4 h-4" />
          <span>{t("UP FSDA मेडिकल स्टोर जानकारी", "UP FSDA Pharmacy Compliance Guide")}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold leading-snug">
          {t(
            "उत्तर प्रदेश मेडिकल स्टोर वेबसाइट व काउंटर कम्प्लायंस गाइड",
            "Uttar Pradesh Pharmacy Website & Counter Compliance Guide"
          )}
        </h1>
        <p className="text-sm text-emerald-50/90 max-w-2xl">
          {t(
            "रिटेल मेडिकल स्टोर, अस्पताल फ़ार्मेसी और दवा विक्रेताओं के लिए वेबसाइट, लाइसेंस, फ़ार्मासिस्ट, साप्ताहिक स्टॉक और काउंटर QR से जुड़ी मुख्य जानकारी एक जगह।",
            "Clear bilingual guide to website, drug licence, registered pharmacist, weekly stock, hospital PTR/PTC, and counter QR requirements."
          )}
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <Link
            href="/vendor"
            className="min-h-[44px] px-5 rounded-xl bg-white text-[#074457] text-xs font-bold inline-flex items-center gap-1.5"
          >
            {t("अपना स्टोर मुफ्त जोड़ें", "List Your Pharmacy Free")} <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/guides"
            className="min-h-[44px] px-5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <BookOpen className="w-4 h-4" /> {t("सभी 8 मालिक गाइड पढ़ें", "Read All 8 Owner Guides")}
          </Link>
        </div>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          {t("5 मुख्य वेबसाइट और काउंटर आवश्यकताएँ", "5 Core Website & Counter Requirements")}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {UP_FSDA_CORE_REQUIREMENTS.map((item) => (
            <div
              key={item.num}
              className="bg-white rounded-2xl border border-[var(--border)] p-4 space-y-1.5 shadow-card"
            >
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-xs font-extrabold">
                  {item.num}
                </span>
                <h3 className="font-bold text-sm text-[var(--navy)]">
                  {t(item.titleHi, item.titleEn)}
                </h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t(item.descHi, item.descEn)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
            <ShieldCheck className="w-5 h-5" />
            <span>{t("मरीज़ सुरक्षा व PvPI हेल्पलाइन", "Patient Safety & PvPI Helpline")}</span>
          </div>
          <p className="text-xs text-emerald-950/85 leading-relaxed">
            {t(
              "दवा से किसी भी साइड-इफेक्ट (ADR) की रिपोर्ट भारत सरकार के Pharmacovigilance Programme of India (PvPI) टोल-फ्री नंबर 1800-180-3024 पर की जा सकती है।",
              "Suspected Adverse Drug Reactions (ADR) can be reported to India's Pharmacovigilance Programme (PvPI) toll-free helpline: 1800-180-3024."
            )}
          </p>
          <a
            href="tel:18001803024"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 underline"
          >
            <Phone className="w-3.5 h-3.5" /> 1800-180-3024 (PvPI Toll-Free)
          </a>
        </div>

        <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
            <ShieldAlert className="w-5 h-5" />
            <span>{t("महत्वपूर्ण कानूनी अस्वीकरण", "Important Non-Government Disclaimer")}</span>
          </div>
          <p className="text-xs text-amber-950/85 leading-relaxed">
            {t(
              "MediList.in एक निजी सेवा है — यह UP FSDA या किसी सरकारी विभाग द्वारा संचालित या प्रमाणित नहीं है। यहाँ दी गई जानकारी केवल मार्गदर्शन के लिए है; अंतिम नियम के लिए मूल सरकारी आदेश व जिला औषधि निरीक्षक के निर्देश मान्य हैं।",
              "MediList.in is a private service, not operated, approved, or certified by UP FSDA or any government authority. Content here is informational only; consult the official order and your District Drug Inspector."
            )}
          </p>
        </div>
      </section>

      <section className="bg-white rounded-3xl border border-[var(--border)] p-5 sm:p-6 space-y-4 shadow-card">
        <h2 className="text-lg font-bold text-slate-900">
          {t("अक्सर पूछे जाने वाले सवाल (FAQs)", "Frequently Asked Questions")}
        </h2>
        <div className="divide-y divide-slate-100">
          {UP_FSDA_FAQS.map((f, idx) => (
            <div key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
              <h3 className="text-sm font-bold text-slate-900">{t(f.qHi, f.qEn)}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{t(f.aHi, f.aEn)}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function GuidesIndexView() {
  const { t } = useI18n();

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[var(--navy)]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t("होम पर वापस जाएँ", "Back to Home")}</span>
      </Link>

      <header className="rounded-[var(--radius-sheet)] bg-gradient-to-br from-[#074457] via-[#0A5A72] to-[#0B8763] text-white p-6 sm:p-8 space-y-2 shadow-lift">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
          <BookOpen className="w-4 h-4" />
          <span>{t("मेडिकल स्टोर व अस्पताल गाइड", "Pharmacy & Healthcare Owner Guides")}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold">
          {t("मेडिकल व्यवसाय मालिकों के लिए 8 उपयोगी गाइड", "8 Practical Guides for Pharmacy & Clinic Owners")}
        </h1>
        <p className="text-sm text-emerald-50/90 max-w-2xl">
          {t(
            "ड्रग लाइसेंस, फ़ार्मासिस्ट विवरण, साप्ताहिक स्टॉक, Marg CSV इम्पोर्ट, PTR/PTC, काउंटर QR और PvPI सुरक्षा से जुड़ी पूरी जानकारी।",
            "Step-by-step guides on drug licences, pharmacist display, weekly stock, Marg CSV import, PTR/PTC pricing, counter QR, and PvPI reporting."
          )}
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PHARMACY_GUIDES.map((g) => (
          <Link
            key={g.slug}
            href={`/guides/${g.slug}`}
            className="bg-white rounded-2xl border border-[var(--border)] p-5 space-y-2.5 shadow-card hover:shadow-lift transition flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 text-[11px] font-bold">
                  {t(g.badgeHi, g.badgeEn)}
                </span>
                <span className="text-[11px] text-slate-500 font-semibold">
                  {g.readTimeMin} {t("मिनट पढ़ें", "min read")}
                </span>
              </div>
              <h2 className="text-base font-bold text-[var(--navy)]">
                {t(g.titleHi, g.titleEn)}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t(g.summaryHi, g.summaryEn)}
              </p>
            </div>
            <div className="pt-1 text-xs font-bold text-[#0A5A72] inline-flex items-center gap-1">
              <span>{t("पूरी गाइड पढ़ें", "Read full guide")}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function GuideDetailView({ guide }: { guide: PharmacyGuide }) {
  const { t } = useI18n();

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <Link
          href="/guides"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[var(--navy)]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t("सभी गाइड देखें", "All Guides")}</span>
        </Link>
        <Link
          href="/fsda-order"
          className="text-xs font-bold text-[#0A5A72] hover:underline"
        >
          {t("UP FSDA मुख्य गाइड →", "UP FSDA Overview →")}
        </Link>
      </div>

      <article className="bg-white rounded-3xl border border-[var(--border)] p-6 sm:p-8 space-y-6 shadow-card">
        <header className="space-y-2 border-b border-slate-100 pb-4">
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 text-xs font-bold">
            {t(guide.badgeHi, guide.badgeEn)}
          </span>
          <h1 className="text-2xl font-bold text-slate-900">
            {t(guide.titleHi, guide.titleEn)}
          </h1>
          <p className="text-sm text-slate-600">{t(guide.summaryHi, guide.summaryEn)}</p>
        </header>

        <div className="space-y-5">
          {guide.sections.map((sec, idx) => (
            <section key={idx} className="space-y-2">
              <h2 className="text-base font-bold text-[var(--navy)]">
                {t(sec.headingHi, sec.headingEn)}
              </h2>
              <ul className="space-y-2">
                {sec.points.map((pt, pIdx) => (
                  <li key={pIdx} className="flex items-start gap-2 text-sm text-slate-700 leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                    <span>{t(pt.hi, pt.en)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={guide.ctaHref}
            className="min-h-[44px] px-5 rounded-xl bg-[var(--navy)] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <span>{t(guide.ctaLabelHi, guide.ctaLabelEn)}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div className="flex flex-wrap gap-2">
            <a
              href="https://wa.me/917055333390?text=%E0%A4%A8%E0%A4%AE%E0%A4%B8%E0%A5%8D%E0%A4%A4%E0%A5%87%2C%20%E0%A4%AE%E0%A5%81%E0%A4%9D%E0%A5%87%20MediList%20%E0%A4%AA%E0%A4%B0%20%E0%A4%B8%E0%A4%B9%E0%A4%BE%E0%A4%AF%E0%A4%A4%E0%A4%BE%20%E0%A4%9A%E0%A4%BE%E0%A4%B9%E0%A4%BF%E0%A4%8F%E0%A5%A4"
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Phone className="w-4 h-4" />
              <span>{t("WhatsApp मदद: 7055333390", "WhatsApp Help: 7055333390")}</span>
            </a>
            <Link
              href="/support"
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
            >
              <LifeBuoy className="w-4 h-4" />
              <span>{t("मदद चाहिए? सपोर्ट टीम से बात करें", "Need help? Contact Support")}</span>
            </Link>
          </div>
        </div>
      </article>
    </div>
  );
}
