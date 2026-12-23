"use client";

import { useEffect, useState, useCallback } from "react";
import {
  WholesalerCompliancePanel,
  type WholesalerComplianceView,
} from "@/components/wholesaler/WholesalerCompliancePanel";
import Link from "next/link";
import { Truck, CheckCircle2, XCircle, Upload, LogOut, IndianRupee, Store, QrCode, ExternalLink, Download } from "lucide-react";
import { WholesalerGstInvoice } from "@/components/WholesalerGstInvoice";
import { reverseGeocodeIndianCoords } from "@/lib/location";
import { TemplatePicker } from "@/components/storefront/TemplatePicker";
import type { ShopUiTheme } from "@/lib/shop-themes";

interface WsInfo {
  id: string;
  name: string;
  area: string;
  phone: string;
  categories?: string[];
  minOrder?: number;
  delivers?: boolean;
  publicShopUrl?: string;
  qrUrl?: string;
  uiTheme?: ShopUiTheme;
}

interface WsNearbyShop {
  id: string;
  slug: string;
  name: string;
  category: string;
  area: string;
  address: string;
}

interface WsOrder {
  id: string;
  shopName: string;
  shopArea: string;
  shopPhone: string;
  total: number;
  status: string;
  rejectionReason?: string | null;
  lines: Array<{ itemName: string; packSize: string; quantity: number; rate: number }>;
  createdAt: string;
}

interface WsRate {
  id: string;
  itemName: string;
  packSize: string;
  rate: number;
  validOn: string;
  isFresh: boolean;
}

interface WsCatalog {
  id: string;
  nameHi: string;
  sizeValue: number;
  sizeUnit: string;
}

