"use client";

import { planStatusInfo } from "@/lib/plan-status";
import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Store,
  Package,
  IndianRupee,
  Megaphone,
  Sparkles,
  LogOut,
  Upload,
  CheckCircle2,
  XCircle,
  Merge,
  KeyRound,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { UP_DISTRICTS } from "@/data/up-districts";
import { CATEGORY_LIST, getCategoryConfig } from "@/config/categories";
import { DirectoryImportPanel } from "@/components/admin/DirectoryImportPanel";

interface OverviewData {
  role: string;
  featureFlags?: Record<string, boolean>;
  kpis: {
    totalShops: number;
    shopsUpdatedToday: number;
    stockAccuracyPct: number;
    confirmedChecks: number;
    totalChecks: number;
    repeatBuyers: number;
    wholesaleOrdersCount: number;
    catalogItemsCount: number;
    freshWholesaleRatesCount: number;
    staleHiddenRatesCount: number;
  };
  shops: Array<{
    id: string;
    name: string;
    ownerName: string;
    phone: string;
    area: string;
    category?: string;
    categoryId?: string;
    status: string;
    freshnessScore: number;
    onboardingChecklist: Record<string, boolean>;
    consentAt: string | null;
  }>;
  wholesalers: Array<{ id: string; name: string; phone: string; area: string; minOrder: number }>;
  wholesaleRates: Array<{
    id: string;
    itemName: string;
    wholesalerName: string;
    packSize: string;
    rate: number;
    validOn: string;
    source: string;
    approved: boolean;
    isFresh: boolean;
  }>;
  wholesaleOrders: Array<{
    id: string;
    shopName: string;
    wholesalerName: string;
    total: number;
    status: string;
    lines: Array<{ itemName: string; packSize: string; quantity: number; rate: number }>;
    createdAt: string;
  }>;
  adCampaigns: Array<{
    id: string;
    title: string;
    titleHi: string | null;
    sponsorName: string;
    placement: string;
    targetArea: string;
    impressions: number;
    clicks: number;
    active: boolean;
  }>;
  coupons: Array<{
    id: string;
    code: string;
    titleHi: string | null;
    title: string;
    discount: string;
    validTill: string;
    claims: number;
    redemptions: number;
  }>;
  couponReportByArea: Array<{ area: string; claims: number; redemptions: number }>;
  assistantConfig: { personaPrompt: string; defaultCheckinTime: string; updatedAt: string };
}

interface CatalogRow {
  id: string;
  barcode: string | null;
  brand: string;
  nameHi: string;
  nameEn: string;
  category: string;
  sizeValue: number;
  sizeUnit: string;
  mrp: number;
  aliases: string[];
}

