"use client";

import { useState } from "react";
import { CalendarClock, FileSpreadsheet, PencilLine } from "lucide-react";

interface CatalogOpt {
  id: string;
  nameHi: string;
  mrp: number | null;
}

export interface StockUpdateStatus {
  lastUpdatedAt: string | null;
  lastSource: string | null;
  daysSince: number | null;
  isStale: boolean;
  recent: Array<{ id: string; source: string; fileName: string | null; rowsUpdated: number; rowsUnmatched: number; createdAt: string }>;
}

type Mapping = Record<string, string | undefined>;

interface PreviewRow {
  rowIndex: number;
  itemName: string;
  batchNo: string;
  expiryDate: string;
  quantity: number;
  mrp: number | null;
  matchedLabel: string | null;
  issue?: string | null;
}

export interface ImportProfileSummary {
  headers: string[];
  mapping: Mapping;
  expiryFormat: string | null;
  source: string;
  confirmedAt: string;
}

interface Preview {
  headers: string[];
  mapping: Mapping;
  mappingSource?: "saved" | "chosen" | "auto";
  confidence?: Record<string, "sure" | "guess" | "none">;
  needsConfirm?: boolean;
  uncertainFields?: string[];
  samples?: Record<string, string[]>;
  mrpWarning?: string | null;
  fileName: string | null;
  totalRows: number;
  issueCount: number;
  matched: PreviewRow[];
  unmatched: PreviewRow[];
}

const SOURCES = [
  { id: "marg", label: "Marg" },
  { id: "busy", label: "Busy" },
  { id: "tally", label: "Tally" },
  { id: "excel", label: "Excel" },
  { id: "csv", label: "CSV" },
];

const SOURCE_LABEL: Record<string, string> = {
  marg: "Marg फ़ाइल",
  busy: "Busy फ़ाइल",
  tally: "Tally फ़ाइल",
  excel: "Excel फ़ाइल",
  csv: "CSV फ़ाइल",
  manual: "हाथ से",
};

const FIELDS: Array<{ key: string; label: string; required?: boolean }> = [
  { key: "itemName", label: "दवा का नाम", required: true },
  { key: "quantity", label: "मात्रा (क्लोज़िंग स्टॉक)", required: true },
  { key: "batchNo", label: "बैच" },
  { key: "expiryDate", label: "एक्सपायरी" },
  { key: "mrp", label: "MRP" },
  { key: "rate", label: "खरीद रेट" },
  { key: "barcode", label: "बारकोड" },
  { key: "hsn", label: "HSN" },
  { key: "gstRate", label: "GST %" },
];

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("hi-IN", { day: "numeric", month: "short", year: "numeric" });
}

async function fileToBase64(f: File): Promise<string> {
  const buf = new Uint8Array(await f.arrayBuffer());
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) bin += String.fromCharCode(...buf.subarray(i, i + chunk));
  return btoa(bin);
}

