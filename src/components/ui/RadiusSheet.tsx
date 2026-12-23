"use client";

import { useEffect, useState } from "react";
import { Ruler, X } from "lucide-react";
import { shopsQuery, useSearchRadius, useUserLocation } from "@/lib/location";
import { formatRadiusHi, parseRadiusKm, QUICK_RADIUS_KM } from "@/lib/search-radius";

interface RadiusSummary {
  km: number | null;
  applied: boolean;
  total: number;
  outside: number;
  byCategory: Array<{ label: string; count: number }>;
}

/** Sheet to choose how many km around the buyer's location to search (1 km and up, no top limit). */
export function RadiusSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { location } = useUserLocation();
  const { radiusKm, setRadiusKm } = useSearchRadius();
  const [draft, setDraft] = useState<number | null>(radiusKm);
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<RadiusSummary | null>(null);
  const [loading, setLoading] = useState(false);

  // Live count of shops inside the distance being chosen.
  useEffect(() => {
    if (!open) return;
    let active = true;
    const id = window.setTimeout(() => {
      setLoading(true);
      fetch(`/api/shops?${shopsQuery(location, draft, { category: "all" })}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { radius?: RadiusSummary } | null) => {
          if (active) setSummary(d?.radius || null);
        })
        .catch(() => active && setSummary(null))
        .finally(() => active && setLoading(false));
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(id);
    };
  }, [open, draft, location]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const applyCustom = () => {
    const n = Number(custom.trim());
    if (!custom.trim() || !Number.isFinite(n) || n < 1) {
      setError("कम से कम 1 किलोमीटर लिखें।");
      return;
    }
    setError("");
    setDraft(parseRadiusKm(n));
  };

  const pill = (km: number | null, label: string) => {
    const selected = draft === km;
    return (
      <button
        key={label}
        type="button"
        onClick={() => {
          setError("");
          setCustom("");
          setDraft(km);
        }}
        aria-pressed={selected}
        className={`min-h-[40px] px-3.5 rounded-full border text-sm font-bold cursor-pointer transition ${
          selected
            ? "bg-[var(--navy)] text-white border-[var(--navy)]"
            : "bg-white text-[var(--navy)] border-[var(--border)] hover:bg-slate-50"
        }`}
      >
        {label}
      </button>
    );
  };

  const noPlace = !location;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="कितने किलोमीटर में खोजें"
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-[24px] sm:rounded-[24px] p-5 space-y-4 shadow-lift"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--navy)] flex items-center gap-2">
            <Ruler className="w-5 h-5 text-[var(--emerald)]" />
            कितने किलोमीटर में खोजें?
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="बंद करें"
            className="w-10 h-10 rounded-full hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-600">
          {location ? `${location.label} से` : "अपनी लोकेशन से"} जितनी दूरी तक की दुकानें देखनी हैं, चुनें या ख़ुद लिखें।
        </p>

        <div className="flex flex-wrap gap-2">
          {QUICK_RADIUS_KM.map((km) => pill(km, `${km} km`))}
          {pill(null, "सभी दूरी")}
        </div>

        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            applyCustom();
          }}
        >
          <label htmlFor="radius-custom" className="sr-only">
            अपना किलोमीटर लिखें
          </label>
          <input
            id="radius-custom"
            type="number"
            inputMode="decimal"
            min={1}
            step="any"
            value={custom}
            placeholder="जैसे 300"
            onChange={(e) => setCustom(e.target.value)}
            className="flex-1 min-h-[44px] px-3 rounded-xl border border-[var(--border)] text-sm"
          />
          <span className="text-sm font-semibold text-slate-600">km</span>
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-[var(--navy-soft)] text-[var(--navy)] text-sm font-bold border border-[var(--border)] cursor-pointer"
          >
            लिखा हुआ लें
          </button>
        </form>
        {error && <p className="text-xs text-red-700">{error}</p>}

        <div className="rounded-2xl bg-[var(--navy-soft)] border border-[var(--border)] p-3 text-sm space-y-1.5" aria-live="polite">
          {noPlace ? (
            <p className="text-slate-700">दूरी तभी लागू होगी जब आप ऊपर लोकेशन चुनेंगे।</p>
          ) : loading && !summary ? (
            <p className="text-slate-500">गिनती हो रही है...</p>
          ) : summary ? (
            <>
              <p className="font-bold text-[var(--navy)]">
                {formatRadiusHi(draft)} में {summary.total} दुकानें मिलीं
                {summary.applied && summary.outside > 0 ? ` (${summary.outside} इससे दूर हैं)` : ""}
              </p>
              {summary.byCategory.length > 0 && (
                <p className="text-xs text-slate-700">
                  {summary.byCategory.map((c) => `${c.label} ${c.count}`).join(" • ")}
                </p>
              )}
            </>
          ) : (
            <p className="text-slate-500">गिनती अभी नहीं हो पाई।</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setRadiusKm(draft);
            onClose();
          }}
          className="w-full min-h-[48px] rounded-xl bg-[var(--emerald)] text-white text-sm font-bold cursor-pointer"
        >
          {formatRadiusHi(draft)} में दिखाएँ
        </button>
      </div>
    </div>
  );
}
