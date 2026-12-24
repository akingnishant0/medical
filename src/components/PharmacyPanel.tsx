"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, FileSpreadsheet, Plus, RotateCcw, Receipt, ShieldAlert, Trash2 } from "lucide-react";

interface CatalogOpt {
  id: string;
  nameHi: string;
  mrp: number | null;
}

interface PharmacyData {
  gstSettings: { gstin: string; state: string; invoicePrefix: string };
  batches: Array<{ id: string; catalogItemId: string; batchNo: string; expiryDate: string; quantity: number; purchaseRate: number; mrp: number | null }>;
  expiryAlerts: {
    expired: Array<{ id: string; itemName: string; batchNo: string; expiryDate: string; quantity: number }>;
    within30Days: Array<{ id: string; itemName: string; batchNo: string; expiryDate: string; quantity: number; daysLeft: number }>;
    within60Days: Array<{ id: string; itemName: string; batchNo: string; expiryDate: string; quantity: number; daysLeft: number }>;
    within90Days: Array<{ id: string; itemName: string; batchNo: string; expiryDate: string; quantity: number; daysLeft: number }>;
  };
  bills: Array<{ id: string; invoiceNo?: string; status?: string; customerName: string | null; total: number; cgstTotal?: number; sgstTotal?: number; igstTotal?: number; shareToken?: string; createdAt: string }>;
  profitReport: {
    daily: Array<{ date: string; revenue: number; cost: number; profit: number }>;
    monthly: Array<{ month: string; revenue: number; cost: number; profit: number }>;
  };
  h1Register: Array<{ id: string; medicineName: string; patientName: string; doctorName: string; doctorRegNo: string; quantity: number; dispensedOn: string }>;
  prescriptions: Array<{ id: string; patientName: string; pharmacyConfirmedAt: string | null; createdAt: string }>;
}