export default function AdminPage() {
  const { t } = useI18n();
  const [auth, setAuth] = useState<{ checked: boolean; loggedIn: boolean; name?: string; role?: string }>({
    checked: false,
    loggedIn: false,
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<
    "dashboard" | "catalog" | "rates" | "campaigns" | "documents" | "queues" | "otpTest" | "passwordReset" | "persona"
  >("dashboard");

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      try {
        const saved = sessionStorage.getItem("dy_admin_tab");
        if (
          saved &&
          ["dashboard", "catalog", "rates", "campaigns", "documents", "queues", "otpTest", "passwordReset", "persona"].includes(saved)
        ) {
          setTab(saved as typeof tab);
        }
      } catch {
        // ignore storage errors
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const selectTab = (next: typeof tab) => {
    setTab(next);
    try {
      sessionStorage.setItem("dy_admin_tab", next);
    } catch {
      // ignore
    }
  };
  const [otpTestState, setOtpTestState] = useState<{
    enabled: boolean;
    provider: string;
    entries: Array<{ id: string; phone: string; purpose: string; otp: string; expiresAt: string; createdAt: string }>;
  }>({ enabled: false, provider: "mock", entries: [] });
  const [testOtpPhone, setTestOtpPhone] = useState("");
  const [testOtpRole, setTestOtpRole] = useState<"shopkeeper" | "wholesaler" | "buyer">("shopkeeper");
  const [pwResetForm, setPwResetForm] = useState<{
    targetType: "shopkeeper" | "wholesaler" | "buyer";
    email: string;
    tempPassword: string;
  }>({ targetType: "shopkeeper", email: "", tempPassword: "" });
  const [pwResetResult, setPwResetResult] = useState<{ tempPassword: string; targetEmail: string } | null>(null);
  const [pwResetAudit, setPwResetAudit] = useState<
    Array<{
      id: string;
      adminId: string;
      action: string;
      targetType: string;
      targetId: string;
      createdAt: string;
      meta?: Record<string, unknown>;
    }>
  >([]);
  const [data, setData] = useState<OverviewData | null>(null);
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [adminDocs, setAdminDocs] = useState<Array<{ id: string; shopName: string; title: string; docNumber: string; issuingAuthority: string; validTill: string | null; isPublic: boolean; isSensitivePrivate: boolean; verifiedAt: string | null; verifiedBy: string | null; fileUrl: string | null }>>([]);
  const [queues, setQueues] = useState<{
    wholesalerComplianceQueue?: Array<{
      id: string;
      name: string;
      phone: string;
      area: string;
      categories: string[];
      medicine: boolean;
      drugLicense20b: string | null;
      drugLicense21b: string | null;
      drugLicenseValidTill: string | null;
      gstin: string | null;
      licenceHolderName: string | null;
      pharmacistName: string | null;
      pharmacistRegNo: string | null;
      address: string | null;
      pincode: string | null;
      vendorPhotoUrl: string | null;
      licencePhotoUrl: string | null;
      missing: string[];
    }>;
    verificationQueue: Array<{ id: string; name: string; ownerName: string; area: string; category?: string; planStatus: string; verificationRejectionReason: string | null; documentsCount: number }>;
    paymentQueue: Array<{ id: string; shopName: string; amount: number; utr: string; status: string; createdAt: string }>;
    catalogQueue: Array<{ id: string; shopName: string; nameHi: string; brand: string; sizeValue: number; sizeUnit: string; status: string }>;
    allShops?: Array<{ id: string; name: string; ownerName: string; area: string; category?: string; planStatus: string; paidUntil: string | null }>;
    allWholesalers?: Array<{ id: string; name: string; phone: string; area: string; categories: string[]; delivers: boolean; complianceStatus?: string }>;
    trashShops?: Array<{ id: string; name: string; ownerName: string; area: string; category?: string; deletedAt: string; purgeAfter: string; daysLeft: number }>;
    trashWholesalers?: Array<{ id: string; name: string; phone: string; area: string; categories: string[]; deletedAt: string; purgeAfter: string; daysLeft: number }>;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const [supportTickets, setSupportTickets] = useState<
    Array<{
      id: string;
      name: string;
      phone: string;
      role: string;
      topic: string;
      message: string;
      status: string;
      createdAt: string;
    }>
  >([]);

  // Forms
  const [csvText, setCsvText] = useState("");
  const [newShop, setNewShop] = useState({
    name: "",
    ownerName: "",
    phone: "",
    category: "Kirana",
    area: "Lucknow",
    address: "",
    pincode: "226001",
    openingHours: "09:00-21:00",
    homeDelivery: true,
    deliveryRadiusKm: 2,
  });
  const [newRate, setNewRate] = useState({ wholesalerId: "ws_sharma", catalogItemId: "", packSize: "15L Tin", rate: 1990 });
  const [personaPrompt, setPersonaPrompt] = useState("");
  const [checkinTime, setCheckinTime] = useState("08:30");
  const [newCampaign, setNewCampaign] = useState({
    placement: "shop_banner",
    title: "",
    sponsorName: "",
    body: "",
    imageUrl: "",
    ctaUrl: "/shops",
    targetArea: "all",
  });
  const [newCoupon, setNewCoupon] = useState({
    code: "",
    titleHi: "",
    discount: "₹25 OFF",
    validTill: "2027-01-31",
    shopId: "shop_gupta",
  });

  const loadAll = useCallback(async () => {
    const [ovRes, catRes, docRes, qRes, otpRes, auditRes, supRes] = await Promise.all([
      fetch("/api/admin/overview", { cache: "no-store" }),
      fetch("/api/admin/catalog", { cache: "no-store" }),
      fetch("/api/admin/documents", { cache: "no-store" }),
      fetch("/api/admin/queues", { cache: "no-store" }),
      fetch("/api/admin/otp-test", { cache: "no-store" }),
      fetch("/api/admin/audit-logs", { cache: "no-store" }),
      fetch("/api/support", { cache: "no-store" }),
    ]);
    if (supRes.ok) {
      const sp = (await supRes.json()) as { tickets?: typeof supportTickets };
      setSupportTickets(sp.tickets || []);
    }
    if (otpRes.ok) {
      setOtpTestState((await otpRes.json()) as typeof otpTestState);
    } else {
      setOtpTestState({ enabled: false, provider: "disabled", entries: [] });
    }
    if (auditRes.ok) {
      const p = (await auditRes.json()) as { auditLogs?: typeof pwResetAudit };
      setPwResetAudit(p.auditLogs || []);
    }
    if (qRes.ok) {
      setQueues((await qRes.json()) as typeof queues);
    }
    if (docRes.ok) {
      const dd = (await docRes.json()) as { documents: typeof adminDocs };
      setAdminDocs(dd.documents || []);
    }
    if (ovRes.ok) {
      const ov = (await ovRes.json()) as OverviewData;
      setData(ov);
      setPersonaPrompt(ov.assistantConfig.personaPrompt);
      setCheckinTime(ov.assistantConfig.defaultCheckinTime);
    } else {
      setNotice("डैशबोर्ड डेटा लोड नहीं हो सका — कृपया पेज रीफ़्रेश करें।");
    }
    if (catRes.ok) {
      const c = (await catRes.json()) as { items: CatalogRow[] };
      setCatalog(c.items);
      if (c.items.length > 0) {
        setNewRate((prev) => (prev.catalogItemId ? prev : { ...prev, catalogItemId: c.items[0].id }));
      }
    }
  }, []);

  useEffect(() => {
    fetch("/api/admin/login")
      .then((r) => r.json())
      .then((d: { authenticated: boolean; user?: { name: string; role: string } }) => {
        setAuth({ checked: true, loggedIn: d.authenticated, name: d.user?.name, role: d.user?.role });
        if (d.authenticated) loadAll();
      })
      .catch(() => setAuth({ checked: true, loggedIn: false }));
  }, [loadAll]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const d = (await res.json()) as { error?: string; user?: { name: string; role: string } };
    if (!res.ok) {
      setLoginError(d.error || "Login failed");
      return;
    }
    setAuth({ checked: true, loggedIn: true, name: d.user?.name, role: d.user?.role });
    await loadAll();
  };

  const handleLogout = async () => {
    await fetch("/api/admin/login", { method: "DELETE" });
    setAuth({ checked: true, loggedIn: false });
    setData(null);
  };

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 4000);
  };

  // Queue actions report failures instead of silently reloading, so a shop never
  // seems to "vanish" when the server refused the change.
  const queueAction = async (body: Record<string, unknown>, okMsg?: string) => {
    const r = await fetch("/api/admin/queues", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (!r || !r.ok) {
      const e = r ? ((await r.json().catch(() => ({}))) as { error?: string }) : {};
      flash(`काम नहीं हुआ: ${e.error || "नेटवर्क या सर्वर की गड़बड़"}। दोबारा कोशिश करें।`);
    } else if (okMsg) {
      flash(okMsg);
    }
    await loadAll();
  };

  if (!auth.checked) {
    return <div className="p-8 text-center text-slate-500">{t("लोड हो रहा है...", "Loading...")}</div>;
  }

  if (!auth.loggedIn) {
    return (
      <div className="max-w-md mx-auto mt-8 bg-white rounded-2xl border border-teal-100 shadow-sm p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <ShieldCheck className="w-6 h-6 text-teal-600" />
          <h1 className="text-xl font-bold">{t("एडमिन पैनल लॉगिन", "Admin Panel Login")}</h1>
        </div>
        <form onSubmit={handleLogin} className="space-y-3">
          <div>
            <label className="text-xs font-medium text-slate-600 block mb-1">{t("ईमेल", "Email")}</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600 block mb-1">{t("पासवर्ड", "Password")}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          {loginError && <p className="text-xs text-red-600 font-medium">{loginError}</p>}
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm cursor-pointer"
          >
            {t("लॉगिन करें", "Sign In")}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-teal-100 p-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            MediList — {t("एडमिन और ऑप्स पैनल", "Admin & Ops")}
          </h1>
          <p className="text-xs text-slate-500">
            {auth.name} • <span className="uppercase font-semibold text-teal-700">{auth.role}</span>
          </p>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> {t("लॉगआउट", "Logout")}
        </button>
      </div>

      {notice && (
        <div className="bg-teal-50 border border-teal-200 text-teal-900 text-xs font-medium px-4 py-2.5 rounded-xl">
          {notice}
        </div>
      )}

      <Link
        href="/admin/controls"
        className="flex items-center justify-between gap-2 bg-teal-50 border border-teal-200 text-teal-950 rounded-xl px-4 py-3 text-sm font-semibold"
      >
        <span>{t("कंट्रोल पैनल: कैटेगरी, प्लान-दाम, पेमेंट, मॉड्यूल, फ़्लैग, मॉडरेशन", "Control panel")}</span>
        <span aria-hidden>→</span>
      </Link>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          { id: "dashboard", icon: Store, label: t("डैशबोर्ड व दुकानें", "Dashboard & Shops") },
          { id: "catalog", icon: Package, label: t("कैटलॉग / CSV", "Catalog / CSV") },
          { id: "rates", icon: IndianRupee, label: t("थोक रेट व ऑर्डर", "Rates & Orders") },
          { id: "campaigns", icon: Megaphone, label: t("कूपन व विज्ञापन", "Coupons & Ads") },
          { id: "documents", icon: ShieldCheck, label: t("दस्तावेज़ सत्यापन", "Verify Docs") },
          {
            id: "queues",
            icon: Store,
            label: `${t("सत्यापन / भुगतान", "Verify & Pay")}${queues?.verificationQueue?.length ? ` (${queues.verificationQueue.length})` : ""}`,
          },
          ...(otpTestState.enabled
            ? [{ id: "otpTest", icon: KeyRound, label: t("OTP टेस्ट", "OTP Test") }]
            : []),
          { id: "passwordReset", icon: KeyRound, label: t("पासवर्ड रीसेट", "Password Reset") },
          { id: "persona", icon: Sparkles, label: t("सहायक व्यक्तित्व", "Persona Prompt") },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => selectTab(item.id as typeof tab)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? "bg-teal-600 text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-teal-50"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Dashboard & Shops */}
      {tab === "dashboard" && data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard label={t("आज अपडेट हुई दुकानें", "Shops Updated Today")} value={`${data.kpis.shopsUpdatedToday} / ${data.kpis.totalShops}`} />
            <KpiCard label={t("फ़ील्ड चेक सटीकता", "Field Check Accuracy")} value={`${data.kpis.stockAccuracyPct}%`} sub={`${data.kpis.confirmedChecks}/${data.kpis.totalChecks} सही`} />
            <KpiCard label={t("दोहराए गए ग्राहक", "Repeat Buyers")} value={String(data.kpis.repeatBuyers)} />
            <KpiCard label={t("थोक ऑर्डर", "Wholesale Orders")} value={String(data.kpis.wholesaleOrdersCount)} sub={`${data.kpis.staleHiddenRatesCount} पुराने रेट छुपे`} />
          </div>

          {data.featureFlags && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <h2 className="font-bold text-sm text-slate-900">फ़ीचर फ़्लैग्स (Feature Flags — Env)</h2>
              <div className="flex flex-wrap gap-2">
                {Object.entries(data.featureFlags).map(([flag, enabled]) => (
                  <span
                    key={flag}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      enabled ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {flag}: {enabled ? "ON" : "OFF"}
                  </span>
                ))}
              </div>
              {data.featureFlags.FEATURE_HEALTH_APPOINTMENTS && !data.featureFlags.FEATURE_DOCTOR_DIRECTORY && (
                <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  ⚠️ चेतावनी: FEATURE_HEALTH_APPOINTMENTS चालू है लेकिन FEATURE_DOCTOR_DIRECTORY बंद है — डॉक्टर अपॉइंटमेंट तब तक काम नहीं करेंगे जब तक दोनों चालू न हों।
                </p>
              )}
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <h2 className="font-bold text-sm mb-3">{t("दुकानें, ऑनबोर्डिंग चेकलिस्ट और ताज़गी स्कोर", "Shops, Onboarding & Freshness Score")}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 pr-3">{t("दुकान", "Shop")}</th>
                    <th className="py-2 pr-3">{t("इलाका", "Area")}</th>
                    <th className="py-2 pr-3">{t("ताज़गी स्कोर", "Freshness")}</th>
                    <th className="py-2 pr-3">{t("स्थिति", "Status")}</th>
                    <th className="py-2">{t("ऑनबोर्डिंग चेकलिस्ट", "Checklist")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.shops.map((shop) => (
                    <tr key={shop.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{shop.name}</div>
                        <div className="text-slate-500">{shop.ownerName} • {shop.phone}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <select
                            aria-label="कैटेगरी बदलें"
                            value={shop.categoryId || "other"}
                            onChange={async (e) => {
                              await fetch("/api/admin/shops", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  action: "update_category",
                                  shopId: shop.id,
                                  categoryId: e.target.value,
                                }),
                              });
                              await loadAll();
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium"
                          >
                            {CATEGORY_LIST.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.emoji} {c.labelHi}
                              </option>
                            ))}
                          </select>
                          <span className="text-[10px] text-slate-500">
                            बैज सत्यापन: {getCategoryConfig(shop.categoryId || shop.category, shop.name).compliance.verifiedBadges.join(", ") || "—"}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">{shop.area}</td>
                      <td className="py-2.5 pr-3">
                        <span className={`px-2 py-0.5 rounded-full font-bold ${
                          shop.freshnessScore >= 75 ? "bg-emerald-100 text-emerald-800" : shop.freshnessScore >= 45 ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"
                        }`}>
                          {shop.freshnessScore}/100
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 uppercase font-medium text-slate-600">{shop.status}</td>
                      <td className="py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {Object.entries(shop.onboardingChecklist).map(([k, v]) => (
                            <button
                              key={k}
                              onClick={async () => {
                                await fetch("/api/admin/shops", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ action: "toggle_checklist", shopId: shop.id, key: k }),
                                });
                                await loadAll();
                              }}
                              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                                v ? "bg-teal-100 text-teal-800" : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              {v ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                              {k}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Add New Shop (Field Agent Onboarding) */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch("/api/admin/shops", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(newShop),
              });
              if (res.ok) {
                flash(t("नई दुकान जोड़ दी गई और WhatsApp स्वागत संदेश भेज दिया गया!", "Shop created & Hindi welcome WhatsApp sent!"));
                setNewShop({
                  name: "",
                  ownerName: "",
                  phone: "",
                  category: "Kirana",
                  area: "Lucknow",
                  address: "",
                  pincode: "226001",
                  openingHours: "09:00-21:00",
                  homeDelivery: true,
                  deliveryRadiusKm: 2,
                });
                await loadAll();
              }
            }}
            className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
          >
            <h3 className="font-bold text-sm">{t("नई दुकान / सेवा जोड़ें (ऑटो WhatsApp सहमति संदेश)", "Add New Shop / Business (Auto WhatsApp Consent)")}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <input placeholder={t("दुकान / व्यापार का नाम", "Business Name")} value={newShop.name} onChange={(e) => setNewShop({ ...newShop, name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" required />
              <input placeholder={t("मालिक / संचालक का नाम", "Owner Name")} value={newShop.ownerName} onChange={(e) => setNewShop({ ...newShop, ownerName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" required />
              <input placeholder={t("WhatsApp नंबर (9198...)", "WhatsApp Phone")} value={newShop.phone} onChange={(e) => setNewShop({ ...newShop, phone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" required />
              <select
                aria-label="Category"
                value={newShop.category}
                onChange={(e) => setNewShop({ ...newShop, category: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="Kirana">🛒 किराना स्टोर</option>
                <option value="Supermarket">🏬 सुपरमार्केट</option>
                <option value="Medical">💊 मेडिकल / फ़ार्मेसी</option>
                <option value="Hospital">🏥 अस्पताल / क्लिनिक</option>
                <option value="Ambulance">🚑 एम्बुलेंस</option>
                <option value="Petrol Pump / CNG">⛽ पेट्रोल पंप / CNG</option>
                <option value="Restaurant">🍛 रेस्टोरेंट / ढाबा</option>
                <option value="Dairy">🥛 डेयरी / बेकरी</option>
                <option value="Fruits & Veg">🥬 सब्ज़ी / फल</option>
                <option value="Jewellery">💎 ज्वैलरी</option>
                <option value="Garments">👕 कपड़े / फ़ैशन</option>
                <option value="Hardware">🔧 हार्डवेयर / इलेक्ट्रॉनिक्स</option>
                <option value="School">🏫 स्कूल</option>
                <option value="Coaching">🎓 कॉलेज / कोचिंग</option>
                <option value="Gym">🏋️ जिम / फ़िटनेस</option>
                <option value="Salon">💇 सैलून</option>
                <option value="Mandir">🛕 मंदिर</option>
                <option value="Electrician">⚡ लोकल सर्विस / कारीगर</option>
                <option value="Other">📦 अन्य</option>
              </select>
              <input placeholder={t("पता", "Address")} value={newShop.address} onChange={(e) => setNewShop({ ...newShop, address: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" required />
              <select
                aria-label="UP District"
                value={UP_DISTRICTS.find((d) => d.nameEn === newShop.area)?.slug || ""}
                onChange={(e) => {
                  const dist = UP_DISTRICTS.find((d) => d.slug === e.target.value);
                  if (dist) setNewShop({ ...newShop, area: dist.nameEn, pincode: dist.pincode });
                }}
                className="rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="">{t("उ.प्र. ज़िला चुनें (75 ज़िले)", "Select UP District (75)")}</option>
                {UP_DISTRICTS.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.nameHi} ({d.nameEn}) — {d.pincode}
                  </option>
                ))}
              </select>
              <input placeholder={t("पिनकोड", "Pincode")} value={newShop.pincode} onChange={(e) => setNewShop({ ...newShop, pincode: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <div className="flex items-center gap-1.5">
                <input
                  placeholder="09:00-21:00"
                  value={newShop.openingHours}
                  onChange={(e) => setNewShop({ ...newShop, openingHours: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2"
                />
                <button
                  type="button"
                  onClick={() =>
                    setNewShop({
                      ...newShop,
                      openingHours: newShop.openingHours === "00:00-23:59" ? "09:00-21:00" : "00:00-23:59",
                    })
                  }
                  className={`px-2.5 py-2 rounded-lg font-bold border cursor-pointer shrink-0 ${
                    newShop.openingHours === "00:00-23:59"
                      ? "bg-[#0FA67A] text-white border-[#0FA67A]"
                      : "bg-slate-50 text-slate-700 border-slate-300"
                  }`}
                >
                  24/7
                </button>
              </div>
              <label className="flex items-center gap-2 px-2 py-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={newShop.homeDelivery}
                  onChange={(e) => setNewShop({ ...newShop, homeDelivery: e.target.checked })}
                />
                <span>{t("होम डिलीवरी उपलब्ध", "Home Delivery")}</span>
              </label>
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer">
              {t("दुकान बनाएँ और स्वागत संदेश भेजें", "Create Shop & Send Welcome")}
            </button>
          </form>

          <DirectoryImportPanel onImported={loadAll} t={t} />
        </div>
      )}

      {/* TAB 2: Catalog & CSV Import */}
      {tab === "catalog" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-sm">{t("CSV से कैटलॉग इम्पोर्ट करें", "Import Catalog from CSV")}</h2>
              <button
                onClick={async () => {
                  const res = await fetch("/api/admin/catalog", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "merge_duplicates" }),
                  });
                  const d = (await res.json()) as { mergedCount?: number };
                  flash(t(`${d.mergedCount || 0} डुप्लिकेट आइटम मर्ज हुए।`, `Merged ${d.mergedCount || 0} duplicate items.`));
                  await loadAll();
                }}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 font-semibold cursor-pointer"
              >
                <Merge className="w-3.5 h-3.5" /> {t("बारकोड डुप्लिकेट मर्ज करें", "Merge Duplicates by Barcode")}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3">
              <label className="font-semibold text-slate-700">
                {t("CSV फ़ाइल चुनें (.csv):", "Upload CSV File (.csv):")}
              </label>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const text = await file.text();
                  setCsvText(text);
                  flash(t(`फ़ाइल लोड हुई: ${file.name} — अब "CSV इम्पोर्ट करें" दबाएँ।`, `Loaded ${file.name} — click Run CSV Import.`));
                }}
                className="text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#0A5A72] file:text-white file:font-semibold cursor-pointer"
              />
            </div>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="barcode,brand,name_hi,name_en,category,size_value,size_unit,mrp,image_url,is_loose,aliases"
              className="w-full rounded-xl border border-slate-300 p-2.5 text-xs font-mono"
            />
            <button
              type="button"
              onClick={async () => {
                if (!csvText.trim()) {
                  flash(t("पहले CSV फ़ाइल अपलोड करें या नीचे टेक्स्ट पेस्ट करें।", "Please upload a .csv file or paste CSV rows first."));
                  return;
                }
                const res = await fetch("/api/admin/catalog/import", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ csvText }),
                });
                const d = (await res.json()) as { added?: number; updated?: number; error?: string };
                if (res.ok) {
                  flash(`CSV इम्पोर्ट सफल: ${d.added} नए, ${d.updated} अपडेट।`);
                  setCsvText("");
                  await loadAll();
                } else {
                  flash(d.error || "Import failed");
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> {t("CSV इम्पोर्ट करें", "Run CSV Import")}
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <h3 className="font-bold text-sm mb-3">
              {t(`कैटलॉग सूची (${catalog.length} आइटम)`, `Catalog Items (${catalog.length})`)}
            </h3>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="sticky top-0 bg-white border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">{t("नाम", "Name")}</th>
                    <th className="py-2 pr-3">{t("साइज़ / MRP", "Size / MRP")}</th>
                    <th className="py-2 pr-3">{t("बारकोड", "Barcode")}</th>
                    <th className="py-2">{t("उपनाम (Aliases)", "Aliases")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {catalog.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 pr-3">
                        <div className="font-semibold">{c.nameHi}</div>
                        <div className="text-slate-500">{c.nameEn}</div>
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {c.sizeValue}{c.sizeUnit} • ₹{c.mrp}
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px]">{c.barcode || "खुला"}</td>
                      <td className="py-2 text-slate-600">{c.aliases.slice(0, 6).join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Wholesale Rates & Orders */}
      {tab === "rates" && data && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch("/api/admin/rates", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...newRate, rate: Number(newRate.rate) }),
              });
              if (res.ok) {
                flash(t("नया थोक रेट जोड़ा गया।", "Wholesale rate saved."));
                await loadAll();
              }
            }}
            className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
          >
            <h2 className="font-bold text-sm">{t("ऑप्स: नया थोक रेट दर्ज करें", "Ops: Add Wholesale Rate")}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
              <select value={newRate.wholesalerId} onChange={(e) => setNewRate({ ...newRate, wholesalerId: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
                {data.wholesalers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
              <select value={newRate.catalogItemId} onChange={(e) => setNewRate({ ...newRate, catalogItemId: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
                {catalog.map((c) => <option key={c.id} value={c.id}>{c.nameHi} ({c.sizeValue}{c.sizeUnit})</option>)}
              </select>
              <input value={newRate.packSize} onChange={(e) => setNewRate({ ...newRate, packSize: e.target.value })} placeholder="Pack Size (e.g. 15L Tin)" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" value={newRate.rate} onChange={(e) => setNewRate({ ...newRate, rate: Number(e.target.value) })} placeholder="Rate ₹" className="rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold cursor-pointer">
              {t("रेट सेव करें", "Save Rate")}
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <h3 className="font-bold text-sm mb-2">{t("थोक रेट मॉडरेशन (2 दिन से पुराने रेट अपने-आप छुपते हैं)", "Rate Moderation (>2 days stale hidden)")}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">{t("सामान", "Item")}</th>
                    <th className="py-2 pr-3">{t("थोक व्यापारी", "Wholesaler")}</th>
                    <th className="py-2 pr-3">{t("रेट", "Rate")}</th>
                    <th className="py-2 pr-3">{t("तारीख", "Valid On")}</th>
                    <th className="py-2">{t("स्थिति", "Status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.wholesaleRates.map((r) => (
                    <tr key={r.id} className={!r.isFresh ? "opacity-55 bg-slate-50" : ""}>
                      <td className="py-2 pr-3 font-medium">{r.itemName} ({r.packSize})</td>
                      <td className="py-2 pr-3">{r.wholesalerName}</td>
                      <td className="py-2 pr-3 font-bold">₹{r.rate}</td>
                      <td className="py-2 pr-3">{r.validOn} ({r.source})</td>
                      <td className="py-2">
                        {!r.isFresh ? (
                          <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-semibold">पुराना (छुपा हुआ)</span>
                        ) : (
                          <button
                            onClick={async () => {
                              await fetch("/api/admin/rates", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ action: "toggle_approve", rateId: r.id }),
                              });
                              await loadAll();
                            }}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
                              r.approved ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"
                            }`}
                          >
                            {r.approved ? "सक्रिय (दिख रहा है)" : "छुपा हुआ"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <h3 className="font-bold text-sm mb-2">{t("थोक ऑर्डर", "Wholesale Orders")}</h3>
            {data.wholesaleOrders.length === 0 ? (
              <p className="text-xs text-slate-500">{t("अभी कोई थोक ऑर्डर नहीं आया। Assistant पेज से ऑर्डर टेस्ट करें।", "No wholesale orders yet.")}</p>
            ) : (
              <div className="space-y-2">
                {data.wholesaleOrders.map((o) => (
                  <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 text-xs">
                    <div>
                      <div className="font-bold">{o.shopName} → {o.wholesalerName}</div>
                      <div className="text-slate-600">{o.lines.map((l) => `${l.itemName} × ${l.quantity} (₹${l.rate})`).join(", ")}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-teal-800">₹{o.total}</span>
                      <select
                        value={o.status}
                        onChange={async (e) => {
                          await fetch("/api/admin/rates", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "update_order_status", orderId: o.id, status: e.target.value }),
                          });
                          await loadAll();
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1"
                      >
                        <option value="sent">sent</option>
                        <option value="accepted">accepted</option>
                        <option value="delivered">delivered</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Coupons & Ad Campaigns */}
      {tab === "campaigns" && data && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <h2 className="font-bold text-sm">{t("विज्ञापन अभियान रिपोर्ट (Impressions / Clicks)", "Ad Campaign Report")}</h2>
              {data.adCampaigns.map((ad) => (
                <div key={ad.id} className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 text-xs flex justify-between gap-2 items-center">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {(ad as { imageUrl?: string | null }).imageUrl && (
                      <img
                        src={(ad as { imageUrl?: string | null }).imageUrl || ""}
                        alt={ad.titleHi || ad.title}
                        className="w-12 h-12 rounded-lg object-cover border border-amber-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="font-bold truncate">{ad.titleHi || ad.title}</div>
                      <div className="text-slate-600 truncate">{ad.sponsorName} • {ad.placement} • {ad.targetArea}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold">{ad.impressions} imp</div>
                    <div className="text-teal-700 font-semibold">{ad.clicks} clicks</div>
                  </div>
                </div>
              ))}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await fetch("/api/admin/campaigns", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ kind: "campaign", ...newCampaign }),
                  });
                  flash("नया विज्ञापन / प्रमोशन कार्ड जोड़ा गया।");
                  setNewCampaign({ placement: "shop_banner", title: "", sponsorName: "", body: "", imageUrl: "", ctaUrl: "/shops", targetArea: "all" });
                  await loadAll();
                }}
                className="pt-2 space-y-2 text-xs"
              >
                <div className="font-semibold">{t("नया अभियान / प्रमोशन कार्ड जोड़ें", "New Campaign / Promo Card")}</div>
                <select
                  value={newCampaign.placement}
                  onChange={(e) => setNewCampaign({ ...newCampaign, placement: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                >
                  <option value="shop_banner">दुकान / होलसेलर पेज प्रमोशन कार्ड</option>
                  <option value="home_banner">होम पेज बैनर</option>
                  <option value="search_results">खोज (Search) पेज बैनर</option>
                </select>
                <input placeholder="शीर्षक / Title" value={newCampaign.title} onChange={(e) => setNewCampaign({ ...newCampaign, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-1.5" required />
                <input placeholder="प्रायोजक (Sponsor Name)" value={newCampaign.sponsorName} onChange={(e) => setNewCampaign({ ...newCampaign, sponsorName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-1.5" required />
                <input placeholder="विवरण (Body)" value={newCampaign.body} onChange={(e) => setNewCampaign({ ...newCampaign, body: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-1.5" required />
                <div className="space-y-1.5 rounded-lg border border-slate-200 p-2 bg-slate-50">
                  <div className="font-medium text-slate-700">प्रमोशन इमेज (URL डालें या फ़ोटो अपलोड करें)</div>
                  <input
                    placeholder="https://... (इमेज लिंक)"
                    value={newCampaign.imageUrl}
                    onChange={(e) => setNewCampaign({ ...newCampaign, imageUrl: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                  />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 900 * 1024) {
                        flash("इमेज 900 KB से छोटी चुनें।");
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === "string") {
                          setNewCampaign((prev) => ({ ...prev, imageUrl: reader.result as string }));
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="block w-full text-[11px] text-slate-600"
                  />
                  {newCampaign.imageUrl && (
                    <img src={newCampaign.imageUrl} alt="Preview" className="w-full max-h-32 object-cover rounded-lg border border-slate-200" />
                  )}
                </div>
                <input placeholder="लिंक URL (जैसे /shops)" value={newCampaign.ctaUrl} onChange={(e) => setNewCampaign({ ...newCampaign, ctaUrl: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-1.5" />
                <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer">Add Campaign</button>
              </form>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <h2 className="font-bold text-sm">{t("इलाके के हिसाब से कूपन रिपोर्ट", "Coupon Claims & Redemptions by Area")}</h2>
              {data.couponReportByArea.map((row) => (
                <div key={row.area} className="flex justify-between p-2.5 rounded-xl border border-slate-200 text-xs">
                  <span className="font-semibold">{row.area}</span>
                  <span>{row.claims} claims • <b className="text-teal-700">{row.redemptions} redeemed</b></span>
                </div>
              ))}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await fetch("/api/admin/campaigns", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ kind: "coupon", ...newCoupon, title: newCoupon.titleHi }),
                  });
                  flash("नया कूपन बन गया।");
                  setNewCoupon({ code: "", titleHi: "", discount: "₹25 OFF", validTill: "2027-01-31", shopId: "shop_gupta" });
                  await loadAll();
                }}
                className="pt-2 space-y-2 text-xs"
              >
                <div className="font-semibold">{t("नया कूपन बनाएँ", "Create Coupon")}</div>
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="CODE (e.g. DIWALI25)" value={newCoupon.code} onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-1.5" required />
                  <input placeholder="Discount (₹25 OFF)" value={newCoupon.discount} onChange={(e) => setNewCoupon({ ...newCoupon, discount: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-1.5" required />
                </div>
                <input placeholder="शीर्षक (हिंदी)" value={newCoupon.titleHi} onChange={(e) => setNewCoupon({ ...newCoupon, titleHi: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-1.5" required />
                <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-teal-700 text-white font-semibold cursor-pointer">Add Coupon</button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4b: Document Verification */}
      {tab === "documents" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h2 className="font-bold text-sm">
            {t("दुकान दस्तावेज़ सत्यापन (सत्यापित केवल एडमिन जाँच के बाद दिखता है)", "Shop Document Verification")}
          </h2>
          {adminDocs.length === 0 ? (
            <p className="text-xs text-slate-500">कोई दस्तावेज़ नहीं मिला।</p>
          ) : (
            <div className="space-y-2">
              {adminDocs.map((doc) => (
                <div key={doc.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">
                      {doc.shopName} — {doc.title}
                    </div>
                    <div className="text-slate-600 font-mono text-[11px]">
                      {doc.docNumber} • {doc.issuingAuthority} {doc.validTill ? `• वैधता: ${doc.validTill}` : ""}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {doc.isSensitivePrivate ? "निजी ID (पब्लिक में ब्लॉक)" : doc.isPublic ? "पब्लिक" : "निजी"}
                      {doc.fileUrl && (
                        <a href={doc.fileUrl} target="_blank" rel="noreferrer" className="ml-2 text-teal-700 underline">
                          फ़ाइल देखें
                        </a>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/admin/documents", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ docId: doc.id, verified: !doc.verifiedAt }),
                      });
                      await loadAll();
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                      doc.verifiedAt ? "bg-emerald-100 text-emerald-800" : "bg-teal-600 text-white"
                    }`}
                  >
                    {doc.verifiedAt ? "सत्यापित ✓ (हटाएँ)" : "सत्यापित करें"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4c: Verification, Payment & Catalog Review Queues */}
      {tab === "queues" && !queues && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-500">
          सत्यापन सूची लोड नहीं हो सकी — कृपया पेज रीफ़्रेश करें या दोबारा लॉगिन करें।
        </div>
      )}
      {tab === "queues" && queues && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <h2 className="font-bold text-sm">होलसेलर लाइसेंस जाँच (20B/21B, GSTIN, फ़ोटो)</h2>
            {(queues.wholesalerComplianceQueue || []).length === 0 ? (
              <p className="text-xs text-slate-500">कोई होलसेलर जाँच के लिए लंबित नहीं।</p>
            ) : (
              (queues.wholesalerComplianceQueue || []).map((w) => (
                <div key={w.id} className="p-3 rounded-xl border border-slate-200 space-y-2 text-xs">
                  <div className="font-bold">
                    {w.name} • {w.area} • {w.phone}
                  </div>
                  <div className="grid sm:grid-cols-2 gap-x-4 gap-y-0.5 text-slate-700">
                    <div>लाइसेंस होल्डर: <b>{w.licenceHolderName || "—"}</b></div>
                    <div>GSTIN: <b className="font-mono">{w.gstin || "—"}</b></div>
                    <div>Form 20B: <b className="font-mono">{w.drugLicense20b || "—"}</b></div>
                    <div>Form 21B: <b className="font-mono">{w.drugLicense21b || "—"}</b></div>
                    <div>लाइसेंस वैध: <b>{w.drugLicenseValidTill || "—"}</b></div>
                    <div>फ़ार्मासिस्ट: <b>{w.pharmacistName || "—"}</b>{w.pharmacistRegNo ? ` (${w.pharmacistRegNo})` : ""}</div>
                    <div className="sm:col-span-2">पता: {w.address || "—"} {w.pincode || ""}</div>
                  </div>
                  <div className="flex gap-3">
                    {w.vendorPhotoUrl && (
                      <a href={w.vendorPhotoUrl} target="_blank" rel="noreferrer" className="block">
                        <img src={w.vendorPhotoUrl} alt="विक्रेता" className="w-20 h-20 object-cover rounded-lg border" />
                        <span className="text-[10px] text-slate-500">विक्रेता</span>
                      </a>
                    )}
                    {w.licencePhotoUrl && (
                      <a href={w.licencePhotoUrl} target="_blank" rel="noreferrer" className="block">
                        <img src={w.licencePhotoUrl} alt="लाइसेंस" className="w-20 h-20 object-cover rounded-lg border" />
                        <span className="text-[10px] text-slate-500">लाइसेंस</span>
                      </a>
                    )}
                  </div>
                  {w.missing.length > 0 && (
                    <p className="text-amber-700">अभी बाकी: {w.missing.join(", ")}</p>
                  )}
                  <p className="text-slate-500">
                    लाइसेंस नंबर राज्य ड्रग विभाग की सूची या लाइसेंस की फ़ोटो से मिलाकर ही सत्यापित करें।
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await queueAction(
                          { action: "review_wholesaler_compliance", wholesalerId: w.id, decision: "approve" },
                          `${w.name} का लाइसेंस सत्यापित — अब पब्लिक पेज पर "सत्यापित" दिखेगा।`
                        );
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      सत्यापित करें
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const reason = window.prompt("लौटाने का कारण (होलसेलर को दिखेगा):", "लाइसेंस फ़ोटो साफ़ नहीं है।");
                        if (reason === null) return;
                        await queueAction(
                          { action: "review_wholesaler_compliance", wholesalerId: w.id, decision: "reject", reason },
                          `${w.name} को सुधार के लिए लौटाया गया।`
                        );
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 font-bold cursor-pointer"
                    >
                      लौटाएँ
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <h2 className="font-bold text-sm">दुकान सत्यापन क्यू (पहले सत्यापन, फिर ₹99 भुगतान)</h2>
            {queues.verificationQueue.length === 0 ? (
              <p className="text-xs text-slate-500">कोई दुकान जाँच के लिए लंबित नहीं।</p>
            ) : (
              queues.verificationQueue.map((s) => (
                <div key={s.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold">{s.name} ({s.ownerName})</div>
                    <div className="text-slate-500">{s.category ? `${s.category} • ` : ""}{s.area} • {s.documentsCount} दस्तावेज़ • <b>{planStatusInfo(s.planStatus).labelHi}</b></div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={async () => {
                        await queueAction({ action: "verify_shop", shopId: s.id, decision: "approve" }, "दुकान सत्यापित — अब दुकानदार को ₹99 UPI भुगतान दिखेगा।");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      मंज़ूर करें
                    </button>
                    <button
                      onClick={async () => {
                        await queueAction({ action: "activate_shop", shopId: s.id, decision: "approve" }, "दुकान तुरंत पब्लिक साइट पर लाइव कर दी गई!");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0A5A72] text-white font-bold cursor-pointer"
                    >
                      सीधे लाइव करें
                    </button>
                    <button
                      onClick={async () => {
                        const reason = window.prompt("रद्द करने का कारण:") || "दस्तावेज़ अपूर्ण";
                        await queueAction({ action: "verify_shop", shopId: s.id, decision: "reject", reason });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                    >
                      रद्द करें
                    </button>
                    <button
                      onClick={async () => {
                        if (!window.confirm(`क्या आप "${s.name}" को 30 दिन के ट्रैश में भेजना चाहते हैं?`)) return;
                        await queueAction({ action: "delete_shop", shopId: s.id, decision: "reject" }, `${s.name} को 30 दिन के ट्रैश में भेज दिया गया।`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-700 text-white font-bold cursor-pointer"
                    >
                      🗑️ ट्रैश
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <h2 className="font-bold text-sm">सभी दुकानें ({queues.allShops?.length || 0})</h2>
            {(queues.allShops || []).map((s) => (
              <div key={s.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold">{s.name} ({s.ownerName})</div>
                  <div className="text-slate-500">{s.category ? `${s.category} • ` : ""}{s.area} • स्थिति: <b>{planStatusInfo(s.planStatus).labelHi}</b> {s.paidUntil ? `• वैध: ${s.paidUntil}` : ""}</div>
                </div>
                <div className="flex gap-2">
                  {s.planStatus !== "active" ? (
                    <button
                      onClick={async () => {
                        await queueAction({ action: "activate_shop", shopId: s.id, decision: "approve" }, `${s.name} अब पब्लिक साइट पर लाइव है!`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      लाइव करें
                    </button>
                  ) : (
                    <button
                      onClick={async () => {
                        await queueAction({ action: "activate_shop", shopId: s.id, decision: "reject" }, `${s.name} को रोका गया।`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
                    >
                      रोकें
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      if (!window.confirm(`क्या आप "${s.name}" को 30 दिन के ट्रैश में भेजना चाहते हैं?`)) return;
                      await queueAction({ action: "delete_shop", shopId: s.id, decision: "reject" }, `${s.name} को 30 दिन के ट्रैश में भेज दिया गया।`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
                  >
                    🗑️ ट्रैश
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <h2 className="font-bold text-sm">सभी होलसेलर ({queues.allWholesalers?.length || 0})</h2>
            {(queues.allWholesalers || []).length === 0 ? (
              <p className="text-xs text-slate-500">कोई होलसेलर रजिस्टर्ड नहीं है।</p>
            ) : (
              (queues.allWholesalers || []).map((w) => (
                <div key={w.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      <span>{w.name}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        w.complianceStatus === "verified"
                          ? "bg-emerald-100 text-emerald-800"
                          : w.complianceStatus === "submitted"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-600"
                      }`}>
                        {w.complianceStatus === "verified"
                          ? "सत्यापित"
                          : w.complianceStatus === "submitted"
                            ? "जाँच लंबित"
                            : "दस्तावेज़ सबमिट बाकी"}
                      </span>
                    </div>
                    <div className="text-slate-500">{(w.categories || []).join(", ") || "Wholesaler"} • {w.area} • {w.phone}</div>
                  </div>
                  <button
                    onClick={async () => {
                      if (!window.confirm(`क्या आप होलसेलर "${w.name}" को 30 दिन के ट्रैश में भेजना चाहते हैं?`)) return;
                      await queueAction({ action: "delete_wholesaler", wholesalerId: w.id, decision: "reject" }, `${w.name} को 30 दिन के ट्रैश में भेज दिया गया।`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
                  >
                    🗑️ ट्रैश
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="bg-white rounded-2xl border border-sky-200 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-sm text-[#0A5A72]">
                🛟 सहायता / सपोर्ट टिकट ({supportTickets.length})
              </h2>
              <span className="text-[11px] text-slate-500">/support फॉर्म से आए अनुरोध</span>
            </div>
            {supportTickets.length === 0 ? (
              <p className="text-xs text-slate-500">अभी कोई सपोर्ट टिकट नहीं आया है।</p>
            ) : (
              <div className="space-y-2">
                {supportTickets.map((tk) => (
                  <div key={tk.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-wrap items-start justify-between gap-3 text-xs">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900">{tk.name}</span>
                        <a href={`tel:${tk.phone}`} className="font-mono text-[#0A5A72] underline">{tk.phone}</a>
                        <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-900 text-[10px] font-bold">{tk.role}</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-semibold">{tk.topic}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          tk.status === "completed" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                        }`}>
                          {tk.status === "completed" ? "हल हो गया" : "लंबित"}
                        </span>
                      </div>
                      <p className="text-slate-700 whitespace-pre-wrap">{tk.message}</p>
                      <p className="text-[10px] text-slate-400">{tk.createdAt.slice(0, 16).replace("T", " ")}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const nextStatus = tk.status === "completed" ? "requested" : "completed";
                        const r = await fetch("/api/support", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: tk.id, status: nextStatus }),
                        }).catch(() => null);
                        if (r && r.ok) {
                          flash(nextStatus === "completed" ? "टिकट हल चिह्नित किया गया।" : "टिकट फिर से खोला गया।");
                          await loadAll();
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer shrink-0 ${
                        tk.status === "completed"
                          ? "bg-slate-200 text-slate-800"
                          : "bg-emerald-700 text-white"
                      }`}
                    >
                      {tk.status === "completed" ? "पुनः खोलें" : "✅ हल हो गया"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-rose-200 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-sm text-rose-900">
                🗑️ ट्रैश / रीसायकल बिन — 30 दिन ({(queues.trashShops?.length || 0) + (queues.trashWholesalers?.length || 0)})
              </h2>
              <span className="text-[11px] text-slate-500">30 दिन बाद डिलीट की गई लिस्टिंग अपने आप हमेशा के लिए हट जाती है।</span>
            </div>
            {(queues.trashShops?.length || 0) === 0 && (queues.trashWholesalers?.length || 0) === 0 ? (
              <p className="text-xs text-slate-500">ट्रैश खाली है।</p>
            ) : (
              <div className="space-y-2">
                {(queues.trashShops || []).map((s) => (
                  <div key={s.id} className="p-3 rounded-xl border border-rose-100 bg-rose-50/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold">🏪 {s.name} ({s.ownerName})</div>
                      <div className="text-slate-600">
                        {s.category ? `${s.category} • ` : ""}{s.area} • <b className="text-rose-700">{s.daysLeft} दिन बाकी</b>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          await queueAction({ action: "restore_shop", shopId: s.id, decision: "approve" }, `${s.name} वापस रीस्टोर कर दिया गया!`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer"
                      >
                        ♻️ रीस्टोर करें
                      </button>
                      <button
                        onClick={async () => {
                          if (!window.confirm(`क्या आप "${s.name}" को हमेशा के लिए डिलीट करना चाहते हैं? इसे वापस नहीं लाया जा सकेगा।`)) return;
                          await queueAction({ action: "purge_shop", shopId: s.id, decision: "reject" }, `${s.name} हमेशा के लिए डिलीट कर दिया गया।`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-700 text-white font-bold cursor-pointer"
                      >
                        हमेशा के लिए हटाएँ
                      </button>
                    </div>
                  </div>
                ))}
                {(queues.trashWholesalers || []).map((w) => (
                  <div key={w.id} className="p-3 rounded-xl border border-rose-100 bg-rose-50/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold">🚛 {w.name}</div>
                      <div className="text-slate-600">
                        {(w.categories || []).join(", ") || "Wholesaler"} • {w.area} • <b className="text-rose-700">{w.daysLeft} दिन बाकी</b>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          await queueAction({ action: "restore_wholesaler", wholesalerId: w.id, decision: "approve" }, `${w.name} वापस रीस्टोर कर दिया गया!`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer"
                      >
                        ♻️ रीस्टोर करें
                      </button>
                      <button
                        onClick={async () => {
                          if (!window.confirm(`क्या आप "${w.name}" को हमेशा के लिए डिलीट करना चाहते हैं? इसे वापस नहीं लाया जा सकेगा।`)) return;
                          await queueAction({ action: "purge_wholesaler", wholesalerId: w.id, decision: "reject" }, `${w.name} हमेशा के लिए डिलीट कर दिया गया।`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-700 text-white font-bold cursor-pointer"
                      >
                        हमेशा के लिए हटाएँ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <h2 className="font-bold text-sm">भुगतान जाँच क्यू (₹99/माह UPI UTR)</h2>
            {queues.paymentQueue.length === 0 ? (
              <p className="text-xs text-slate-500">कोई भुगतान जाँच के लिए लंबित नहीं।</p>
            ) : (
              queues.paymentQueue.map((p) => (
                <div key={p.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold">{p.shopName} — ₹{p.amount}</div>
                    <div className="text-slate-600 font-mono">UTR: {p.utr} • {p.status}</div>
                  </div>
                  {p.status === "pending" && (
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          await queueAction({ action: "review_payment", paymentId: p.id, decision: "approve" }, "भुगतान मंज़ूर — दुकान 1 महीने के लिए active हो गई!");
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer"
                      >
                        मंज़ूर
                      </button>
                      <button
                        onClick={async () => {
                          const reason = window.prompt("रद्द करने का कारण:") || "UTR मेल नहीं खाया";
                          await queueAction({ action: "review_payment", paymentId: p.id, decision: "reject", reason });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                      >
                        रद्द
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB: Admin-Only OTP Test Viewer & Generator */}
      {tab === "otpTest" && otpTestState.enabled && (
        <div className="space-y-4">
          <div className="bg-red-50 border-2 border-red-300 rounded-2xl p-4 text-xs text-red-900 space-y-1">
            <div className="font-extrabold text-sm text-red-700">
              सिर्फ़ टेस्टिंग के लिए — लाइव साइट पर बंद
            </div>
            <div className="font-bold">
              केवल एडमिन टेस्टिंग (मेन साइट पर OTP नहीं दिखता) • Provider:{" "}
              <span className="font-mono">{otpTestState.provider}</span>
            </div>
            <p>
              जब भी कोई OTP भेजा जाएगा या नीचे से टेस्ट OTP जनरेट होगा, वह 5 मिनट तक यहाँ दिखेगा।
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch("/api/admin/otp-test", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ phone: testOtpPhone, role: testOtpRole }),
              });
              const d = (await res.json()) as { ok?: boolean; otp?: string; error?: string };
              if (res.ok && d.ok) {
                flash(`टेस्ट OTP जनरेट हुआ: ${d.otp}`);
                setTestOtpPhone("");
                await loadAll();
              } else {
                flash(d.error || "OTP जनरेट नहीं हो सका");
              }
            }}
            className="bg-white rounded-2xl border border-teal-100 p-4 flex flex-wrap items-end gap-3 text-xs"
          >
            <div className="flex-1 min-w-[180px]">
              <label className="block font-bold text-slate-700 mb-1">मोबाइल नंबर</label>
              <input
                required
                value={testOtpPhone}
                onChange={(e) => setTestOtpPhone(e.target.value)}
                placeholder="98970XXXXX"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">रोल</label>
              <select
                value={testOtpRole}
                onChange={(e) => setTestOtpRole(e.target.value as typeof testOtpRole)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="shopkeeper">दुकानदार</option>
                <option value="wholesaler">होलसेलर</option>
                <option value="buyer">ग्राहक</option>
              </select>
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-teal-600 text-white font-bold cursor-pointer"
            >
              टेस्ट OTP बनाएँ
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="px-4 py-2.5 rounded-xl border border-slate-300 font-bold cursor-pointer"
            >
              रिफ्रेश
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-teal-100 p-4 space-y-2 text-xs">
            <h3 className="font-bold text-sm">सक्रिय टेस्ट OTP ({otpTestState.entries.length})</h3>
            {otpTestState.entries.length === 0 ? (
              <p className="text-slate-500">अभी कोई सक्रिय टेस्ट OTP नहीं है।</p>
            ) : (
              <div className="space-y-2">
                {otpTestState.entries.map((e) => (
                  <div
                    key={e.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-100 bg-slate-50"
                  >
                    <div>
                      <span className="font-bold text-slate-900 font-mono">{e.phone}</span>
                      <span className="ml-2 px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                        {e.purpose}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-base font-bold tracking-widest text-emerald-700 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                        {e.otp}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: Admin-Only Password Reset */}
      {tab === "passwordReset" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-teal-100 p-4 space-y-3 text-xs">
            <h3 className="font-bold text-sm text-slate-900">
              एडमिन पासवर्ड रीसेट (केवल Admin रोल के लिए)
            </h3>
            <p className="text-slate-600">
              अस्थायी पासवर्ड सेट करने पर उपयोगकर्ता के पुराने सभी सेशन तुरंत समाप्त हो जाएँगे और अगली लॉगिन पर नया पासवर्ड बनाना अनिवार्य होगा।
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPwResetResult(null);
                const res = await fetch("/api/admin/password-reset", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    targetType: pwResetForm.targetType,
                    email: pwResetForm.email,
                    tempPassword: pwResetForm.tempPassword.trim() || undefined,
                  }),
                });
                const d = (await res.json().catch(() => ({}))) as {
                  ok?: boolean;
                  tempPassword?: string;
                  error?: string;
                  messageHi?: string;
                };
                if (!res.ok || !d.ok) {
                  flash(d.error || "पासवर्ड रीसेट नहीं हो सका।");
                  return;
                }
                setPwResetResult({
                  tempPassword: d.tempPassword || "",
                  targetEmail: pwResetForm.email,
                });
                flash(d.messageHi || "अस्थायी पासवर्ड सेट हो गया।");
                setPwResetForm({ ...pwResetForm, email: "", tempPassword: "" });
                await loadAll();
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2"
            >
              <select
                value={pwResetForm.targetType}
                onChange={(e) =>
                  setPwResetForm({
                    ...pwResetForm,
                    targetType: e.target.value as "shopkeeper" | "wholesaler" | "buyer",
                  })
                }
                className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="shopkeeper">दुकानदार (Shopkeeper)</option>
                <option value="wholesaler">होलसेलर (Wholesaler)</option>
                <option value="buyer">ग्राहक (Customer)</option>
              </select>
              <input
                type="email"
                required
                value={pwResetForm.email}
                onChange={(e) => setPwResetForm({ ...pwResetForm, email: e.target.value })}
                placeholder="रजिस्टर्ड ईमेल आईडी"
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                type="text"
                value={pwResetForm.tempPassword}
                onChange={(e) => setPwResetForm({ ...pwResetForm, tempPassword: e.target.value })}
                placeholder="अस्थायी पासवर्ड (खाली छोड़ें = ऑटो)"
                className="rounded-xl border border-slate-300 px-3 py-2 font-mono"
              />
              <button
                type="submit"
                className="sm:col-span-3 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
              >
                अस्थायी पासवर्ड सेट करें
              </button>
            </form>

            {pwResetResult && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-emerald-950">
                <div className="font-bold">अस्थायी पासवर्ड तैयार है ({pwResetResult.targetEmail}):</div>
                <div className="font-mono text-base font-extrabold mt-1">{pwResetResult.tempPassword}</div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-teal-100 p-4 space-y-2 text-xs">
            <h4 className="font-bold text-sm">ऑडिट लॉग — अंतिम 100 एडमिन कार्य ({pwResetAudit.length})</h4>
            {pwResetAudit.length === 0 ? (
              <p className="text-slate-500">अभी कोई एडमिन ऑडिट लॉग नहीं है।</p>
            ) : (
              <div className="space-y-1.5 max-h-96 overflow-y-auto">
                {pwResetAudit.slice(0, 100).map((log) => {
                  const metaEmail = typeof log.meta?.targetEmail === "string" ? log.meta.targetEmail : "";
                  const metaShop = typeof log.meta?.shopName === "string" ? log.meta.shopName : "";
                  const adminLbl = typeof log.meta?.adminEmail === "string" ? log.meta.adminEmail : log.adminId;
                  return (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                    >
                      <div>
                        <span className="font-mono font-bold text-teal-700 mr-1.5">{log.action}</span>
                        <span className="font-bold">{metaEmail || metaShop || log.targetId}</span>{" "}
                        <span className="text-slate-500">({log.targetType}: {log.targetId})</span>
                      </div>
                      <div className="text-slate-500">
                        by {adminLbl} • {new Date(log.createdAt).toLocaleString()}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Assistant Persona Prompt */}
      {tab === "persona" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h2 className="font-bold text-sm">{t("WhatsApp सहायक व्यक्तित्व (Single Editable System Prompt)", "Editable Assistant Persona Prompt")}</h2>
          <p className="text-xs text-slate-500">
            {t("केवल Admin रोल इसे बदल सकता है। पैसे, खाता और ऑर्डर पर सहायक हमेशा सीधा और सटीक रहता है।", "Only Admin role can edit this. On money, khata, and orders the assistant stays plain and exact.")}
          </p>
          <textarea
            rows={8}
            value={personaPrompt}
            onChange={(e) => setPersonaPrompt(e.target.value)}
            className="w-full rounded-xl border border-slate-300 p-3 text-sm leading-relaxed"
          />
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="font-semibold">{t("डिफ़ॉल्ट सुबह की चेक-इन समय:", "Default Morning Check-in Time:")}</label>
            <input
              type="time"
              value={checkinTime}
              onChange={(e) => setCheckinTime(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            <button
              onClick={async () => {
                const res = await fetch("/api/admin/persona", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ personaPrompt, defaultCheckinTime: checkinTime }),
                });
                const d = (await res.json()) as { error?: string };
                flash(res.ok ? "पर्सोना प्रॉम्प्ट सेव हो गया!" : d.error || "Failed");
              }}
              className="px-4 py-2 rounded-xl bg-teal-600 text-white font-semibold cursor-pointer"
            >
              {t("सेव करें", "Save Persona")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-teal-100 p-3.5 shadow-xs">
      <div className="text-[11px] text-slate-500 font-medium">{label}</div>
      <div className="text-2xl font-bold text-slate-900 mt-1">{value}</div>
      {sub && <div className="text-[11px] text-teal-700 font-medium mt-0.5">{sub}</div>}
    </div>
  );
}
