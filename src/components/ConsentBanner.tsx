"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Shield } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export function ConsentBanner() {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      try {
        const accepted = window.localStorage.getItem("medical_app_consent_at");
        if (!accepted) setVisible(true);
      } catch {
        // ignore
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const accept = async () => {
    const now = new Date().toISOString();
    try {
      window.localStorage.setItem("medical_app_consent_at", now);
      window.dispatchEvent(new Event("dy-consent-granted"));
      const res = await fetch("/api/privacy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "consent", userType: "buyer" }),
      });
      if (res.ok) {
        const data = (await res.json()) as { buyerId?: string };
        if (data.buyerId) window.localStorage.setItem("medical_app_buyer_id", data.buyerId);
      }
    } catch {
      // still dismiss locally
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <>
      {/* Mobile: compact 1-line bar above bottom nav */}
      <div
        role="dialog"
        aria-label={t("DPDP गोपनीयता सहमति", "DPDP Privacy Consent")}
        className="md:hidden fixed bottom-[70px] left-2 right-2 z-40 bg-slate-900/95 backdrop-blur text-white rounded-2xl px-3 py-1.5 shadow-lift border border-slate-700 flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Shield className="w-4 h-4 text-[var(--emerald)] shrink-0" />
          <span className="text-[13px] text-slate-100 truncate">
            {t("सटीक लोकेशन सेव नहीं होती", "Precise location not stored")}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href="/privacy"
            className="min-h-[48px] inline-flex items-center px-2 text-[13px] text-slate-200 underline"
          >
            {t("विस्तार", "Details")}
          </Link>
          <button
            type="button"
            onClick={accept}
            className="min-h-[48px] px-3.5 rounded-xl bg-[var(--emerald)] hover:bg-[var(--emerald-dark)] text-white text-[13px] font-bold cursor-pointer"
          >
            {t("ठीक है", "OK")}
          </button>
        </div>
      </div>

      {/* Desktop: 360px card at bottom-left */}
      <div
        role="dialog"
        aria-label={t("DPDP गोपनीयता सहमति", "DPDP Privacy Consent")}
        className="hidden md:block fixed bottom-4 left-4 w-[360px] z-40 bg-slate-900/95 backdrop-blur text-white rounded-[var(--radius-card)] p-3.5 shadow-lift border border-slate-700"
      >
        <div className="flex items-start gap-2.5">
          <Shield className="w-5 h-5 text-[var(--emerald)] shrink-0 mt-0.5" />
          <div className="text-[13px] leading-relaxed flex-1">
            <p className="font-semibold mb-0.5 text-white">
              {t("DPDP गोपनीयता सहमति", "DPDP Privacy Consent")}
            </p>
            <p className="text-slate-200 text-[13px]">
              {t(
                "हम आपकी सटीक लोकेशन केवल लाइव खोज के लिए उपयोग करते हैं और कभी सेव नहीं करते। केवल इलाका (Area) लॉग होता है।",
                "We use your precise location only for live search and never store it. Only coarse area is logged."
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2.5">
              <button
                type="button"
                onClick={accept}
                className="min-h-[48px] px-4 py-2 rounded-xl bg-[var(--emerald)] hover:bg-[var(--emerald-dark)] text-white font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {t("मैं सहमत हूँ", "I Agree")}
              </button>
              <Link
                href="/privacy"
                className="min-h-[48px] inline-flex items-center px-2.5 py-2 rounded-lg text-[13px] text-slate-200 hover:text-white underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {t("विस्तार / डेटा हटाएँ", "Details / Delete Data")}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
