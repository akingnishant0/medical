"use client";

import { useState } from "react";
import { LocateFixed, MapPin, Save } from "lucide-react";
import { UP_DISTRICTS } from "@/data/up-districts";
import { resolveNearestAreaFromCoords, reverseGeocodeIndianCoords } from "@/lib/location";
import { ShopMapEmbed } from "@/components/ui/ShopMapEmbed";
import type { ModulePanelProps } from "../types";

export function TimingsPanel({ shop, onUpdateProfile, saving }: ModulePanelProps) {
  const [hours, setHours] = useState(shop.openingHours || "09:00-21:00");
  return (
    <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4">
      <h2 className="text-lg font-bold text-stone-900">खुलने व बंद होने का समय</h2>
      <div className="space-y-2">
        <label className="block text-sm font-medium text-stone-700">समय (उदा. 09:00-21:00 या 00:00-23:59)</label>
        <input
          value={hours}
          onChange={(e) => setHours(e.target.value)}
          className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 text-base"
        />
        <div className="flex flex-wrap gap-2">
          {["08:00-22:00", "09:00-21:00", "00:00-23:59"].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setHours(preset)}
              className="min-h-[40px] px-3 rounded-xl bg-stone-100 text-sm text-stone-800 font-medium"
            >
              {preset === "00:00-23:59" ? "24×7 खुला" : preset}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        disabled={saving}
        onClick={() => onUpdateProfile({}, { openingHours: hours })}
        className="w-full min-h-[48px] rounded-xl bg-stone-900 text-white font-semibold text-base"
      >
        समय सेव करें
      </button>
    </div>
  );
}

export function NoticesPanel({ shop, onUpdateLiveStatus, saving }: ModulePanelProps) {
  const [notice, setNotice] = useState(String(shop.liveStatus?.notice || ""));
  return (
    <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4">
      <h2 className="text-lg font-bold text-stone-900">ताज़ा नोटिस / सूचना</h2>
      <textarea
        rows={3}
        value={notice}
        onChange={(e) => setNotice(e.target.value)}
        placeholder="ग्राहकों के लिए कोई ज़रूरी सूचना लिखें..."
        className="w-full p-3.5 rounded-xl border border-stone-300 text-base"
      />
      <button
        type="button"
        disabled={saving}
        onClick={() => onUpdateLiveStatus({ notice })}
        className="w-full min-h-[48px] rounded-xl bg-stone-900 text-white font-semibold text-base"
      >
        नोटिस प्रकाशित करें
      </button>
    </div>
  );
}