export function PharmacyPanel({ catalog }: { catalog: CatalogOpt[] }) {
  const [sub, setSub] = useState<"bill" | "purchase" | "import" | "expiry" | "h1" | "gst">("bill");
  const [data, setData] = useState<PharmacyData | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Quick bill form
  const [medFilter, setMedFilter] = useState("");
  const [billItemId, setBillItemId] = useState(catalog[0]?.id || "");
  const [billQty, setBillQty] = useState("1");
  const [billPrice, setBillPrice] = useState(
    catalog[0]?.mrp !== null && catalog[0]?.mrp !== undefined ? String(catalog[0].mrp) : "14"
  );
  const [billLines, setBillLines] = useState<
    Array<{ catalogItemId: string | null; itemName: string; quantity: number; unitPrice: number }>
  >([]);
  const [paymentMode, setPaymentMode] = useState<"cash" | "upi" | "khata">("cash");
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [docName, setDocName] = useState("");
  const [docReg, setDocReg] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [lastShare, setLastShare] = useState<{ pdfUrl: string; whatsappShareUrl: string } | null>(null);

  // Purchase form
  const [supName, setSupName] = useState("");
  const [supInvNo, setSupInvNo] = useState("");
  const [purItemId, setPurItemId] = useState(catalog[0]?.id || "");
  const [purBatch, setPurBatch] = useState("B101");
  const [purExp, setPurExp] = useState("2027-12-31");
  const [purQty, setPurQty] = useState("20");
  const [purRate, setPurRate] = useState("10");

  const filteredCatalog = useMemo(() => {
    const q = medFilter.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter((c) => c.nameHi.toLowerCase().includes(q));
  }, [catalog, medFilter]);

  const effectiveBillItemId = billItemId || filteredCatalog[0]?.id || catalog[0]?.id || "";
  const effectivePurItemId = purItemId || catalog[0]?.id || "";

  // CSV Import mapper
  const [csvText, setCsvText] = useState("");
  const [importPreview, setImportPreview] = useState<{
    headers: string[];
    mapping: Record<string, string>;
    matched: Array<{ rowIndex: number; itemName: string; matchedLabel: string | null; quantity: number; batchNo: string; matchedCatalogItemId: string | null }>;
    unmatched: Array<{ rowIndex: number; itemName: string; quantity: number; batchNo: string }>;
  } | null>(null);

  // GST settings
  const [gstin, setGstin] = useState("");
  const [shopState, setShopState] = useState("Uttar Pradesh");
  const [invPrefix, setInvPrefix] = useState("DY");
  const [h1Enabled, setH1Enabled] = useState(false);

  const load = useCallback(async () => {
    const [r, fRes] = await Promise.all([
      fetch("/api/shop/pharmacy"),
      fetch("/api/features").catch(() => null),
    ]);
    if (fRes && fRes.ok) {
      const f = (await fRes.json()) as { FEATURE_H1_REGISTER?: boolean };
      setH1Enabled(Boolean(f.FEATURE_H1_REGISTER));
    }
    if (r.ok) {
      const d = (await r.json()) as PharmacyData;
      setData(d);
      setGstin(d.gstSettings.gstin);
      setShopState(d.gstSettings.state);
      setInvPrefix(d.gstSettings.invoicePrefix);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/shop/pharmacy").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/features").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([d, f]) => {
      if (!active) return;
      if (f && typeof f === "object") {
        setH1Enabled(Boolean((f as { FEATURE_H1_REGISTER?: boolean }).FEATURE_H1_REGISTER));
      }
      if (d) {
        const pd = d as PharmacyData;
        setData(pd);
        setGstin(pd.gstSettings.gstin);
        setShopState(pd.gstSettings.state);
        setInvPrefix(pd.gstSettings.invoicePrefix);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const addCurrentLine = () => {
    const activeId = effectiveBillItemId;
    const item = catalog.find((c) => c.id === activeId);
    const qty = Math.max(1, Number(billQty) || 1);
    const unitPrice = Math.max(0, Number(billPrice) || item?.mrp || 10);
    setBillLines((prev) => [
      ...prev,
      {
        catalogItemId: activeId || null,
        itemName: item?.nameHi || "Medicine",
        quantity: qty,
        unitPrice,
      },
    ]);
    setBillQty("1");
  };

  const createBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const activeId = effectiveBillItemId;
    const item = catalog.find((c) => c.id === activeId);
    const linesToSend =
      billLines.length > 0
        ? billLines
        : [
            {
              catalogItemId: activeId || null,
              itemName: item?.nameHi || "Medicine",
              quantity: Math.max(1, Number(billQty) || 1),
              unitPrice: Math.max(0, Number(billPrice) || item?.mrp || 10),
            },
          ];
    const res = await fetch("/api/shop/pharmacy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_bill",
        customerName: custName || null,
        customerPhone: custPhone || null,
        doctorName: docName || null,
        doctorRegNo: docReg || null,
        overrideReason: overrideReason || null,
        payment: paymentMode,
        lines: linesToSend,
      }),
    });
    const d = (await res.json()) as {
      ok?: boolean;
      messageHi?: string;
      pdfUrl?: string;
      whatsappShareUrl?: string;
    };
    if (!res.ok || !d.ok) {
      setErr(d.messageHi || "बिल नहीं बन सका।");
      return;
    }
    setMsg("GST/FEFO बिल सेव हो गया और स्टॉक घट गया।");
    if (d.pdfUrl && d.whatsappShareUrl) {
      setLastShare({ pdfUrl: d.pdfUrl, whatsappShareUrl: d.whatsappShareUrl });
    }
    setBillLines([]);
    setOverrideReason("");
    await load();
  };

  const returnBill = async (billId: string) => {
    const res = await fetch("/api/shop/pharmacy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "return_bill", billId, reason: "ग्राहक वापसी" }),
    });
    if (res.ok) {
      setMsg("बिल वापस/रद्द हुआ — स्टॉक वापस जुड़ गया।");
      await load();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: "bill", label: "🧾 GST बिल (FEFO)" },
          { id: "purchase", label: "📦 खरीद / मुनाफ़ा" },
          { id: "import", label: "📥 Marg/Tally CSV" },
          { id: "expiry", label: "⏰ एक्सपायरी (30/60/90)" },
          ...(h1Enabled ? [{ id: "h1", label: "📋 Schedule H1 रजिस्टर" }] : []),
          { id: "gst", label: "⚙️ GSTIN सेटिंग्स" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSub(t.id as typeof sub)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              sub === t.id ? "bg-[#0A5A72] text-white" : "bg-white border border-line text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">{err}</div>}

      {sub === "bill" && (
        <div className="space-y-4">
          <form onSubmit={createBill} className="bg-white rounded-3xl border border-line p-4 space-y-3 text-xs">
            <h3 className="font-bold text-sm flex items-center gap-1.5"><Receipt className="w-4 h-4 text-teal-700" /> नया GST / FEFO बिल</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                value={medFilter}
                onChange={(e) => setMedFilter(e.target.value)}
                placeholder="दवा खोजें (Filter medicine)..."
                className="rounded-xl border px-3 py-2"
              />
              <select
                value={effectiveBillItemId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setBillItemId(nextId);
                  const found = catalog.find((c) => c.id === nextId);
                  if (found?.mrp !== null && found?.mrp !== undefined) {
                    setBillPrice(String(found.mrp));
                  }
                }}
                className="rounded-xl border px-3 py-2 sm:col-span-1"
              >
                {filteredCatalog.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameHi} {c.mrp ? `(₹${c.mrp})` : ""}
                  </option>
                ))}
              </select>
              <input type="number" min="1" value={billQty} onChange={(e) => setBillQty(e.target.value)} placeholder="मात्रा" className="rounded-xl border px-3 py-2" />
              <div className="flex gap-1.5">
                <input type="number" min="0" step="0.01" value={billPrice} onChange={(e) => setBillPrice(e.target.value)} placeholder="दाम ₹" className="w-full rounded-xl border px-3 py-2" />
                <button
                  type="button"
                  onClick={addCurrentLine}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold whitespace-nowrap cursor-pointer"
                >
                  + जोड़ें
                </button>
              </div>
              <input value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="ग्राहक/मरीज़ का नाम" className="rounded-xl border px-3 py-2" />
              <input value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="WhatsApp नंबर" className="rounded-xl border px-3 py-2" />
              <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as "cash" | "upi" | "khata")} className="rounded-xl border px-3 py-2">
                <option value="cash">Cash (नकद)</option>
                <option value="upi">UPI</option>
                <option value="khata">Khata (उधार)</option>
              </select>
              <input value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} placeholder="स्टॉक कम हो तो ओवरराइड कारण" className="rounded-xl border px-3 py-2" />
              <input value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="डॉक्टर का नाम (H1 दवा हेतु)" className="rounded-xl border px-3 py-2 sm:col-span-2" />
              <input value={docReg} onChange={(e) => setDocReg(e.target.value)} placeholder="डॉक्टर रजि. नं. (H1 दवा हेतु)" className="rounded-xl border px-3 py-2 sm:col-span-2" />
            </div>
            {billLines.length > 0 && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                <div className="font-bold text-slate-700">
                  बिल कार्ट ({billLines.length} दवाइयाँ • अनुमानित कुल: ₹
                  {billLines.reduce((s, l) => s + l.quantity * l.unitPrice, 0).toFixed(2)})
                </div>
                {billLines.map((l, idx) => (
                  <div key={`${l.catalogItemId || l.itemName}-${idx}`} className="flex items-center justify-between gap-2 bg-white rounded-xl px-2.5 py-1.5 border border-slate-100">
                    <span>{l.itemName} × {l.quantity} @ ₹{l.unitPrice}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">₹{(l.quantity * l.unitPrice).toFixed(2)}</span>
                      <button
                        type="button"
                        onClick={() => setBillLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-600 hover:text-rose-800 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#0FA67A] text-white font-bold cursor-pointer">
              बिल सेव करें और स्टॉक घटाएँ
            </button>
          </form>

          {lastShare && (
            <div className="bg-teal-50 border border-teal-200 rounded-2xl p-3 flex flex-wrap gap-2 text-xs">
              <a href={lastShare.pdfUrl} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-xl bg-[#0A5A72] text-white font-bold inline-flex items-center gap-1">
                <Download className="w-3.5 h-3.5" /> PDF बिल प्रिंट करें
              </a>
              <a href={lastShare.whatsappShareUrl} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-xl bg-[#128C7E] text-white font-bold">
                WhatsApp पर ग्राहक को भेजें
              </a>
            </div>
          )}

          <div className="bg-white rounded-3xl border border-line p-4 space-y-2 text-xs">
            <h4 className="font-bold">हाल के बिल ({data?.bills.length || 0})</h4>
            {(data?.bills || []).map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-100">
                <div>
                  <span className="font-bold">{b.invoiceNo || b.id}</span> • {b.customerName || "वॉक-इन"} • ₹{b.total}
                  <span className="ml-2 text-slate-500">({b.status || "completed"})</span>
                </div>
                <div className="flex gap-1.5">
                  <a href={`/api/shop/pharmacy/bill-pdf?id=${b.id}${b.shareToken ? `&token=${encodeURIComponent(b.shareToken)}` : ""}`} target="_blank" rel="noreferrer" className="px-2.5 py-1 rounded-lg bg-slate-100 font-bold">
                    PDF
                  </a>
                  {(b.status || "completed") === "completed" && (
                    <button type="button" onClick={() => void returnBill(b.id)} className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold inline-flex items-center gap-1 cursor-pointer">
                      <RotateCcw className="w-3 h-3" /> वापसी
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === "purchase" && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setErr("");
              setMsg("");
              const item = catalog.find((c) => c.id === effectivePurItemId);
              const res = await fetch("/api/shop/pharmacy", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "purchase_entry",
                  supplierName: supName,
                  invoiceNo: supInvNo,
                  lines: [
                    {
                      catalogItemId: effectivePurItemId,
                      itemName: item?.nameHi || "Item",
                      batchNo: purBatch,
                      expiryDate: purExp,
                      quantity: Number(purQty) || 1,
                      purchaseRate: Number(purRate) || 0,
                      mrp: item?.mrp ?? null,
                    },
                  ],
                }),
              });
              if (res.ok) {
                setMsg("खरीद बिल सेव हुआ — बैच और स्टॉक अपडेट हो गए।");
                await load();
              } else {
                setErr("खरीद बिल सेव नहीं हो सका।");
              }
            }}
            className="bg-white rounded-3xl border border-line p-4 space-y-3 text-xs"
          >
            <h3 className="font-bold text-sm flex items-center gap-1.5"><Plus className="w-4 h-4" /> सप्लायर खरीद एंट्री (Purchase Entry)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input required value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="सप्लायर का नाम *" className="rounded-xl border px-3 py-2" />
              <input required value={supInvNo} onChange={(e) => setSupInvNo(e.target.value)} placeholder="सप्लायर इनवॉइस नं. *" className="rounded-xl border px-3 py-2" />
              <select value={effectivePurItemId} onChange={(e) => setPurItemId(e.target.value)} className="rounded-xl border px-3 py-2">
                {catalog.map((c) => <option key={c.id} value={c.id}>{c.nameHi}</option>)}
              </select>
              <input required value={purBatch} onChange={(e) => setPurBatch(e.target.value)} placeholder="बैच नंबर *" className="rounded-xl border px-3 py-2" />
              <input required type="date" value={purExp} onChange={(e) => setPurExp(e.target.value)} className="rounded-xl border px-3 py-2" />
              <input required type="number" value={purQty} onChange={(e) => setPurQty(e.target.value)} placeholder="मात्रा *" className="rounded-xl border px-3 py-2" />
              <input required type="number" step="0.01" value={purRate} onChange={(e) => setPurRate(e.target.value)} placeholder="खरीद रेट ₹ *" className="rounded-xl border px-3 py-2" />
            </div>
            <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#0A5A72] text-white font-bold cursor-pointer">
              खरीद दर्ज करें
            </button>
          </form>

          <div className="bg-white rounded-3xl border border-line p-4 space-y-2 text-xs">
            <h4 className="font-bold">साधारण मुनाफ़ा रिपोर्ट (बिक्री − खरीद लागत)</h4>
            {(data?.profitReport.daily || []).map((d) => (
              <div key={d.date} className="flex justify-between p-2 rounded-xl bg-slate-50">
                <span>{d.date}</span>
                <span>बिक्री: ₹{d.revenue} • लागत: ₹{d.cost} • <b className="text-emerald-700">मुनाफ़ा: ₹{d.profit}</b></span>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === "import" && (
        <div className="bg-white rounded-3xl border border-line p-4 space-y-3 text-xs">
          <h3 className="font-bold text-sm flex items-center gap-1.5"><FileSpreadsheet className="w-4 h-4" /> Marg / Busy / Tally CSV स्टॉक इम्पोर्ट</h3>
          <input
            type="file"
            accept=".csv,.txt"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setCsvText(await f.text());
            }}
          />
          <textarea rows={4} value={csvText} onChange={(e) => setCsvText(e.target.value)} placeholder="Item Name,Batch,Expiry,Qty,MRP,Rate&#10;Paracetamol 500mg (10 tab),B01,12/2027,25,30,22" className="w-full rounded-xl border p-2.5 font-mono" />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                const res = await fetch("/api/shop/pharmacy", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "import_preview", csvText }),
                });
                if (res.ok) setImportPreview(await res.json());
              }}
              className="px-4 py-2 rounded-xl bg-[#0A5A72] text-white font-bold cursor-pointer"
            >
              प्रीव्यू देखें (कॉलम ऑटो-मैप)
            </button>
            {importPreview && (
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch("/api/shop/pharmacy", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "import_commit",
                      matched: importPreview.matched,
                      unmatchedToSubmit: importPreview.unmatched,
                    }),
                  });
                  if (res.ok) {
                    setMsg("स्टॉक अपडेट हो गया और अनमैच्ड आइटम कैटलॉग अनुरोध में भेजे गए।");
                    setImportPreview(null);
                    setCsvText("");
                    await load();
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#0FA67A] text-white font-bold cursor-pointer"
              >
                सेव करें ({importPreview.matched.length} मिलान)
              </button>
            )}
          </div>
          {importPreview && (
            <div className="p-3 rounded-xl bg-slate-50 space-y-1">
              <div>मिले आइटम: <b>{importPreview.matched.length}</b> • न मिले आइटम: <b>{importPreview.unmatched.length}</b></div>
            </div>
          )}
        </div>
      )}

      {sub === "expiry" && (
        <div className="bg-white rounded-3xl border border-line p-4 space-y-3 text-xs">
          <h3 className="font-bold text-sm flex items-center gap-1.5"><AlertTriangle className="w-4 h-4 text-amber-600" /> एक्सपायरी अलर्ट (30 / 60 / 90 दिन)</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="p-3 rounded-xl bg-rose-50 text-rose-800 font-bold">एक्सपायर: {data?.expiryAlerts.expired.length || 0}</div>
            <div className="p-3 rounded-xl bg-amber-50 text-amber-800 font-bold">30 दिन में: {data?.expiryAlerts.within30Days.length || 0}</div>
            <div className="p-3 rounded-xl bg-yellow-50 text-yellow-800 font-bold">60 दिन में: {data?.expiryAlerts.within60Days.length || 0}</div>
            <div className="p-3 rounded-xl bg-sky-50 text-sky-800 font-bold">90 दिन में: {data?.expiryAlerts.within90Days.length || 0}</div>
          </div>
        </div>
      )}

      {sub === "h1" && (
        <div className="bg-white rounded-3xl border border-line p-4 space-y-3 text-xs">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm flex items-center gap-1.5"><ShieldAlert className="w-4 h-4 text-rose-700" /> Schedule H1 रजिस्टर ({data?.h1Register.length || 0})</h3>
            <a href="/api/shop/pharmacy/h1-export" download className="px-3 py-1.5 rounded-xl bg-[#0A5A72] text-white font-bold inline-flex items-center gap-1">
              <Download className="w-3.5 h-3.5" /> CSV डाउनलोड (ड्रग इंस्पेक्टर)
            </a>
          </div>
          {(data?.h1Register || []).map((h) => (
            <div key={h.id} className="p-2.5 rounded-xl border border-slate-100">
              <b>{h.medicineName}</b> ({h.quantity}) • मरीज़: {h.patientName} • डॉ: {h.doctorName} ({h.doctorRegNo})
            </div>
          ))}
        </div>
      )}

      {sub === "gst" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setErr("");
            setMsg("");
            const res = await fetch("/api/shop/pharmacy", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "save_gst_settings", gstin, state: shopState, invoicePrefix: invPrefix }),
            });
            const d = (await res.json()) as { ok?: boolean; error?: string };
            if (!res.ok || !d.ok) setErr(d.error || "गलत GSTIN");
            else setMsg("GST सेटिंग्स सेव हो गईं ✓");
          }}
          className="bg-white rounded-3xl border border-line p-4 space-y-3 text-xs"
        >
          <h3 className="font-bold text-sm">GST बिल सेटिंग्स</h3>
          <input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="15 अंकों का GSTIN (जैसे: 09ABCDE1234F1Z5)" className="w-full rounded-xl border px-3 py-2" />
          <input value={shopState} onChange={(e) => setShopState(e.target.value)} placeholder="राज्य (जैसे: Uttar Pradesh)" className="w-full rounded-xl border px-3 py-2" />
          <input value={invPrefix} onChange={(e) => setInvPrefix(e.target.value)} placeholder="इनवॉइस प्रीफ़िक्स (जैसे: DY)" className="w-full rounded-xl border px-3 py-2" />
          <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#0A5A72] text-white font-bold cursor-pointer">सेव करें</button>
        </form>
      )}
    </div>
  );
}
