"use client";

import { useState } from "react";
import { DownloadCloud, Upload } from "lucide-react";
import { UP_DISTRICTS } from "@/data/up-districts";

export function DirectoryImportPanel({
  onImported,
  t,
}: {
  onImported: () => Promise<void>;
  t: (hi: string, en: string) => string;
}) {
  const [districtSlug, setDistrictSlug] = useState(UP_DISTRICTS[0]?.slug || "lucknow");
  const [preset, setPreset] = useState<"janaushadhi" | "davaindia" | "medkart" | "hospital" | "medical">("janaushadhi");
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] = useState<{
    headers: string[];
    mapping: Record<string, string>;
    sampleRows: Array<Record<string, string>>;
    totalRows: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");

  const handleOsmFetch = async () => {
    const d = UP_DISTRICTS.find((x) => x.slug === districtSlug);
    if (!d) return;
    setBusy(true);
    setStatus("");
    setErr("");
    try {
      const res = await fetch("/api/admin/directory-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fetch_osm",
          district: d.nameEn,
          lat: d.lat,
          lng: d.lng,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        fetched?: number;
        inserted?: number;
        skipped?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErr(data.error || "OSM fetch failed");
        return;
      }
      setStatus(
        `${d.nameEn}: ${data.fetched ?? 0} मिले • ${data.inserted ?? 0} नए Unclaimed जोड़े गए • ${data.skipped ?? 0} पहले से मौजूद।`
      );
      await onImported();
    } finally {
      setBusy(false);
    }
  };

  const handleCsvPreview = async (rawText: string) => {
    setCsvText(rawText);
    setPreview(null);
    if (!rawText.trim()) return;
    const res = await fetch("/api/admin/directory-import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "preview_csv", csvText: rawText }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        headers: string[];
        mapping: Record<string, string>;
        sampleRows: Array<Record<string, string>>;
        totalRows: number;
      };
      if (data.ok) setPreview(data);
    }
  };

  const handleCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvText.trim()) return;
    setBusy(true);
    setStatus("");
    setErr("");
    try {
      const res = await fetch("/api/admin/directory-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import_csv",
          preset,
          csvText,
          mapping: preview?.mapping,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        total?: number;
        inserted?: number;
        skipped?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErr(data.error || "CSV import failed");
        return;
      }
      setStatus(
        `CSV इम्पोर्ट पूरा: ${data.total ?? 0} पंक्तियाँ • ${data.inserted ?? 0} नए Unclaimed जोड़े गए • ${data.skipped ?? 0} स्किप।`
      );
      setCsvText("");
      setPreview(null);
      await onImported();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-sm text-slate-900">
            {t("बल्क डायरेक्टरी और क्लेम लिस्ट इम्पोर्ट (Unclaimed)", "Bulk Directory & Claimable Listings Import")}
          </h3>
          <p className="text-xs text-slate-500">
            {t(
              "Jan Aushadhi, DavaIndia, Hospital CSV अपलोड करें या ज़िले के हिसाब से OpenStreetMap से लाइव डेटा खींचें।",
              "Upload Jan Aushadhi, DavaIndia, or Hospital CSVs, or pull live pharmacies & hospitals from OpenStreetMap by district."
            )}
          </p>
        </div>
      </div>

      {status && <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">{status}</div>}
      {err && <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">{err}</div>}

      {/* 1. Live OpenStreetMap District Pull */}
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-bold text-slate-700">{t("ज़िला चुनें (OSM लाइव फ़ेच):", "District (Live OSM Fetch):")}</span>
        <select
          value={districtSlug}
          onChange={(e) => setDistrictSlug(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
        >
          {UP_DISTRICTS.map((d) => (
            <option key={d.slug} value={d.slug}>
              {d.nameHi} ({d.nameEn})
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={busy}
          onClick={handleOsmFetch}
          className="px-4 py-2 rounded-lg bg-[#0A5A72] hover:bg-[#074457] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <DownloadCloud className="w-4 h-4" />
          {busy ? t("फ़ेच हो रहा है...", "Fetching...") : t("OSM से स्टोर/अस्पताल लाएँ", "Fetch Stores & Hospitals")}
        </button>
      </div>

      {/* 2. Bulk CSV Upload (Jan Aushadhi / DavaIndia / Hospitals / Medical) */}
      <form onSubmit={handleCsvImport} className="space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as typeof preset)}
            className="rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold"
          >
            <option value="janaushadhi">Jan Aushadhi Kendra (PMBJP)</option>
            <option value="davaindia">DavaIndia Generic Pharmacy</option>
            <option value="medkart">Medkart Generic Pharmacy</option>
            <option value="hospital">District Hospital / CHC / PHC</option>
            <option value="medical">Medical Store / Pharmacy (FSDA)</option>
          </select>
          <input
            type="file"
            accept=".csv,.txt,.tsv"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) await handleCsvPreview(await file.text());
            }}
            className="text-xs"
          />
        </div>
        <textarea
          rows={3}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder={"kendra_code,name,address,district,state,pincode,lat,lng\nPMBJK001,Jan Aushadhi Kendra Hazratganj,Station Road,Lucknow,Uttar Pradesh,226001,26.8467,80.9462"}
          className="w-full rounded-xl border border-slate-300 p-2.5 font-mono text-[11px]"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || !csvText.trim()}
            onClick={() => void handleCsvPreview(csvText)}
            className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold cursor-pointer disabled:opacity-60"
          >
            {t("कॉलम ऑटो-मैप प्रीव्यू देखें", "Auto-Map Columns Preview")}
          </button>
          <button
            type="submit"
            disabled={busy || !csvText.trim()}
            className="px-4 py-2 rounded-lg bg-[#0FA67A] hover:bg-[#0B8763] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Upload className="w-4 h-4" />
            {t("Unclaimed डायरेक्टरी में इम्पोर्ट करें", "Import as Unclaimed Listings")}
          </button>
        </div>

        {preview && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
            <div className="font-bold text-slate-800">
              {t(`ऑटो-मैप प्रीव्यू (${preview.totalRows} पंक्तियाँ)`, `Auto-Map Preview (${preview.totalRows} rows)`)}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: "name", label: "Name *" },
                { key: "address", label: "Address" },
                { key: "area", label: "District / City" },
                { key: "pincode", label: "Pincode" },
                { key: "state", label: "State" },
                { key: "code", label: "Code" },
                { key: "lat", label: "Lat" },
                { key: "lng", label: "Lng" },
              ].map((f) => (
                <label key={f.key} className="space-y-0.5 block">
                  <span className="text-[10px] font-bold text-slate-500">{f.label}</span>
                  <select
                    value={preview.mapping[f.key] || ""}
                    onChange={(e) =>
                      setPreview((p) =>
                        p ? { ...p, mapping: { ...p.mapping, [f.key]: e.target.value } } : null
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1 bg-white text-[11px]"
                  >
                    <option value="">— {t("छोड़ें", "Ignore")} —</option>
                    {preview.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