export function StockImportPanel({
  catalog,
  stockUpdate,
  importProfile,
  onDone,
}: {
  catalog: CatalogOpt[];
  stockUpdate?: StockUpdateStatus;
  importProfile?: ImportProfileSummary | null;
  onDone: (msg: string) => Promise<void> | void;
}) {
  const [mode, setMode] = useState<"file" | "manual">("file");
  const [source, setSource] = useState("marg");
  const [file, setFile] = useState<{ name: string; base64: string } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [submitUnmatched, setSubmitUnmatched] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [editColumns, setEditColumns] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const [mItem, setMItem] = useState(catalog[0]?.id || "");
  const [mQty, setMQty] = useState("");
  const [mBatch, setMBatch] = useState("");
  const [mExp, setMExp] = useState("");
  const [mMrp, setMMrp] = useState("");

  const post = async (payload: Record<string, unknown>) => {
    const res = await fetch("/api/shop/pharmacy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, data };
  };

  const runPreview = async (f = file, m: Mapping | null = mapping) => {
    if (!f) return;
    setBusy(true);
    setErr("");
    const { ok, data } = await post({
      action: "import_preview",
      fileBase64: f.base64,
      fileName: f.name,
      source,
      mapping: m || undefined,
    });
    setBusy(false);
    if (!ok) {
      setErr(String(data.error || "फ़ाइल पढ़ी नहीं जा सकी।"));
      setPreview(null);
      return;
    }
    const p = data as unknown as Preview;
    setPreview(p);
    setMapping(p.mapping);
    setConfirmed(false);
    setEditColumns(Boolean(p.needsConfirm));
  };

  const commit = async () => {
    if (!file || !preview) return;
    setBusy(true);
    setErr("");
    const { ok, data } = await post({
      action: "import_commit",
      fileBase64: file.base64,
      fileName: file.name,
      source,
      mapping,
      submitUnmatched,
      confirmColumns: confirmed,
    });
    setBusy(false);
    if (!ok) {
      setErr(String(data.error || "सेव नहीं हुआ।"));
      return;
    }
    const n = Number(data.updatedCount || 0);
    const s = Number(data.submittedCatalogCount || 0);
    setPreview(null);
    setMapping(null);
    setFile(null);
    const remembered = data.profileSaved
      ? " आपकी फ़ाइल का फ़ॉर्मेट याद रख लिया, अगली बार कॉलम नहीं पूछेगा।"
      : "";
    await onDone(`${n} दवाओं का स्टॉक अपडेट हुआ।${s ? ` ${s} नई दवाएँ कैटलॉग में जोड़ने के लिए एडमिन को भेजीं।` : ""}${remembered}`);
  };

  const saveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const { ok, data } = await post({
      action: "manual_stock",
      catalogItemId: mItem,
      quantity: Number(mQty),
      batchNo: mBatch,
      expiryDate: mExp,
      mrp: mMrp,
    });
    setBusy(false);
    if (!ok) {
      setErr(String(data.error || "सेव नहीं हुआ।"));
      return;
    }
    setMQty("");
    setMBatch("");
    setMExp("");
    setMMrp("");
    await onDone(`स्टॉक सेव हुआ। अब कुल मात्रा: ${data.quantity ?? "-"}`);
  };

  const rowsShown = (rows: PreviewRow[]) => rows.slice(0, 15);

  const downloadStock = async (format: "xlsx" | "csv") => {
    setErr("");
    const res = await fetch(`/api/shop/pharmacy/stock-export?format=${format}`);
    if (!res.ok) {
      setErr("स्टॉक फ़ाइल नहीं बन पाई, थोड़ी देर बाद फिर कोशिश करें।");
      return;
    }
    const name = res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || `stock.${format}`;
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white rounded-3xl border border-line p-4 space-y-3 text-xs">
      <h3 className="font-bold text-sm flex items-center gap-1.5">
        <FileSpreadsheet className="w-4 h-4" /> साप्ताहिक स्टॉक: Marg / Busy / Excel फ़ाइल या हाथ से
      </h3>

      <div
        className={`p-3 rounded-xl border flex items-start gap-2 ${
          stockUpdate?.isStale ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-emerald-50 border-emerald-200 text-emerald-900"
        }`}
      >
        <CalendarClock className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          {stockUpdate?.lastUpdatedAt ? (
            <>
              आख़िरी स्टॉक अपडेट: <b>{fmtDate(stockUpdate.lastUpdatedAt)}</b> ({SOURCE_LABEL[stockUpdate.lastSource || ""] || stockUpdate.lastSource})
              {stockUpdate.isStale && <div className="font-bold">7 दिन से ज़्यादा पुराना है, इस हफ़्ते का स्टॉक डालें।</div>}
            </>
          ) : (
            <b>अभी तक स्टॉक अपडेट नहीं हुआ। हर हफ़्ते स्टॉक डालें।</b>
          )}
        </div>
      </div>

      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => setMode("file")}
          className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${mode === "file" ? "bg-[#0A5A72] text-white" : "bg-white border border-line"}`}
        >
          📥 फ़ाइल से (Marg / Busy / Excel)
        </button>
        <button
          type="button"
          onClick={() => setMode("manual")}
          className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer flex items-center gap-1 ${mode === "manual" ? "bg-[#0A5A72] text-white" : "bg-white border border-line"}`}
        >
          <PencilLine className="w-3.5 h-3.5" /> हाथ से डालें
        </button>
      </div>

      {err && <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 font-bold text-rose-700">{err}</div>}

      {mode === "file" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold">फ़ाइल कहाँ से है:</span>
            {SOURCES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSource(s.id)}
                className={`px-2.5 py-1 rounded-lg cursor-pointer ${source === s.id ? "bg-teal-700 text-white" : "bg-slate-100"}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <p className="text-slate-600">
            Marg में: Masters &gt; Opening Balances &gt; Stock Openings में ALT+P से Excel निकालें। Excel (.xlsx), CSV चलेगा।
            पुरानी .xls फ़ाइल को Excel में खोलकर .xlsx में सेव करें।
          </p>
          <input
            type="file"
            accept=".xlsx,.xls,.csv,.tsv,.txt"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              setPreview(null);
              setMapping(null);
              if (!f) return;
              if (f.size > 3 * 1024 * 1024) {
                setErr("फ़ाइल 3 MB से बड़ी है।");
                return;
              }
              const next = { name: f.name, base64: await fileToBase64(f) };
              setFile(next);
              await runPreview(next, null);
            }}
          />

          {busy && <div className="text-slate-500">फ़ाइल पढ़ी जा रही है…</div>}

          {preview && mapping && (
            <div className="space-y-3">
              {preview.mappingSource === "saved" && !editColumns ? (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                  <span>आपकी फ़ाइल का सेव किया फ़ॉर्मेट मिल गया, कॉलम दोबारा पूछने की ज़रूरत नहीं।</span>
                  <button type="button" onClick={() => setEditColumns(true)} className="px-2.5 py-1 rounded-lg bg-white border cursor-pointer">
                    कॉलम बदलें
                  </button>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 space-y-2">
                  <div className="font-bold">
                    {preview.mappingSource === "saved"
                      ? "कॉलम बदलें:"
                      : "नई फ़ाइल का फ़ॉर्मेट: कॉलम अपने-आप पहचाने हैं, एक बार जाँच लें"}
                  </div>
                  {preview.mrpWarning && (
                    <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-bold">{preview.mrpWarning}</div>
                  )}
                  <div className="space-y-1.5">
                    {FIELDS.map((f) => {
                      const col = mapping[f.key];
                      const conf = preview.confidence?.[f.key];
                      const unsure = preview.uncertainFields?.includes(f.key);
                      const sample = col ? (preview.samples?.[col] || []).join(", ") : "";
                      return (
                        <label
                          key={f.key}
                          className={`flex flex-wrap items-center gap-2 p-1.5 rounded-lg ${
                            f.key === "mrp" ? "bg-amber-50 border border-amber-200" : unsure ? "bg-amber-50" : ""
                          }`}
                        >
                          <span className="w-36 shrink-0 font-bold">
                            {f.label}
                            {f.required && " *"}
                            {conf === "guess" && <span className="text-amber-700 font-normal"> (अंदाज़ा)</span>}
                          </span>
                          <select
                            value={col || ""}
                            onChange={(e) => {
                              setMapping({ ...mapping, [f.key]: e.target.value || undefined });
                              setConfirmed(false);
                            }}
                            className="rounded-lg border px-2 py-1 min-w-40"
                          >
                            <option value="">— नहीं है —</option>
                            {preview.headers.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                          {sample && <span className="text-slate-600">जैसे: {sample}</span>}
                        </label>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => runPreview(file, mapping)}
                    className="px-3 py-1.5 rounded-lg bg-slate-700 text-white font-bold cursor-pointer"
                  >
                    इस मिलान से दोबारा प्रीव्यू
                  </button>
                  {preview.needsConfirm && (
                    <label className="flex items-start gap-2 p-2 rounded-lg bg-white border font-bold">
                      <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5" />
                      <span>
                        हाँ, ये कॉलम सही हैं, ख़ासकर MRP वाला ({mapping.mrp || "नहीं चुना"}). सेव करने पर ये फ़ॉर्मेट याद रहेगा और अगली बार
                        नहीं पूछेगा।
                      </span>
                    </label>
                  )}
                </div>
              )}

              <div className="p-3 rounded-xl bg-slate-50">
                कुल लाइनें: <b>{preview.totalRows}</b> • कैटलॉग से मिलीं: <b className="text-emerald-700">{preview.matched.length}</b> •
                नहीं मिलीं: <b className="text-amber-700">{preview.unmatched.length}</b> • दिक्कत वाली: <b className="text-rose-700">{preview.issueCount}</b>
              </div>

              {preview.matched.length > 0 && (
                <div className="overflow-x-auto">
                  <div className="font-bold mb-1">मिली दवाएँ (पहली 15):</div>
                  <table className="w-full text-left">
                    <thead>
                      <tr className="text-slate-500">
                        <th className="py-1 pr-2">फ़ाइल में नाम</th>
                        <th className="pr-2">कैटलॉग में</th>
                        <th className="pr-2">बैच</th>
                        <th className="pr-2">एक्सपायरी</th>
                        <th className="pr-2">मात्रा</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsShown(preview.matched).map((r) => (
                        <tr key={r.rowIndex} className="border-t">
                          <td className="py-1 pr-2">{r.itemName}</td>
                          <td className="pr-2">{r.matchedLabel}</td>
                          <td className="pr-2">{r.batchNo || "-"}</td>
                          <td className="pr-2">{r.expiryDate || "-"}</td>
                          <td className="pr-2">
                            {r.quantity}
                            {r.issue && <div className="text-rose-700">{r.issue}</div>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {preview.unmatched.length > 0 && (
                <div className="space-y-1">
                  <div className="font-bold">कैटलॉग में नहीं मिलीं (पहली 15), इनका स्टॉक अभी सेव नहीं होगा:</div>
                  <ul className="list-disc pl-5">
                    {rowsShown(preview.unmatched).map((r) => (
                      <li key={r.rowIndex}>
                        {r.itemName} — {r.quantity}
                        {r.issue && <span className="text-rose-700"> ({r.issue})</span>}
                      </li>
                    ))}
                  </ul>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={submitUnmatched} onChange={(e) => setSubmitUnmatched(e.target.checked)} />
                    इन दवाओं को कैटलॉग में जोड़ने के लिए एडमिन को भेजें
                  </label>
                </div>
              )}

              <p className="text-slate-600">
                सेव करने पर फ़ाइल को इन दवाओं का पूरा क्लोज़िंग स्टॉक माना जाएगा: फ़ाइल में जिस दवा के बैच हैं, उसके बाकी पुराने बैच 0 हो जाएँगे।
                जो दवाएँ फ़ाइल में नहीं हैं, उनका स्टॉक नहीं बदलेगा।
              </p>
              <button
                type="button"
                disabled={busy || preview.matched.length === 0 || (Boolean(preview.needsConfirm) && !confirmed)}
                onClick={commit}
                className="px-4 py-2 rounded-xl bg-[#0FA67A] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                सेव करें ({preview.matched.length} लाइनें)
              </button>
            </div>
          )}
        </div>
      )}

      {mode === "manual" && (
        <form onSubmit={saveManual} className="space-y-2">
          <p className="text-slate-600">जिनके पास Marg नहीं है, वो एक-एक दवा का स्टॉक यहाँ डाल सकते हैं। बैच डालने पर उस बैच की मात्रा बदलेगी।</p>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <select value={mItem} onChange={(e) => setMItem(e.target.value)} className="rounded-xl border px-3 py-2 sm:col-span-2">
              {catalog.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameHi}
                </option>
              ))}
            </select>
            <input required type="number" min={0} value={mQty} onChange={(e) => setMQty(e.target.value)} placeholder="मात्रा" className="rounded-xl border px-3 py-2" />
            <input value={mBatch} onChange={(e) => setMBatch(e.target.value)} placeholder="बैच (वैकल्पिक)" className="rounded-xl border px-3 py-2" />
            <input value={mExp} onChange={(e) => setMExp(e.target.value)} placeholder="एक्सपायरी 12/2027" className="rounded-xl border px-3 py-2" />
            <input type="number" min={0} step="0.01" value={mMrp} onChange={(e) => setMMrp(e.target.value)} placeholder="MRP (वैकल्पिक)" className="rounded-xl border px-3 py-2" />
          </div>
          <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-[#0FA67A] text-white font-bold cursor-pointer disabled:opacity-50">
            स्टॉक सेव करें
          </button>
        </form>
      )}

      <div className="p-3 rounded-xl bg-slate-50 space-y-2">
        <div className="font-bold">स्टॉक डाउनलोड करें {importProfile ? "(आपकी फ़ाइल वाले कॉलम में)" : ""}</div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadStock("xlsx")}
            className="px-3 py-1.5 rounded-lg bg-[#0A5A72] text-white font-bold cursor-pointer"
          >
            Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => downloadStock("csv")}
            className="px-3 py-1.5 rounded-lg bg-white border font-bold cursor-pointer"
          >
            CSV
          </button>
        </div>
        {importProfile ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
            <span>
              सेव किया फ़ॉर्मेट ({SOURCE_LABEL[importProfile.source] || importProfile.source}): {importProfile.headers.slice(0, 6).join(", ")}
              {importProfile.headers.length > 6 ? "…" : ""}
            </span>
            <button
              type="button"
              onClick={async () => {
                const { ok } = await post({ action: "reset_import_profile" });
                if (ok) await onDone("फ़ाइल का फ़ॉर्मेट भुला दिया। अगली फ़ाइल पर कॉलम फिर से पूछेगा।");
              }}
              className="px-2.5 py-1 rounded-lg bg-white border cursor-pointer"
            >
              फ़ॉर्मेट भूल जाओ
            </button>
          </div>
        ) : (
          <div className="text-slate-600">पहली फ़ाइल डालने के बाद डाउनलोड उसी फ़ाइल वाले कॉलम में आएगा।</div>
        )}
      </div>

      {stockUpdate && stockUpdate.recent.length > 0 && (
        <div className="space-y-1">
          <div className="font-bold">पिछले अपडेट:</div>
          {stockUpdate.recent.slice(0, 5).map((r) => (
            <div key={r.id} className="flex justify-between border-t pt-1">
              <span>
                {fmtDate(r.createdAt)} • {SOURCE_LABEL[r.source] || r.source}
                {r.fileName ? ` (${r.fileName})` : ""}
              </span>
              <span>{r.rowsUpdated} दवाएँ{r.rowsUnmatched ? `, ${r.rowsUnmatched} नहीं मिलीं` : ""}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
