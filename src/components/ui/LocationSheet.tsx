"use client";

import { useState } from "react";
import { MapPin, Navigation, Trash2, X } from "lucide-react";
import {
  resolveIndianQueryRemote,
  reverseGeocodeIndianCoords,
  saveUserLocation,
  useUserLocation,
} from "@/lib/location";
import { INDIA_MAJOR_CITIES } from "@/data/india-cities";
import { UP_DISTRICTS } from "@/data/up-districts";

export function LocationSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { location, setFromQuery, forget } = useUserLocation();
  const [query, setQuery] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const askGeo = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatusMsg("आपके ब्राउज़र में लोकेशन उपलब्ध नहीं है — कृपया पिनकोड या शहर लिखें।");
      return;
    }
    setBusy(true);
    setStatusMsg("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const res = await reverseGeocodeIndianCoords(pos.coords.latitude, pos.coords.longitude);
        setBusy(false);
        if (!res) {
          setStatusMsg("सही GPS लोकेशन नहीं मिली — कृपया नीचे पिनकोड या इलाका लिखें।");
          return;
        }
        saveUserLocation(res);
        setStatusMsg(`चुना गया: ${res.label}${res.pincode ? ` (${res.pincode})` : ""}`);
        onClose();
      },
      () => {
        setBusy(false);
        setStatusMsg("लोकेशन अनुमति नहीं मिली — नीचे पिनकोड या शहर लिखें।");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="लोकेशन चुनें"
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-[24px] sm:rounded-[24px] p-5 space-y-4 shadow-lift"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--navy)] flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[var(--emerald)]" />
            अपना इलाका चुनें
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="बंद करें"
            className="min-h-[48px] min-w-[48px] rounded-xl bg-[var(--navy-soft)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5 text-[var(--navy)]" />
          </button>
        </div>

        <p className="text-sm text-[var(--muted)] leading-relaxed">
          आपके पास की दुकानें दिखाने के लिए लोकेशन दें। सटीक लोकेशन कभी सर्वर पर सेव नहीं होती।
        </p>

        <button
          type="button"
          disabled={busy}
          onClick={askGeo}
          className="w-full min-h-[48px] rounded-2xl bg-[var(--navy)] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer tap-scale"
        >
          <Navigation className="w-4 h-4 text-[var(--emerald)]" />
          {busy ? "लोकेशन देख रहे हैं…" : "मेरी लोकेशन इस्तेमाल करें"}
        </button>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!query.trim()) return;
            setBusy(true);
            const resolved = await resolveIndianQueryRemote(query);
            setBusy(false);
            if (resolved) {
              saveUserLocation(resolved);
            } else {
              setFromQuery(query);
            }
            setQuery("");
            onClose();
          }}
          className="space-y-2"
        >
          <label htmlFor="dy-loc-input" className="block text-xs font-semibold text-[var(--foreground)]">
            या भारत का कोई भी पिनकोड / शहर लिखें
          </label>
          <div className="flex gap-2">
            <input
              id="dy-loc-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="6 अंकों का पिनकोड या शहर"
              className="flex-1 min-h-[48px] rounded-xl border border-[var(--border)] px-3 text-base bg-white"
            />
            <button
              type="submit"
              className="min-h-[48px] px-4 rounded-xl bg-[var(--emerald)] text-white text-sm font-bold cursor-pointer tap-scale"
            >
              चुनें
            </button>
          </div>
        </form>

        <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5 pt-1">
          {[...INDIA_MAJOR_CITIES.slice(0, 6), ...UP_DISTRICTS.slice(0, 6)].map((d) => (
            <button
              key={d.slug}
              type="button"
              onClick={() => {
                setFromQuery(d.nameEn);
                onClose();
              }}
              className="min-h-[36px] px-3 rounded-full border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--navy-soft)] cursor-pointer"
            >
              {d.nameHi}
            </button>
          ))}
        </div>

        {statusMsg && (
          <p className="text-xs font-semibold text-[var(--navy)] bg-[var(--navy-soft)] px-3 py-2 rounded-xl">
            {statusMsg}
          </p>
        )}

        {location && (
          <div className="flex items-center justify-between pt-2 border-t border-[var(--border)] text-xs">
            <span className="font-semibold text-[var(--foreground)]">
              वर्तमान: {location.label} {location.pincode ? `(${location.pincode})` : ""}
            </span>
            <button
              type="button"
              onClick={() => {
                forget();
                setStatusMsg("लोकेशन हटा दी गई।");
              }}
              className="min-h-[40px] px-3 rounded-xl text-rose-700 font-bold inline-flex items-center gap-1 hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> भूल जाएँ
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