export default function WholesalerDashboardPage() {
  const [checkedAuth, setCheckedAuth] = useState(false);
  const [ws, setWs] = useState<WsInfo | null>(null);
  const [loadError, setLoadError] = useState("");

  const [orders, setOrders] = useState<WsOrder[]>([]);
  const [rates, setRates] = useState<WsRate[]>([]);
  const [catalog, setCatalog] = useState<WsCatalog[]>([]);
  const [nearbyShops, setNearbyShops] = useState<WsNearbyShop[]>([]);
  const [compliance, setCompliance] = useState<WholesalerComplianceView | null>(null);
  const [notice, setNotice] = useState("");
  const [savingTheme, setSavingTheme] = useState<ShopUiTheme | null>(null);

  const [rateForm, setRateForm] = useState({ catalogItemId: "", packSize: "15L Tin", rate: "" });
  const [csvText, setCsvText] = useState("");

  const flash = (m: string) => {
    setNotice(m);
    setTimeout(() => setNotice(""), 3500);
  };

  const load = useCallback(async () => {
    const res = await fetch("/api/wholesaler/dashboard");
    if (res.status === 401) {
      setWs(null);
      setCheckedAuth(true);
      return;
    }
    if (!res.ok) {
      const e = (await res.json().catch(() => ({}))) as { error?: string };
      setLoadError(e.error || "डैशबोर्ड लोड नहीं हुआ, थोड़ी देर बाद फिर कोशिश करें।");
      setCheckedAuth(true);
      return;
    }
    setLoadError("");
    const d = (await res.json()) as {
      wholesaler: WsInfo;
      orders: WsOrder[];
      rates: WsRate[];
      catalog: WsCatalog[];
      nearbyShops?: WsNearbyShop[];
      compliance?: WholesalerComplianceView;
    };
    setWs(d.wholesaler);
    setOrders(d.orders);
    setRates(d.rates);
    setCatalog(d.catalog);
    setNearbyShops(d.nearbyShops || []);
    setCompliance(d.compliance || null);
    if (d.catalog.length > 0) {
      setRateForm((p) => (p.catalogItemId ? p : { ...p, catalogItemId: d.catalog[0].id }));
    }
    setCheckedAuth(true);
  }, []);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      void load();
    });
    return () => window.cancelAnimationFrame(id);
  }, [load]);

  const handleLogout = async () => {
    await fetch("/api/wholesaler/session", { method: "DELETE", cache: "no-store" }).catch(() => {});
    setWs(null);
    window.dispatchEvent(new Event("dy-auth-changed"));
    window.location.href = "/vendor";
  };

  const decideOrder = async (orderId: string, decision: "accepted" | "rejected") => {
    const reason = decision === "rejected" ? window.prompt("मना करने का कारण (वैकल्पिक):") || undefined : undefined;
    const res = await fetch("/api/wholesaler/dashboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "decide_order", orderId, decision, reason }),
    });
    if (res.ok) {
      flash(decision === "accepted" ? "ऑर्डर मंज़ूर कर लिया गया।" : "ऑर्डर मना कर दिया गया।");
      await load();
    }
  };

  if (!checkedAuth) {
    return <div className="p-8 text-center text-slate-500">लोड हो रहा है...</div>;
  }

  // Not logged in (or load failed): send to the one vendor login at /vendor. No PIN form.
  if (!ws) {
    return (
      <div className="max-w-md mx-auto mt-8 bg-white rounded-3xl border border-line shadow-card p-6 space-y-4">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-700 text-white flex items-center justify-center text-xl">
            🚛
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">होलसेलर लॉगिन</h1>
            <p className="text-xs text-muted">आए ऑर्डर और दैनिक थोक रेट अपडेट</p>
          </div>
        </div>
        {loadError ? (
          <p className="text-sm text-red-600 font-medium">{loadError}</p>
        ) : (
          <p className="text-sm text-slate-600">
            डैशबोर्ड देखने के लिए रजिस्ट्रेशन वाले ईमेल और पासवर्ड से लॉगिन करें।
          </p>
        )}
        <Link
          href="/vendor"
          className="block text-center w-full py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm"
        >
          लॉगिन पेज पर जाएँ
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 text-[11px] font-bold mb-1">
              🚛 मेरी थोक शॉप (Wholesaler Firm)
            </div>
            <h1 className="font-bold text-lg text-slate-900">{ws.name}</h1>
            <p className="text-xs text-muted">{ws.area} • {ws.phone}</p>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> लॉगआउट
          </button>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {(ws.categories || ["Kirana"]).map((c) => (
            <span key={c} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
              {c}
            </span>
          ))}
          <button
            type="button"
            onClick={async () => {
              const nextDelivers = !ws.delivers;
              const res = await fetch("/api/wholesaler/dashboard", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "update_delivery", delivers: nextDelivers }),
              });
              if (res.ok) {
                setWs((prev) => (prev ? { ...prev, delivers: nextDelivers } : prev));
                flash(
                  nextDelivers
                    ? "डिलीवरी चालू कर दी गई है — अब ग्राहकों को 'डिलीवरी उपलब्ध' दिखेगा।"
                    : "डिलीवरी बंद कर दी गई है — अब 'दुकान से पिकअप' दिखेगा।"
                );
              } else {
                const d = await res.json().catch(() => ({}));
                flash(d.error || "डिलीवरी स्टेटस अपडेट नहीं हो पाया।");
              }
            }}
            className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
              ws.delivers
                ? "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                : "bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200"
            }`}
          >
            {ws.delivers ? "✓ डिलीवरी उपलब्ध (बदलें)" : "✗ डिलीवरी बंद (चालू करें)"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!navigator.geolocation) {
                flash("इस फ़ोन में GPS लोकेशन उपलब्ध नहीं है।");
                return;
              }
              navigator.geolocation.getCurrentPosition(
                async (pos) => {
                  const lat = Number(pos.coords.latitude.toFixed(6));
                  const lng = Number(pos.coords.longitude.toFixed(6));
                  const resolved = await reverseGeocodeIndianCoords(lat, lng).catch(() => null);
                  const res = await fetch("/api/wholesaler/dashboard", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "update_location",
                      lat,
                      lng,
                      area: resolved?.district || resolved?.label || undefined,
                    }),
                  });
                  flash(res.ok ? "लोकेशन और इलाका सेव हो गया, अब मैप सही जगह दिखाएगा।" : "लोकेशन सेव नहीं हुई, दोबारा कोशिश करें।");
                  if (res.ok) await load();
                },
                () => flash("लोकेशन की अनुमति नहीं मिली। फ़ोन की सेटिंग में लोकेशन चालू करें।"),
                { enableHighAccuracy: true, timeout: 15000 }
              );
            }}
            className="px-2.5 py-1 rounded-lg bg-[#0A5A72] text-white font-semibold cursor-pointer"
          >
            📍 अपनी जगह पर खड़े होकर GPS लोकेशन सेव करें
          </button>
          {typeof ws.minOrder === "number" && ws.minOrder > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold">
              न्यूनतम ऑर्डर: ₹{ws.minOrder}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <Link
            href={ws.publicShopUrl || `/w/${ws.id}`}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A5A72] hover:bg-[#074457] text-white text-xs font-bold transition"
          >
            <ExternalLink className="w-3.5 h-3.5" /> मेरी शॉप देखें
          </Link>
          <a
            href={`${ws.qrUrl || "/api/wholesaler/qr"}?download=1`}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0FA67A] hover:bg-[#0B8763] text-white text-xs font-bold transition"
          >
            <QrCode className="w-3.5 h-3.5" /> QR PNG डाउनलोड
          </a>
          <a
            href={`${ws.qrUrl || "/api/wholesaler/qr"}?format=pdf`}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition"
          >
            <Download className="w-3.5 h-3.5" /> QR PDF प्रिंट
          </a>
        </div>
      </div>

      {compliance && (
        <WholesalerCompliancePanel
          key={JSON.stringify(compliance)}
          wholesalerId={ws.id}
          compliance={compliance}
          onSaved={load}
          flash={flash}
        />
      )}

      {/* Public page design: 5 templates */}
      <section className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3">
        <div>
          <h2 className="font-bold text-base text-slate-900">पब्लिक पेज का डिज़ाइन (10 टेम्पलेट)</h2>
          <p className="text-[11px] text-muted">हर डिज़ाइन का लेआउट, रंग और फ़ॉन्ट अलग है। लाइसेंस की जानकारी हर डिज़ाइन में दिखती है।</p>
        </div>
        <TemplatePicker
          category="wholesaler"
          value={ws.uiTheme || "trust"}
          savingId={savingTheme}
          previewHref={ws.publicShopUrl}
          onPick={async (id) => {
            const prev = ws.uiTheme;
            setWs((p) => (p ? { ...p, uiTheme: id } : p));
            setSavingTheme(id);
            try {
              const res = await fetch("/api/wholesaler/dashboard", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "update_ui_theme", uiTheme: id }),
              });
              if (res.ok) {
                flash("डिज़ाइन सेव हो गया।");
              } else {
                const d = (await res.json().catch(() => ({}))) as { error?: string };
                setWs((p) => (p ? { ...p, uiTheme: prev } : p));
                flash(d.error || "डिज़ाइन सेव नहीं हुआ।");
              }
            } catch {
              setWs((p) => (p ? { ...p, uiTheme: prev } : p));
              flash("नेटवर्क समस्या, डिज़ाइन सेव नहीं हुआ।");
            } finally {
              setSavingTheme(null);
            }
          }}
        />
      </section>

      {/* Nearby / Active Retail Shops */}
      <section className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3">
        <h2 className="font-bold text-sm flex items-center gap-2">
          <Store className="w-4 h-4 text-[#0A5A72]" /> आस-पास की दुकानें ({nearbyShops.length})
        </h2>
        {nearbyShops.length === 0 ? (
          <p className="text-xs text-muted">अभी कोई सक्रिय खुदरा दुकान नहीं मिली।</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {nearbyShops.map((sh) => (
              <Link
                key={sh.id}
                href={`/s/${sh.slug}`}
                className="p-3 rounded-2xl border border-slate-200 hover:border-[#0A5A72] transition flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{sh.name}</div>
                  <div className="text-muted truncate">{sh.category} • {sh.area}</div>
                </div>
                <span className="text-[#0A5A72] font-bold shrink-0">देखें →</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {notice && (
        <div className="bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold px-4 py-2.5 rounded-2xl">
          {notice}
        </div>
      )}

      {/* Incoming Orders */}
      <section className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3">
        <h2 className="font-bold text-sm flex items-center gap-2">
          <Truck className="w-4 h-4 text-teal-700" /> आए हुए ऑर्डर ({orders.length})
        </h2>
        {orders.length === 0 ? (
          <p className="text-xs text-muted">अभी कोई नया ऑर्डर नहीं है।</p>
        ) : (
          <div className="space-y-3">
            {orders.map((o) => (
              <div key={o.id} className="p-3.5 rounded-2xl border border-slate-200 space-y-2 text-xs">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{o.shopName}</div>
                    <div className="text-muted">{o.shopArea} • {o.shopPhone}</div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                    o.status === "accepted" ? "bg-emerald-100 text-emerald-800"
                    : o.status === "rejected" ? "bg-red-100 text-red-700"
                    : "bg-amber-100 text-amber-800"
                  }`}>
                    {o.status === "accepted" ? "मंज़ूर" : o.status === "rejected" ? "मना" : o.status}
                  </span>
                </div>
                <div className="text-slate-700">
                  {o.lines.map((l) => `${l.itemName} (${l.packSize}) × ${l.quantity} @ ₹${l.rate}`).join(" • ")}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="font-bold text-sm text-slate-900">कुल: ₹{o.total}</span>
                  {o.status === "sent" && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => decideOrder(o.id, "accepted")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> मंज़ूर करें
                      </button>
                      <button
                        onClick={() => decideOrder(o.id, "rejected")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> मना करें
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Rate Update: Form + CSV */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch("/api/wholesaler/dashboard", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "upsert_rate",
                catalogItemId: rateForm.catalogItemId,
                packSize: rateForm.packSize,
                rate: Number(rateForm.rate),
              }),
            });
            if (res.ok) {
              flash("रेट अपडेट हो गया।");
              setRateForm((p) => ({ ...p, rate: "" }));
              await load();
            }
          }}
          className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3 text-xs"
        >
          <h2 className="font-bold text-sm flex items-center gap-1.5">
            <IndianRupee className="w-4 h-4 text-teal-600" /> रेट लिस्ट अपडेट (फ़ॉर्म)
          </h2>
          <select value={rateForm.catalogItemId} onChange={(e) => setRateForm({ ...rateForm, catalogItemId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2">
            {catalog.map((c) => <option key={c.id} value={c.id}>{c.nameHi} ({c.sizeValue} {c.sizeUnit})</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input value={rateForm.packSize} onChange={(e) => setRateForm({ ...rateForm, packSize: e.target.value })} placeholder="पैक साइज़ (जैसे 15L Tin)" className="rounded-xl border border-slate-300 px-3 py-2" required />
            <input type="number" value={rateForm.rate} onChange={(e) => setRateForm({ ...rateForm, rate: e.target.value })} placeholder="रेट ₹" className="rounded-xl border border-slate-300 px-3 py-2" required />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-2xl bg-teal-700 text-white font-bold cursor-pointer">
            रेट सेव करें
          </button>
        </form>

        <div className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3 text-xs">
          <h2 className="font-bold text-sm flex items-center gap-1.5">
            <Upload className="w-4 h-4 text-teal-600" /> रेट लिस्ट अपडेट (CSV)
          </h2>
          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={"barcode,item_name,pack_size,rate\n8906007281151,Fortune 15L Tin,15L Tin,1975"}
            className="w-full rounded-xl border border-slate-300 p-2.5 font-mono"
          />
          <button
            onClick={async () => {
              const res = await fetch("/api/wholesaler/dashboard", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "import_rates_csv", csvText }),
              });
              const d = (await res.json()) as { added?: number; updated?: number; error?: string };
              if (res.ok) {
                flash(`CSV रेट अपडेट: ${d.added} नए, ${d.updated} अपडेट।`);
                setCsvText("");
                await load();
              } else {
                flash(d.error || "CSV अपलोड विफल");
              }
            }}
            className="w-full py-2.5 rounded-2xl bg-slate-900 text-white font-bold cursor-pointer"
          >
            CSV रेट अपलोड करें
          </button>
        </div>
      </div>

      {/* Built-in GST Invoice (works without Marg ERP) */}
      <WholesalerGstInvoice
        sellerName={ws.name}
        sellerArea={ws.area}
        sellerPhone={ws.phone}
      />

      {/* My Rates Table */}
      <section className="bg-white rounded-3xl border border-line shadow-card p-4">
        <h2 className="font-bold text-sm mb-2">मेरे रेट (2 दिन से पुराने रेट तुलना में नहीं गिने जाते)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="py-2 pr-3">सामान</th>
                <th className="py-2 pr-3">पैक</th>
                <th className="py-2 pr-3">रेट</th>
                <th className="py-2 pr-3">तारीख</th>
                <th className="py-2">स्थिति</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rates.map((r) => (
                <tr key={r.id} className={!r.isFresh ? "opacity-50" : ""}>
                  <td className="py-2 pr-3 font-medium">{r.itemName}</td>
                  <td className="py-2 pr-3">{r.packSize}</td>
                  <td className="py-2 pr-3 font-bold">₹{r.rate}</td>
                  <td className="py-2 pr-3">{r.validOn}</td>
                  <td className="py-2">{r.isFresh ? "ताज़ा" : "पुराना (छुपा हुआ)"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