export function GalleryPanel({ shop, onUpdateProfile, saving }: ModulePanelProps) {
  const initial = (shop.profile?.gallery as Array<{ url: string; caption?: string; approved?: boolean }> | undefined) || [];
  const [items, setItems] = useState(initial);
  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");

  const addPhoto = () => {
    if (!url.trim()) return;
    setItems((prev) => [...prev, { url: url.trim(), caption: caption.trim(), approved: true }]);
    setUrl("");
    setCaption("");
  };

  return (
    <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4">
      <h2 className="text-lg font-bold text-stone-900">फ़ोटो गैलरी</h2>
      <div className="space-y-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="फ़ोटो लिंक (https://...)"
          className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 text-base"
        />
        <input
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="कैप्शन (वैकल्पिक)"
          className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 text-base"
        />
        <button
          type="button"
          onClick={addPhoto}
          className="min-h-[48px] px-4 rounded-xl bg-stone-100 text-stone-900 font-semibold text-base"
        >
          + फ़ोटो जोड़ें
        </button>
      </div>
      {items.length > 0 && (
        <div className="space-y-2">
          {items.map((item, idx) => (
            <div key={idx} className="flex items-center justify-between p-2.5 rounded-xl border border-stone-200 text-sm">
              <div className="min-w-0">
                <p className="font-medium truncate">{item.caption || item.url}</p>
                <p className="text-xs text-stone-500">
                  {item.approved ? "✓ स्वीकृत" : "एडमिन अप्रूवल बाकी"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                className="text-red-600 font-medium px-2 py-1"
              >
                हटाएँ
              </button>
            </div>
          ))}
        </div>
      )}
      <button
        type="button"
        disabled={saving}
        onClick={() => onUpdateProfile({ gallery: items })}
        className="w-full min-h-[48px] rounded-xl bg-stone-900 text-white font-semibold text-base"
      >
        गैलरी सेव करें
      </button>
    </div>
  );
}

export function ProfileSummaryPanel({ shop, categoryConfig, onToast }: ModulePanelProps) {
  const [address, setAddress] = useState(shop.address || "");
  const [area, setArea] = useState(shop.area || "");
  const [pincode, setPincode] = useState(shop.pincode || "");
  const [lat, setLat] = useState<number>(shop.location?.lat ?? 0);
  const [lng, setLng] = useState<number>(shop.location?.lng ?? 0);
  const [locBusy, setLocBusy] = useState(false);
  const [savingLoc, setSavingLoc] = useState(false);

  const captureGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      onToast("इस ब्राउज़र में GPS लोकेशन उपलब्ध नहीं है।", "error");
      return;
    }
    setLocBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(5));
        const nextLng = Number(pos.coords.longitude.toFixed(5));
        const nearest =
          (await reverseGeocodeIndianCoords(nextLat, nextLng)) ||
          resolveNearestAreaFromCoords(nextLat, nextLng);
        if (!nearest) {
          setLocBusy(false);
          onToast("सही GPS लोकेशन नहीं मिली — कृपया शहर/पिनकोड चुनें।", "error");
          return;
        }
        setLat(nextLat);
        setLng(nextLng);
        if (nearest.district || nearest.label) setArea(nearest.district || nearest.label);
        if (nearest.pincode) setPincode(nearest.pincode);
        setLocBusy(false);
        onToast("GPS लोकेशन और पिनकोड मिल गया — अब सेव करें।", "success");
      },
      () => {
        setLocBusy(false);
        onToast("GPS अनुमति नहीं मिली — कृपया ज़िला/पिनकोड चुनें।", "error");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const saveLocation = async () => {
    if (address.trim().length < 3) {
      onToast("कृपया कम से कम 3 अक्षर का पूरा पता लिखें।", "error");
      return;
    }
    setSavingLoc(true);
    try {
      const res = await fetch("/api/shop/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_location",
          address: address.trim(),
          area: area.trim() || "Lucknow",
          pincode: pincode.trim() || null,
          lat,
          lng,
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        onToast(d.error || "लोकेशन सेव नहीं हो सकी।", "error");
        return;
      }
      onToast("दुकान की लोकेशन व मैप पिन सेव हो गई!", "success");
    } finally {
      setSavingLoc(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2">
        <h2 className="text-lg font-bold text-stone-900">
          {categoryConfig.emoji} {categoryConfig.labelHi} — प्रोफ़ाइल सारांश
        </h2>
        <p className="text-base text-stone-700">
          दुकान / संस्थान का नाम: <strong>{shop.name}</strong>
        </p>
        <p className="text-sm text-stone-500">श्रेणी ID: {categoryConfig.id}</p>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-stone-900 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-emerald-700" />
            <span>दुकान / पंप की लोकेशन व मैप पिन</span>
          </h3>
          <button
            type="button"
            disabled={locBusy}
            onClick={captureGps}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#0B2454] hover:bg-[#071838] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LocateFixed className="w-4 h-4 text-[#16B83A]" />
            <span>{locBusy ? "GPS ले रहे हैं..." : "मेरी अभी की लोकेशन लें (GPS)"}</span>
          </button>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-stone-700">पूरा पता</label>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="जैसे: मेन हाईवे रोड, पेट्रोल पंप के पास"
            className="w-full min-h-[44px] rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">ज़िला / क्षेत्र</label>
            <select
              value={UP_DISTRICTS.find((d) => d.nameEn === area)?.slug || ""}
              onChange={(e) => {
                const dist = UP_DISTRICTS.find((d) => d.slug === e.target.value);
                if (dist) {
                  setArea(dist.nameEn);
                  setPincode(dist.pincode);
                  setLat(dist.lat);
                  setLng(dist.lng);
                }
              }}
              className="w-full min-h-[44px] rounded-xl border border-stone-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">ज़िला चुनें ({area || "—"})</option>
              {UP_DISTRICTS.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.nameHi} ({d.nameEn}) — {d.pincode}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">पिनकोड (6 अंक)</label>
            <input
              value={pincode}
              maxLength={6}
              inputMode="numeric"
              onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
              placeholder="पिनकोड"
              className="w-full min-h-[44px] rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Latitude</label>
            <input
              type="number"
              step="0.00001"
              value={lat}
              onChange={(e) => setLat(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Longitude</label>
            <input
              type="number"
              step="0.00001"
              value={lng}
              onChange={(e) => setLng(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {(lat !== 0 || lng !== 0) && (
          <ShopMapEmbed
            shops={[
              {
                id: shop.id,
                name: shop.name,
                address,
                area,
                location: { lat, lng },
              },
            ]}
            areaLabel={area}
          />
        )}

        <button
          type="button"
          disabled={savingLoc}
          onClick={() => void saveLocation()}
          className="min-h-[48px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{savingLoc ? "सेव हो रहा है..." : "लोकेशन सेव करें"}</span>
        </button>
      </div>
    </div>
  );
}

export function makeLegacyModulePanel(legacyTab: string) {
  return function LegacyModulePanel({ renderLegacyTab }: ModulePanelProps) {
    if (!renderLegacyTab) return null;
    return <>{renderLegacyTab(legacyTab)}</>;
  };
}
