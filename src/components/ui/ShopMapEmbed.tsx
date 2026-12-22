"use client";

import { useState } from "react";
import { MapPin, Navigation } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export interface MapShopItem {
  id: string;
  name: string;
  address?: string;
  area?: string;
  location?: { lat: number; lng: number } | null;
}

function buildOsmEmbedUrl(lat: number, lng: number): string {
  const delta = 0.012;
  const minLng = (lng - delta).toFixed(5);
  const minLat = (lat - delta).toFixed(5);
  const maxLng = (lng + delta).toFixed(5);
  const maxLat = (lat + delta).toFixed(5);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${minLng},${minLat},${maxLng},${maxLat}&layer=mapnik&marker=${lat.toFixed(5)},${lng.toFixed(5)}`;
}

export function ShopMapEmbed({
  shops,
  areaLabel,
}: {
  shops: MapShopItem[];
  areaLabel?: string | null;
}) {
  const { t } = useI18n();
  const mappable = shops.filter(
    (s) =>
      s.location &&
      typeof s.location.lat === "number" &&
      typeof s.location.lng === "number" &&
      (s.location.lat !== 0 || s.location.lng !== 0)
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const active = mappable.find((s) => s.id === selectedId) || mappable[0] || null;

  return (
    <div className="bg-[var(--surface)] rounded-[var(--radius-card)] border border-[var(--border)] shadow-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[var(--navy)] flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-[var(--emerald-dark)]" />
          <span>{t(`${shops.length} दुकानों का मैप दृश्य`, `Map view for ${shops.length} shops`)}</span>
        </h2>
        <span className="text-[13px] text-[var(--muted)]">
          {areaLabel || t("आपका इलाका", "Your area")}
        </span>
      </div>

      {active && active.location ? (
        <div className="space-y-2">
          <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-slate-100">
            <iframe
              key={`${active.id}-${active.location.lat}-${active.location.lng}`}
              title={active.name}
              src={buildOsmEmbedUrl(active.location.lat, active.location.lng)}
              className="w-full h-[300px] sm:h-[360px] border-0"
              loading="lazy"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <div className="font-bold text-[var(--navy)]" translate="no">
              📍 {active.name}
              {active.address ? ` — ${active.address}` : ""}
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`https://www.openstreetmap.org/?mlat=${active.location.lat}&mlon=${active.location.lng}#map=16/${active.location.lat}/${active.location.lng}`}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] inline-flex items-center px-3 py-2 rounded-xl border border-[var(--border)] bg-white text-[var(--navy)] font-bold transition"
              >
                {t("बड़ा मैप", "Full Map")}
              </a>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${active.location.lat},${active.location.lng}`}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--emerald)] hover:bg-[var(--emerald-dark)] text-white font-bold transition"
              >
                <Navigation className="w-4 h-4" />
                <span>{t("रास्ता देखें", "Directions")}</span>
              </a>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-[var(--background)] border border-[var(--border)] p-4 text-[13px] text-[var(--muted)]">
          {t(
            "इन दुकानों के सटीक GPS पिन अभी सेट नहीं हैं — नीचे किसी भी दुकान के 'मैप →' बटन से पता खोलें।",
            "Exact GPS pins are not set for these shops yet — tap 'Map →' on any card below."
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {shops.map((s) => {
          const hasCoords = Boolean(
            s.location && (s.location.lat !== 0 || s.location.lng !== 0)
          );
          const isSelected = active?.id === s.id;
          return (
            <div
              key={s.id}
              className={`min-h-[48px] p-3 rounded-xl border flex items-center justify-between gap-2 transition ${
                isSelected
                  ? "border-[var(--navy)] bg-[var(--navy-soft)]"
                  : "border-[var(--border)] bg-white"
              }`}
            >
              <div className="min-w-0">
                <div className="font-bold text-[14px] text-[var(--navy)] truncate" translate="no">
                  {s.name}
                </div>
                <div className="text-[13px] text-[var(--muted)] truncate">
                  {s.address || s.area}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {hasCoords && (
                  <button
                    type="button"
                    onClick={() => setSelectedId(s.id)}
                    className="min-h-[40px] px-2.5 rounded-lg bg-[var(--navy)] text-white text-[12px] font-bold cursor-pointer"
                  >
                    {t("पिन देखें", "Pin")}
                  </button>
                )}
                <a
                  href={
                    hasCoords && s.location
                      ? `https://www.google.com/maps/search/?api=1&query=${s.location.lat},${s.location.lng}`
                      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.name} ${s.address || s.area || ""}`)}`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[40px] inline-flex items-center px-2.5 rounded-lg border border-[var(--border)] text-[12px] font-bold text-[var(--emerald-dark)]"
                >
                  {t("मैप", "Map")} →
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
