"use client";

import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { UP_DISTRICTS, UP_DIVISIONS } from "@/data/up-districts";
import { useI18n } from "@/lib/i18n";

const STORAGE_KEY = "medical_app_up_district";

/**
 * Hierarchical Uttar Pradesh Location Picker:
 * State (UP) -> Division (18) -> District (75) -> PIN Code.
 * Uses native lightweight selects for instant loading on cheap Android phones.
 */
export function UpDistrictPicker() {
  const { lang } = useI18n();
  const [slug, setSlug] = useState("");
  const [open, setOpen] = useState(false);
  const [division, setDivision] = useState("all");
  const [pinInput, setPinInput] = useState("");

  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved && UP_DISTRICTS.some((d) => d.slug === saved)) {
          setSlug(saved);
        }
      } catch {
        // ignore storage restrictions
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const current = slug ? UP_DISTRICTS.find((d) => d.slug === slug) || null : null;

  const selectDistrict = (nextSlug: string) => {
    setSlug(nextSlug);
    setOpen(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextSlug);
      window.dispatchEvent(new CustomEvent("dy-district-change", { detail: nextSlug }));
    } catch {
      // ignore
    }
  };

  const filtered = UP_DISTRICTS.filter((d) =>
    division === "all" ? true : d.divisionEn === division
  );

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={lang === "hi" ? "लोकेशन चुनें" : "Choose location"}
        className="text-[11px] text-slate-600 font-semibold flex items-center gap-0.5 hover:text-[#0A5A72] cursor-pointer"
      >
        <MapPin className="w-3 h-3 text-[#0FA67A] shrink-0" />
        <span className="max-w-[130px] truncate">
          {current
            ? lang === "hi"
              ? current.nameHi
              : current.nameEn
            : lang === "hi"
              ? "लोकेशन चुनें"
              : "Choose area"}
        </span>
      </button>

      {open && (
        <div className="absolute left-0 top-7 z-50 w-72 bg-white rounded-2xl border border-[#DDEAEF] shadow-lift p-3.5 space-y-2.5 text-xs">
          <div className="font-bold text-[#0A5A72] flex justify-between items-center">
            <span>{lang === "hi" ? "अपना क्षेत्र चुनें" : "Choose your area"}</span>
            <button type="button" onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">✕</button>
          </div>
          <select
            value={division}
            onChange={(e) => setDivision(e.target.value)}
            className="w-full rounded-xl border border-[#DDEAEF] px-2.5 py-2 bg-[#F3F8F9]"
          >
            <option value="all">{lang === "hi" ? "सभी क्षेत्र" : "All regions"}</option>
            {UP_DIVISIONS.map((div) => (
              <option key={div.divisionEn} value={div.divisionEn}>
                {lang === "hi" ? `${div.divisionHi} मंडल` : `${div.divisionEn} Division`}
              </option>
            ))}
          </select>
          <select
            value={slug}
            onChange={(e) => selectDistrict(e.target.value)}
            className="w-full rounded-xl border border-[#DDEAEF] px-2.5 py-2 bg-white font-semibold"
          >
            {filtered.map((d) => (
              <option key={d.slug} value={d.slug}>
                {lang === "hi" ? `${d.nameHi} (${d.pincode})` : `${d.nameEn} (${d.pincode})`}
              </option>
            ))}
          </select>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const pin = pinInput.trim();
              const match =
                UP_DISTRICTS.find((d) => d.pincode === pin) ||
                UP_DISTRICTS.find((d) => pin.length >= 3 && d.pincode.startsWith(pin.slice(0, 3)));
              if (match) {
                selectDistrict(match.slug);
                setPinInput("");
              }
            }}
            className="flex gap-1.5"
          >
            <input
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder={lang === "hi" ? "पिनकोड दर्ज करें (6 अंक)" : "Enter 6-digit PIN"}
              className="flex-1 rounded-xl border border-[#DDEAEF] px-2.5 py-1.5 font-mono"
            />
            <button type="submit" className="px-3 py-1.5 rounded-xl bg-[#0A5A72] text-white font-bold cursor-pointer">
              {lang === "hi" ? "खोजें" : "Go"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
