"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileCheck2,
  Globe,
  MessageCircle,
  QrCode,
  ReceiptIndianRupee,
  Search,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { ONBOARDING_STEPS, PLATFORM_FEATURES } from "@/data/platform-features";

const FEATURE_ICONS = {
  "website-domain": Globe,
  "fsda-qr": QrCode,
  "marg-csv": UploadCloud,
  "search-opd": Search,
  "billing-h1": ReceiptIndianRupee,
  "zero-commission": ShieldCheck,
} as const;

export function PlatformFeaturesShowcase({
  headingHi = "MediList पर आपका मेडिकल स्टोर और क्लिनिक क्या-क्या कर सकता है",
  headingEn = "Everything Your Pharmacy, Clinic or Hospital Can Do on MediList",
  showSteps = true,
  isFullPage = false,
}: {
  headingHi?: string;
  headingEn?: string;
  showSteps?: boolean;
  isFullPage?: boolean;
}) {
  const { t } = useI18n();

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-900 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t("प्लेटफ़ॉर्म फीचर्स और क्षमताएँ", "Platform Features & Capabilities")}</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            {t(headingHi, headingEn)}
          </h2>
        </div>
        {!isFullPage && (
          <Link
            href="/features"
            className="text-xs sm:text-sm font-bold text-[#0A5A72] hover:underline inline-flex items-center gap-1"
          >
            <span>{t("सभी फीचर्स देखें", "View all features")}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {PLATFORM_FEATURES.map((f) => {
          const Icon = FEATURE_ICONS[f.id as keyof typeof FEATURE_ICONS] || CheckCircle2;
          return (
            <Link
              key={f.id}
              href={f.href}
              className="bg-white rounded-2xl border border-[var(--border)] p-5 space-y-2.5 shadow-card hover:shadow-lift transition flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="w-9 h-9 rounded-xl bg-teal-50 text-[#0A5A72] inline-flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold">
                    {t(f.badgeHi, f.badgeEn)}
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-[var(--navy)]">
                  {t(f.titleHi, f.titleEn)}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t(f.descHi, f.descEn)}
                </p>
              </div>
              <div className="pt-1 text-xs font-bold text-[#0A5A72] inline-flex items-center gap-1">
                <span>{t("विस्तार से देखें", "Explore")}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </Link>
          );
        })}
      </div>

      {showSteps && (
        <div className="bg-white rounded-3xl border border-[var(--border)] p-5 sm:p-6 space-y-4 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900">
              {t("कैसे शुरू करें — 6 आसान स्टेप्स", "How It Works — 6 Simple Steps")}
            </h3>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/fsda-order"
                className="text-xs font-bold text-[#0A5A72] hover:underline inline-flex items-center gap-1"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>{t("UP FSDA नियम", "UP FSDA Guide")}</span>
              </Link>
              <span className="text-slate-300">•</span>
              <Link
                href="/guides"
                className="text-xs font-bold text-[#0A5A72] hover:underline inline-flex items-center gap-1"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{t("8 मालिक गाइड", "8 Owner Guides")}</span>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {ONBOARDING_STEPS.map((s) => (
              <div
                key={s.step}
                className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-1.5"
              >
                <span className="w-6 h-6 rounded-full bg-[#0A5A72] text-white text-xs font-extrabold inline-flex items-center justify-center">
                  {s.step}
                </span>
                <p className="text-xs font-semibold text-slate-800 leading-snug">
                  {t(s.titleHi, s.titleEn)}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <p className="text-xs text-slate-600">
              {t(
                "1-महीने का मुफ्त ट्रायल • कोई कमीशन नहीं • कस्टम डोमेन और ₹99/माह प्लान उपलब्ध",
                "1-month free trial • Zero commission • Custom domain & ₹99/month plans available"
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href="https://wa.me/917055333390?text=%E0%A4%A8%E0%A4%AE%E0%A4%B8%E0%A5%8D%E0%A4%A4%E0%A5%87%2C%20%E0%A4%AE%E0%A5%81%E0%A4%9D%E0%A5%87%20MediList%20%E0%A4%AA%E0%A4%B0%20%E0%A4%85%E0%A4%AA%E0%A4%A8%E0%A4%BE%20%E0%A4%B8%E0%A5%8D%E0%A4%9F%E0%A5%8B%E0%A4%B0%20%E0%A4%B2%E0%A4%BF%E0%A4%B8%E0%A5%8D%E0%A4%9F%20%E0%A4%95%E0%A4%B0%E0%A4%A8%E0%A4%BE%20%E0%A4%B9%E0%A5%88%E0%A5%A4"
                target="_blank"
                rel="noreferrer"
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{t("WhatsApp: +91 70553 33390", "WhatsApp: +91 70553 33390")}</span>
              </a>
              <Link
                href="/vendor"
                className="min-h-[40px] px-4 rounded-xl bg-[#0A5A72] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>{t("अभी लिस्ट जोड़ें", "Add Listing Now")}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
