"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { ShieldCheck, ArrowRight, IndianRupee, CheckCircle2, Clock, LogOut, LocateFixed, Eye, EyeOff } from "lucide-react";
import { UP_DISTRICTS } from "@/data/up-districts";
import { INDIA_MAJOR_CITIES } from "@/data/india-cities";
import { getMainBusinessCategories } from "@/data/marketplace";
import { VENDOR_CATEGORY_OPTIONS } from "@/config/business-profiles";
import { getCategoryConfig, resolveCategoryId } from "@/config/categories";
import { getTemplatesForCategory, type ShopUiTheme } from "@/lib/shop-themes";
import { TemplatePicker } from "@/components/storefront/TemplatePicker";
import {
  readSavedLocation,
  resolveIndianQueryRemote,
  resolveNearestAreaFromCoords,
  reverseGeocodeIndianCoords,
} from "@/lib/location";
import { ShopMapEmbed } from "@/components/ui/ShopMapEmbed";
import { trackEvent } from "@/lib/analytics";
import { pricingLine } from "@/lib/compliance";

const WHOLESALE_ELIGIBLE_CATEGORY_IDS = new Set(["medical"]);

type VendorRole = "shopkeeper" | "wholesaler";

interface PaymentState {
  planStatus: string;
  verificationRejectionReason: string | null;
  paidUntil: string | null;
  freeTrialUntil?: string | null;
  monthlyFeeInr: number;
  upiId: string | null;
  upiQrUrl: string | null;
  upiPayLink: string | null;
  visibility: {
    publiclyVisible: boolean;
    inGracePeriod: boolean;
    daysUntilExpiry: number | null;
    expiringSoon: boolean;
  };
}

const VENDOR_NOUN_HI: Record<string, { label: string; example: string; report: string }> = {
  default: { label: "दुकान", example: "जैसे: शर्मा मेडिकल हॉल", report: "सुबह की स्टॉक रिपोर्ट किस समय चाहिए?" },
  wholesaler: { label: "दवा थोक फ़र्म", example: "जैसे: गुप्ता फ़ार्मा डिस्ट्रीब्यूटर्स", report: "सुबह की ऑर्डर रिपोर्ट किस समय चाहिए?" },
  medical: { label: "मेडिकल स्टोर", example: "जैसे: शर्मा मेडिकल हॉल", report: "सुबह की दवा स्टॉक और एक्सपायरी रिपोर्ट किस समय चाहिए?" },
  health: { label: "अस्पताल / क्लिनिक", example: "जैसे: सिटी क्लिनिक", report: "सुबह की अपॉइंटमेंट रिपोर्ट किस समय चाहिए?" },
  ambulance: { label: "एम्बुलेंस सेवा", example: "जैसे: जीवन एम्बुलेंस", report: "सुबह की रिपोर्ट किस समय चाहिए?" },
};

export default function VendorPortalPage() {
  const [role, setRole] = useState<VendorRole>("shopkeeper");
  const [step, setStep] = useState<"auth" | "onboard" | "ready">("auth");
  const [authMode, setAuthMode] = useState<"otp" | "login" | "register" | "forgot">("login");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpStatus, setOtpStatus] = useState<{ available: boolean; labelHi: string }>({
    available: false,
    labelHi: "OTP भेजें",
  });
  const [ownerRegName, setOwnerRegName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [resetOtp, setResetOtp] = useState("");
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // Payment state for verified shopkeepers (NO payment gateway!)
  const [payState, setPayState] = useState<PaymentState | null>(null);
  const [utr, setUtr] = useState("");
  const [screenshot, setScreenshot] = useState<File | null>(null);

  // Chat-style onboarding state
  const [onboardStep, setOnboardStep] = useState(0);
  const [catSearch, setCatSearch] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [catProfile, setCatProfile] = useState<Record<string, unknown>>({});
  const mainCategories = getMainBusinessCategories();
  const [locBusy, setLocBusy] = useState(false);
  const [catPicked, setCatPicked] = useState(false);
  const onboardCardRef = useRef<HTMLDivElement | null>(null);
  const [onboard, setOnboard] = useState(() => {
    const saved = readSavedLocation();
    return {
      name: "",
      ownerName: "",
      category: "Medical",
      address: "",
      area: saved?.district || saved?.label || "",
      pincode: saved?.pincode || "",
      lat: saved?.lat ?? (undefined as number | undefined),
      lng: saved?.lng ?? (undefined as number | undefined),
      openingHours: "09:00-21:00",
      homeDelivery: true,
      morningCheckinTime: "10:00",
      pharmacyType: "retail" as "retail" | "hospital",
      uiTheme: "care" as ShopUiTheme,
    };
  });

  const loadPaymentState = async () => {
    const res = await fetch("/api/shop/payment");
    if (res.ok) {
      setPayState((await res.json()) as PaymentState);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const claimName = params.get("claim");
    const claimCat = params.get("cat");
    const claimAddr = params.get("addr");
    if (claimName) {
      window.requestAnimationFrame(() => {
        setAuthMode("register");
        setOnboard((o) => ({
          ...o,
          name: claimName,
          address: claimAddr || o.address,
          category: claimCat === "medical" ? "Medical" : o.category,
        }));
      });
    }
    Promise.all([
      fetch("/api/shop/session", { cache: "no-store" }),
      fetch("/api/wholesaler/session", { cache: "no-store" }),
      fetch("/api/vendor/otp", { cache: "no-store" }),
    ])
      .then(async ([sr, wr, or]) => {
        if (or.ok) {
          const od = (await or.json()) as { available?: boolean; labelHi?: string };
          const avail = od.available !== false;
          setOtpStatus({ available: avail, labelHi: od.labelHi || "OTP भेजें" });
          if (!avail) {
            setAuthMode((cur) => (cur === "otp" ? "login" : cur));
          }
        }
        const sd = (await sr.json()) as { authenticated: boolean };
        const wd = (await wr.json()) as { authenticated: boolean };
        if (sd.authenticated) {
          setRole("shopkeeper");
          setStep("ready");
          await loadPaymentState();
        } else if (wd.authenticated) {
          setRole("wholesaler");
          setStep("ready");
        }
      })
      .catch(() => {});
  }, []);

  const handleVendorLogout = async () => {
    setBusy(true);
    try {
      await Promise.all([
        fetch("/api/shop/session", { method: "DELETE" }),
        fetch("/api/wholesaler/session", { method: "DELETE" }),
      ]);
      setPayState(null);
      setErr("");
      setMsg("");
      setPassword("");
      setStep("auth");
      setAuthMode("login");
      window.dispatchEvent(new Event("dy-auth-changed"));
    } finally {
      setBusy(false);
    }
  };

  const handleVendorOtpSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await fetch("/api/vendor/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", role, phone }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        messageHi?: string;
        devPreviewOtp?: string;
      };
      if (!res.ok || !d.ok) {
        setErr(d.error || "OTP भेजने में दिक्कत आई।");
        return;
      }
      setOtpSent(true);
      trackEvent("vendor_registration_started", { role, source: "vendor_otp" });
      setMsg(d.devPreviewOtp ? `${d.messageHi || "OTP भेजा गया।"} (Dev: ${d.devPreviewOtp})` : d.messageHi || "OTP भेजा गया।");
    } catch {
      setErr("सर्वर से जुड़ने में दिक्कत आई — कृपया थोड़ी देर बाद प्रयास करें।");
    } finally {
      setBusy(false);
    }
  };

  const handleVendorOtpVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await fetch("/api/vendor/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", role, phone, otp: otpCode.trim() }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        needsOnboarding?: boolean;
        error?: string;
      };
      if (!res.ok || !d.ok) {
        setErr(d.error || "OTP सत्यापन विफल।");
        return;
      }
      if (d.needsOnboarding) {
        setStep("onboard");
      } else {
        setStep("ready");
        await loadPaymentState();
        window.dispatchEvent(new Event("dy-auth-change"));
      }
    } catch {
      setErr("सर्वर से जुड़ने में दिक्कत आई — कृपया थोड़ी देर बाद प्रयास करें।");
    } finally {
      setBusy(false);
    }
  };

  const handleVendorLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      let activeRole: VendorRole = role;
      let res = await fetch("/api/vendor/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", role: activeRole, email, password }),
      });
      let d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; needsOnboarding?: boolean };
      if ((!res.ok || !d.ok) && res.status === 401) {
        const altRole: VendorRole = activeRole === "shopkeeper" ? "wholesaler" : "shopkeeper";
        const retry = await fetch("/api/vendor/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "login", role: altRole, email, password }),
        });
        const retryData = (await retry.json().catch(() => ({}))) as { ok?: boolean; error?: string; needsOnboarding?: boolean };
        if (retry.ok && retryData.ok) {
          activeRole = altRole;
          setRole(altRole);
          res = retry;
          d = retryData;
        }
      }
      if (!res.ok || !d.ok) {
        setErr(d.error || "ईमेल या पासवर्ड गलत है।");
        return;
      }
      if (d.needsOnboarding) {
        setStep("onboard");
      } else {
        setStep("ready");
        window.dispatchEvent(new Event("dy-auth-changed"));
        if (activeRole === "shopkeeper") await loadPaymentState();
      }
    } catch {
      setErr("सर्वर से जुड़ने में दिक्कत आई — कृपया थोड़ी देर बाद प्रयास करें।");
    } finally {
      setBusy(false);
    }
  };

  const handleVendorRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await fetch("/api/vendor/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register",
          role,
          name: ownerRegName,
          phone,
          email,
          password,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !d.ok) {
        setErr(d.error || "रजिस्ट्रेशन विफल।");
        return;
      }
      if (ownerRegName && !onboard.ownerName) {
        setOnboard((o) => ({ ...o, ownerName: ownerRegName }));
      }
      setStep("onboard");
    } catch {
      setErr("सर्वर से जुड़ने में दिक्कत आई — कृपया थोड़ी देर बाद प्रयास करें।");
    } finally {
      setBusy(false);
    }
  };

  const handleVendorResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const actionName = otpStatus.available ? "reset_request" : "reset_email_request";
      const res = await fetch("/api/vendor/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: actionName, role, email }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        messageHi?: string;
        devPreviewOtp?: string;
        devPreviewUrl?: string;
      };
      if (!res.ok || !d.ok) {
        setErr(d.error || "अनुरोध भेजने में दिक्कत आई।");
        return;
      }
      if (otpStatus.available) {
        setResetOtpSent(true);
        setMsg(
          d.devPreviewOtp
            ? `${d.messageHi || "OTP भेजा गया।"} (Dev OTP: ${d.devPreviewOtp})`
            : d.messageHi || "अगर यह ईमेल पंजीकृत है, तो रजिस्टर्ड मोबाइल नंबर पर OTP भेजा गया है।"
        );
      } else {
        setMsg(
          d.devPreviewUrl
            ? `${d.messageHi} (Dev Link: ${d.devPreviewUrl})`
            : d.messageHi || "यदि यह ईमेल रजिस्टर्ड है, तो पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है।"
        );
      }
    } catch {
      setErr("सर्वर से जुड़ने में दिक्कत आई — कृपया थोड़ी देर बाद प्रयास करें।");
    } finally {
      setBusy(false);
    }
  };

  const handleVendorResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await fetch("/api/vendor/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset_confirm",
          role,
          email,
          otp: resetOtp.trim(),
          newPassword,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; messageHi?: string };
      if (!res.ok || !d.ok) {
        setErr(d.error || "पासवर्ड रीसेट विफल।");
        return;
      }
      setMsg(d.messageHi || "पासवर्ड बदल दिया गया। अब नए पासवर्ड से लॉगिन करें।");
      setPassword("");
      setNewPassword("");
      setResetOtp("");
      setResetOtpSent(false);
      setAuthMode("login");
    } catch {
      setErr("सर्वर से जुड़ने में दिक्कत आई — कृपया थोड़ी देर बाद प्रयास करें।");
    } finally {
      setBusy(false);
    }
  };

  const submitOnboarding = async () => {
    setErr("");
    setBusy(true);
    try {
      const res = await fetch("/api/vendor/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          phone,
          email: email.trim() || undefined,
          password: password || undefined,
          ...onboard,
          profile: catProfile,
          pharmacyType: resolveCategoryId(onboard.category) === "medical" ? onboard.pharmacyType : null,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; messageHi?: string };
      if (!res.ok || !d.ok) {
        setErr(d.error || "रजिस्ट्रेशन विफल।");
        return;
      }
      setMsg(d.messageHi || "दुकान रजिस्टर्ड, जाँच के बाद लाइव होगी।");
      setStep("ready");
      trackEvent("vendor_registration_completed", { role, category: catId, source: "vendor_onboard" });
      window.dispatchEvent(new Event("dy-auth-changed"));
      if (role === "shopkeeper") await loadPaymentState();
    } finally {
      setBusy(false);
    }
  };

  // Questions follow the chosen category, so a medical store, clinic or ambulance is not
  // asked about a "दुकान" and its stock like a generic shop.
  const catId = role === "wholesaler" ? "wholesaler" : resolveCategoryId(onboard.category);
  const noun = VENDOR_NOUN_HI[catId] || VENDOR_NOUN_HI.default;
  // Category comes first, so every later question can name the right kind of business
  // ("अस्पताल का नाम", "मेडिकल स्टोर का नाम") instead of a generic "दुकान".
  const questions = [
    { key: "category", label: "आपका व्यापार किस कैटेगरी का है? (पहले कैटेगरी चुनें)", placeholder: "" },
    { key: "name", label: `आपके ${noun.label} का नाम क्या है?`, placeholder: noun.example },
    {
      key: "ownerName",
      label:
        catId === "health"
            ? "अस्पताल / क्लिनिक के संचालक या डॉक्टर का नाम क्या है?"
            : `${noun.label} के मालिक का नाम क्या है?`,
      placeholder: "जैसे: राजेश गुप्ता",
    },
    { key: "address", label: "पूरा पता और ज़िला (पूरा उत्तर प्रदेश)", placeholder: "जैसे: हज़रतगंज / मेन बाज़ार, पिनकोड सहित" },
    { key: "openingHours", label: `${noun.label} खुलने-बंद होने का समय क्या है?${catId === "medical" || catId === "ambulance" ? " (24 घंटे हो तो 00:00-23:59)" : ""}`, placeholder: "09:00-21:00" },
    { key: "morningCheckinTime", label: noun.report, placeholder: "10:00" },
    ...(role === "shopkeeper"
      ? [
          { key: "categoryProfile", label: "आपकी जानकारी (ज़रूरी विवरण)", placeholder: "" },
          { key: "uiTheme", label: "अपने पब्लिक पेज का डिज़ाइन चुनें (15 टेम्पलेट, बाद में भी बदल सकते हैं)", placeholder: "" },
        ]
      : []),
  ];

  return (
    <div className="max-w-lg mx-auto space-y-5">
      <div className="text-center space-y-1">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 text-teal-800 text-xs font-bold">
          <ShieldCheck className="w-3.5 h-3.5" /> MediList — पूरे भारत के लिए (All India)
        </span>
        <h1 className="text-2xl font-bold text-slate-900">अपना व्यापार जोड़ें (List Your Business)</h1>
        <p className="text-sm font-semibold text-emerald-800">
          {pricingLine("hi")}। जाँच के बाद दुकान लाइव, अभी कोई भुगतान नहीं।
        </p>
      </div>

      {msg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold px-4 py-2.5 rounded-2xl">
          {msg}
        </div>
      )}
      {err && step !== "onboard" && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold px-4 py-2.5 rounded-2xl">
          {err}
        </div>
      )}

      {/* STEP 1: Unified List Your Business Login / Registration / Forgot Password */}
      {step === "auth" && (
        <div className="bg-white rounded-3xl border border-line shadow-card p-6 space-y-4">

          {authMode !== "forgot" && (
            <div className={`grid ${otpStatus.available ? "grid-cols-3" : "grid-cols-2"} gap-1.5 p-1 rounded-2xl bg-[#F3F8F9] border border-[#DDEAEF]`}>
              {otpStatus.available && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("otp");
                    setErr("");
                    setMsg("");
                  }}
                  className={`py-2 rounded-xl text-[11px] font-bold cursor-pointer ${
                    authMode === "otp" ? "bg-[#0A5A72] text-white" : "text-slate-600"
                  }`}
                >
                  मोबाइल + OTP
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setErr("");
                  setMsg("");
                }}
                className={`py-2 rounded-xl text-[11px] font-bold cursor-pointer ${
                  authMode === "login" ? "bg-[#0A5A72] text-white" : "text-slate-600"
                }`}
              >
                ईमेल + पासवर्ड
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setErr("");
                  setMsg("");
                }}
                className={`py-2 rounded-xl text-[11px] font-bold cursor-pointer ${
                  authMode === "register" ? "bg-[#0A5A72] text-white" : "text-slate-600"
                }`}
              >
                नया रजिस्ट्रेशन
              </button>
            </div>
          )}

          {authMode === "otp" && (
            <form onSubmit={otpSent ? handleVendorOtpVerify : handleVendorOtpSend} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-[#0A5A72] block mb-1">10 अंकों का मोबाइल नंबर</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98970XXXXX"
                  disabled={otpSent}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  required
                />
              </div>
              {otpSent && (
                <div>
                  <label className="text-xs font-bold text-[#0A5A72] block mb-1">6 अंकों का OTP</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="••••••"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono tracking-widest"
                    required
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={busy || (!otpSent && !otpStatus.available)}
                className="w-full py-3 rounded-2xl bg-[#0FA67A] hover:bg-[#0B8763] disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
              >
                {busy
                  ? "प्रक्रिया चल रही है..."
                  : otpSent
                  ? "OTP सत्यापित करें"
                  : otpStatus.available
                  ? "OTP भेजें"
                  : otpStatus.labelHi}
              </button>
              {!otpStatus.available && (
                <button
                  type="button"
                  onClick={() => setAuthMode("login")}
                  className="w-full text-xs font-semibold text-[#0A5A72] underline cursor-pointer"
                >
                  ईमेल + पासवर्ड से लॉगिन करें
                </button>
              )}
            </form>
          )}

          {authMode === "login" && (
            <form onSubmit={handleVendorLogin} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-[#0A5A72] block mb-1">ईमेल आईडी</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="shop@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-bold text-[#0A5A72] block mb-1">पासवर्ड</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-11 text-sm"
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "पासवर्ड छिपाएँ" : "पासवर्ड देखें"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-2xl bg-[#0FA67A] hover:bg-[#0B8763] text-white font-bold text-sm cursor-pointer"
              >
                {busy ? "जाँच रहे हैं..." : "लॉगिन करें"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("forgot");
                  setErr("");
                  setMsg("");
                }}
                className="w-full text-xs font-semibold text-[#0A5A72] hover:text-[#0FA67A] cursor-pointer"
              >
                पासवर्ड भूल गए? (Forgot Password)
              </button>
            </form>
          )}

          {authMode === "register" && (
            <form onSubmit={handleVendorRegister} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-[#0A5A72] block mb-1">नाम</label>
                <input
                  type="text"
                  value={ownerRegName}
                  onChange={(e) => setOwnerRegName(e.target.value)}
                  placeholder="जैसे: राजेश गुप्ता"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-bold text-[#0A5A72] block mb-1">मोबाइल नंबर (10 अंक)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-bold text-[#0A5A72] block mb-1">ईमेल आईडी</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="shop@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-bold text-[#0A5A72] block mb-1">पासवर्ड (कम से कम 8 अक्षर)</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-11 text-sm"
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "पासवर्ड छिपाएँ" : "पासवर्ड देखें"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-2xl bg-[#0A5A72] hover:bg-[#074457] text-white font-bold text-sm cursor-pointer"
              >
                {busy ? "आगे बढ़ रहे हैं..." : "आगे बढ़ें → दुकान की जानकारी भरें"}
              </button>
            </form>
          )}

          {authMode === "forgot" && (
            <form
              onSubmit={resetOtpSent ? handleVendorResetConfirm : handleVendorResetRequest}
              className="space-y-3.5"
            >
              <div>
                <label className="text-xs font-bold text-[#0A5A72] block mb-1">रजिस्टर्ड ईमेल आईडी</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="shop@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  disabled={resetOtpSent}
                  required
                />
              </div>
              {resetOtpSent && (
                <>
                  <div>
                    <label className="text-xs font-bold text-[#0A5A72] block mb-1">
                      मोबाइल पर आया 6 अंकों का OTP
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      value={resetOtp}
                      onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, ""))}
                      placeholder="6 अंकों का OTP"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono tracking-widest"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#0A5A72] block mb-1">
                      नया पासवर्ड (कम से कम 8 अक्षर)
                    </label>
                    <input
                      type="password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      required
                    />
                  </div>
                </>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-2xl bg-[#0A5A72] hover:bg-[#074457] text-white font-bold text-sm cursor-pointer"
              >
                {busy
                  ? "प्रक्रिया चल रही है..."
                  : resetOtpSent
                  ? "OTP सत्यापित करें और पासवर्ड बदलें"
                  : otpStatus.available
                  ? "रजिस्टर्ड मोबाइल पर OTP भेजें"
                  : "ईमेल पर रीसेट लिंक भेजें"}
              </button>
              {resetOtpSent && (
                <button
                  type="button"
                  onClick={() => {
                    setResetOtpSent(false);
                    setResetOtp("");
                    setErr("");
                    setMsg("");
                  }}
                  className="w-full text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  ईमेल बदलें / दोबारा OTP भेजें
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setResetOtpSent(false);
                  setResetOtp("");
                  setErr("");
                }}
                className="w-full text-xs font-semibold text-slate-500 cursor-pointer"
              >
                ← लॉगिन पर वापस जाएँ
              </button>
            </form>
          )}

          <p className="text-[11px] text-muted text-center">
            पहले सत्यापन होगा, फिर भुगतान। रजिस्ट्रेशन के समय कोई शुल्क नहीं लिया जाता।
          </p>
        </div>
      )}

      {/* STEP 3: WhatsApp-style Chat Onboarding */}
      {step === "onboard" && (
        <div ref={onboardCardRef} className="bg-white rounded-3xl border border-line shadow-card p-5 space-y-4 scroll-mt-20">
          <div className="text-xs font-bold text-teal-800">
            सवाल {onboardStep + 1} / {questions.length}
          </div>
          <div className="bg-teal-50 border border-teal-100 rounded-2xl p-4 text-sm font-bold text-slate-900">
            {questions[onboardStep].label}
          </div>
          {questions[onboardStep].key === "category" && (
            <div className="space-y-3">
              <input
                value={catSearch}
                onChange={(e) => setCatSearch(e.target.value)}
                placeholder="कैटेगरी खोजें (जैसे मेडिकल, स्कूल, एम्बुलेंस, प्लंबर)..."
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />

              {catSearch.trim() ? (
                <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                  <div className="grid grid-cols-2 gap-1.5">
                    {mainCategories.flatMap((g) =>
                      g.subcategories.map((sub) => ({
                        key: `${g.id}-${sub.id}`,
                        value: sub.en,
                        labelHi: sub.hi,
                        emoji: getCategoryConfig(g.id).emoji,
                        serviceType: undefined as string | undefined,
                      }))
                    )
                      .concat(
                        VENDOR_CATEGORY_OPTIONS.map((o) => ({
                          key: `opt-${o.value}`,
                          value: o.value,
                          labelHi: o.labelHi,
                          emoji: o.emoji,
                          serviceType: undefined,
                        }))
                      )
                      .filter(
                        (item, idx, arr) =>
                          arr.findIndex((x) => x.value === item.value) === idx &&
                          (item.labelHi.toLowerCase().includes(catSearch.toLowerCase()) ||
                            item.value.toLowerCase().includes(catSearch.toLowerCase()))
                      )
                      .map((opt) => {
                        const active = onboard.category === opt.value;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => {
                              const firstTpl = getTemplatesForCategory(opt.value)[0]?.id || "care";
                              setOnboard({ ...onboard, category: opt.value, uiTheme: firstTpl });
                              setCatPicked(true);
                              if (!WHOLESALE_ELIGIBLE_CATEGORY_IDS.has(resolveCategoryId(opt.value)) && role !== "shopkeeper") {
                                setRole("shopkeeper");
                              }
                              if (opt.serviceType) {
                                setCatProfile((p) => ({ ...p, serviceType: opt.serviceType }));
                              }
                            }}
                            className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-left flex items-center gap-2 text-xs font-semibold transition cursor-pointer ${
                              active
                                ? "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                            }`}
                          >
                            <span className="text-lg shrink-0">{opt.emoji}</span>
                            <span className="line-clamp-2">{opt.labelHi}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              ) : !selectedGroupId ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-72 overflow-y-auto pr-1">
                  {mainCategories.map((group) => {
                    const cfg = getCategoryConfig(group.id);
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() => setSelectedGroupId(group.id)}
                        className={`rounded-2xl border border-[#DDEAEF] p-2.5 flex flex-col items-center justify-center text-center gap-1 min-h-[82px] cursor-pointer hover:border-[#0A5A72] transition ${cfg.accent.soft}`}
                      >
                        <span className="text-2xl" aria-hidden>
                          {cfg.emoji}
                        </span>
                        <span className="text-[11px] font-bold leading-tight line-clamp-2">
                          {group.hi}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedGroupId(null)}
                    className="text-xs font-bold text-[#0A5A72] hover:underline cursor-pointer"
                  >
                    ← सभी {mainCategories.length} समूह देखें
                  </button>
                  {(() => {
                    const group = mainCategories.find((g) => g.id === selectedGroupId);
                    if (!group) return null;
                    const cfg = getCategoryConfig(group.id);
                    const isWholesaleMedical = group.id === "medical" && role === "wholesaler";
                    const items = isWholesaleMedical
                      ? [
                          { key: "wholesale-pharmacy", value: "Wholesale Pharmacy", labelHi: "होलसेल फ़ार्मेसी (Wholesale Pharmacy)", emoji: "🚛", serviceType: undefined as string | undefined },
                          { key: "ayurvedic-wholesaler", value: "Ayurvedic Wholesaler", labelHi: "आयुर्वेदिक / होम्योपैथी होलसेलर", emoji: "🌿", serviceType: undefined as string | undefined },
                          { key: "surgical-supply", value: "Surgical & Medical Supply", labelHi: "सर्जिकल व मेडिकल सप्लाई", emoji: "🩺", serviceType: undefined as string | undefined },
                        ]
                      : group.subcategories.map((sub) => ({
                          key: sub.id,
                          value: sub.en,
                          labelHi: sub.hi,
                          emoji: cfg.emoji,
                          serviceType: undefined as string | undefined,
                        }));
                    return (
                      <div className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-1">
                        {items.map((opt) => {
                          const active = onboard.category === opt.value;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => {
                                const firstTpl = getTemplatesForCategory(opt.value)[0]?.id || "care";
                                setOnboard({ ...onboard, category: opt.value, uiTheme: firstTpl });
                              setCatPicked(true);
                                if (!WHOLESALE_ELIGIBLE_CATEGORY_IDS.has(resolveCategoryId(opt.value)) && role !== "shopkeeper") {
                                  setRole("shopkeeper");
                                }
                                // Fields of the previous category must not stay in the form when the category changes.
                                if (opt.value !== onboard.category) setCatProfile({});
                                if (opt.serviceType) {
                                  setCatProfile((p) => ({ ...p, serviceType: opt.serviceType }));
                                }
                              }}
                              className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-left flex items-center gap-2 text-xs font-semibold transition cursor-pointer ${
                                active
                                  ? "border-slate-900 bg-slate-900 text-white"
                                  : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                              }`}
                            >
                              <span className="text-lg shrink-0">{opt.emoji}</span>
                              <span className="line-clamp-2">{opt.labelHi}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}

              {catPicked && onboard.category && (
                <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-xl">
                  चुनी गई कैटेगरी: {onboard.category}
                </p>
              )}
              {(WHOLESALE_ELIGIBLE_CATEGORY_IDS.has(resolveCategoryId(onboard.category)) || selectedGroupId === "medical") && (
                <div className="space-y-1.5 rounded-2xl border border-[#D4E6EC] bg-[#F3F8F9] p-3">
                  <div className="text-xs font-bold text-[#0A5A72]">
                    आप किस तरह बेचते हैं? (Retail / Wholesale)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(["shopkeeper", "wholesaler"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setRole(r);
                          if (r === "wholesaler") {
                            setOnboard((prev) => ({
                              ...prev,
                              category:
                                prev.category === "Ayurvedic / Homeopathy"
                                  ? "Ayurvedic Wholesaler"
                                  : prev.category === "Surgical & Medical Supply" || prev.category === "Ayurvedic Wholesaler"
                                    ? prev.category
                                    : "Wholesale Pharmacy",
                            }));
                            setCatPicked(true);
                          } else if (
                            onboard.category === "Wholesale Pharmacy" ||
                            onboard.category === "Medical Wholesaler" ||
                            onboard.category === "Ayurvedic Wholesaler" ||
                            onboard.category === "Surgical & Medical Supply"
                          ) {
                            setOnboard((prev) => ({ ...prev, category: "Retail Pharmacy" }));
                          }
                        }}
                        className={`py-2.5 px-3 rounded-xl text-xs font-bold border cursor-pointer transition ${
                          role === r
                            ? "bg-[#0A5A72] text-white border-[#0A5A72]"
                            : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
                        }`}
                      >
                        {r === "shopkeeper" ? "🏪 रिटेल (ग्राहक को)" : "🚛 होलसेल / थोक"}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {resolveCategoryId(onboard.category) === "medical" && questions[onboardStep].key === "category" && role === "shopkeeper" && (
            <select
              value={onboard.pharmacyType}
              onChange={(e) => setOnboard({ ...onboard, pharmacyType: e.target.value as "retail" | "hospital" })}
              className="w-full rounded-xl border border-rose-300 bg-rose-50/40 px-3 py-2 text-xs"
            >
              <option value="retail">रिटेल फ़ार्मेसी (Retail)</option>
              <option value="hospital">अस्पताल फ़ार्मेसी (Hospital — प्राइस लिस्ट)</option>
            </select>
          )}
          {questions[onboardStep].key === "address" && (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={locBusy}
                onClick={() => {
                  if (typeof navigator === "undefined" || !navigator.geolocation) {
                    setErr("इस ब्राउज़र में GPS लोकेशन उपलब्ध नहीं है।");
                    return;
                  }
                  setErr("");
                  setLocBusy(true);
                  navigator.geolocation.getCurrentPosition(
                    async (pos) => {
                      const lat = Number(pos.coords.latitude.toFixed(5));
                      const lng = Number(pos.coords.longitude.toFixed(5));
                      const nearest =
                        (await reverseGeocodeIndianCoords(lat, lng)) ||
                        resolveNearestAreaFromCoords(lat, lng);
                      if (!nearest) {
                        setErr("सही GPS लोकेशन नहीं मिली — कृपया शहर व पिनकोड लिखें।");
                        setLocBusy(false);
                        return;
                      }
                      setOnboard((prev) => ({
                        ...prev,
                        area: nearest.district || nearest.label || prev.area,
                        pincode: nearest.pincode || prev.pincode,
                        lat,
                        lng,
                      }));
                      setLocBusy(false);
                    },
                    () => {
                      setErr("GPS लोकेशन की अनुमति नहीं मिली — कृपया ज़िला व पिनकोड चुनें।");
                      setLocBusy(false);
                    },
                    { enableHighAccuracy: true, timeout: 10000 }
                  );
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#0A5A72] hover:bg-[#074457] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <LocateFixed className="w-4 h-4 text-[#0FA67A]" />
                <span>
                  {locBusy
                    ? "GPS लोकेशन ली जा रही है..."
                    : onboard.lat && onboard.lng
                      ? `लोकेशन सेट है (${onboard.lat}, ${onboard.lng}) — दोबारा लें`
                      : "📍 मेरी अभी की लोकेशन लें (GPS / मैप पिन)"}
                </span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="शहर / ज़िला / इलाका"
                  value={onboard.area}
                  onChange={(e) => setOnboard((prev) => ({ ...prev, area: e.target.value }))}
                  placeholder="शहर / इलाका (जैसे: भकरौली, मथुरा, दिल्ली)"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  aria-label="पिनकोड"
                  value={onboard.pincode}
                  onChange={async (e) => {
                    const pin = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setOnboard((prev) => ({ ...prev, pincode: pin }));
                    if (pin.length === 6) {
                      const resolved = await resolveIndianQueryRemote(pin).catch(() => null);
                      if (resolved) {
                        setOnboard((prev) => ({
                          ...prev,
                          pincode: pin,
                          area: resolved.district || resolved.label || prev.area,
                          lat: resolved.lat ?? prev.lat,
                          lng: resolved.lng ?? prev.lng,
                        }));
                      }
                    }
                  }}
                  placeholder="पिनकोड (6 अंक)"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                />
              </div>

              <select
                aria-label="प्रमुख शहर या ज़िला चुनें"
                value={
                  [...INDIA_MAJOR_CITIES, ...UP_DISTRICTS].find(
                    (d) => d.nameEn.toLowerCase() === onboard.area.trim().toLowerCase()
                  )?.slug || ""
                }
                onChange={(e) => {
                  const picked = [...INDIA_MAJOR_CITIES, ...UP_DISTRICTS].find(
                    (d) => d.slug === e.target.value
                  );
                  if (picked) {
                    setOnboard((prev) => ({
                      ...prev,
                      area: picked.nameEn,
                      pincode: picked.pincode,
                      lat: picked.lat,
                      lng: picked.lng,
                    }));
                  }
                }}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
              >
                <option value="">या प्रमुख शहर / ज़िला चुनें (वैकल्पिक)</option>
                {INDIA_MAJOR_CITIES.map((c) => (
                  <option key={`in-${c.slug}`} value={c.slug}>
                    {c.nameHi} ({c.nameEn}) — {c.pincode}
                  </option>
                ))}
                {UP_DISTRICTS.map((d) => (
                  <option key={`up-${d.slug}`} value={d.slug}>
                    {d.nameHi} ({d.nameEn}) — {d.pincode}
                  </option>
                ))}
              </select>

              {onboard.lat !== undefined && onboard.lng !== undefined && (
                <ShopMapEmbed
                  shops={[
                    {
                      id: "preview",
                      name: onboard.name || "आपका स्टोर / अस्पताल",
                      address: onboard.address || onboard.area,
                      area: onboard.area,
                      location: { lat: onboard.lat, lng: onboard.lng },
                    },
                  ]}
                  areaLabel={onboard.area}
                />
              )}
            </div>
          )}
          {questions[onboardStep].key === "categoryProfile" ? (
            <div className="space-y-2.5">
              <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 font-medium">
                💡 लाइसेंस या GST विवरण अभी स्किप कर सकते हैं और बाद में डैशबोर्ड से जोड़ सकते हैं। ध्यान रखें, दुकान इन्हें जाँचने के बाद ही लाइव होगी।
              </p>
              {onboardStep === 0 && !phone.trim() && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    मोबाइल नंबर (10 अंक)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}
              {getCategoryConfig(onboard.category, onboard.name).requiredOnboardingFields.map((field) => {
                const FIELD_LABELS: Record<string, string> = {
                  drugLicenseNo: "ड्रग लाइसेंस नंबर",
                  pharmacistName: "फ़ार्मासिस्ट का नाम",
                  pharmacistRegNo: "फ़ार्मासिस्ट रजिस्ट्रेशन नंबर",
                  facilityType: "संस्थान प्रकार (clinic / nursing_home / hospital / lab)",
                  establishmentRegNo: "CMO / क्लिनिक रजि. नंबर",
                  deity: "मुख्य आराध्य / देवता",
                  managedBy: "प्रबंधन समिति / ट्रस्ट",
                  fssaiNo: "FSSAI लाइसेंस नंबर",
                  foodType: "भोजन प्रकार (Pure Veg / Veg & Non-Veg)",
                  company: "तेल कंपनी (IOCL / BPCL / HPCL)",
                  dealerName: "डीलर का नाम",
                  serviceAreas: "सेवा क्षेत्र (जैसे: लाजपत नगर, सेक्टर 18)",
                  visitingFee: "विज़िटिंग / शुरुआती शुल्क ₹",
                  specialization: "विशेषज्ञता / मुख्य सेवाएँ",
                  homeDelivery: "होम डिलीवरी उपलब्ध? (हाँ / नहीं)",
                  deliveryRadiusKm: "डिलीवरी दायरा (किमी)",
                  vehicleDelivery: "बड़ा सामान / वाहन डिलीवरी? (हाँ / नहीं)",
                  subtype: "उप-श्रेणी / दुकान प्रकार",
                  operatorType: "संचालक प्रकार (Private / Trust / Hospital)",
                  available24x7: "24×7 उपलब्ध? (हाँ / नहीं)",
                  instituteType: "संस्थान प्रकार (Coaching / College / Institute)",
                  freeTrial: "फ्री ट्रायल उपलब्ध? (हाँ / नहीं)",
                  board: "बोर्ड (CBSE / UP Board / ICSE)",
                  classFrom: "कक्षा से (जैसे: Nursery / 1)",
                  classTo: "कक्षा तक (जैसे: 8 / 12)",
                  medium: "माध्यम (Hindi / English / Both)",
                  postedByType: "आप कौन हैं? (Owner / Dealer / Builder)",
                  dealingAreas: "प्रॉपर्टी क्षेत्र / लोकैलिटी",
                };
                return (
                <div key={field}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {FIELD_LABELS[field] || field}
                  </label>
                  {field === "company" ? (
                    <select
                      value={String(catProfile[field] ?? "IOCL")}
                      onChange={(e) => setCatProfile((prev) => ({ ...prev, [field]: e.target.value }))}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="IOCL">IndianOil (IOCL)</option>
                      <option value="BPCL">Bharat Petroleum (BPCL)</option>
                      <option value="HPCL">Hindustan Petroleum (HPCL)</option>
                      <option value="Nayara">Nayara Energy</option>
                      <option value="Jio-bp">Jio-bp</option>
                      <option value="other">अन्य (Other)</option>
                    </select>
                  ) : field === "postedByType" ? (
                    <select
                      value={String(catProfile[field] ?? "dealer")}
                      onChange={(e) => setCatProfile((prev) => ({ ...prev, [field]: e.target.value }))}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="owner">मालिक (Owner — ₹0)</option>
                      <option value="dealer">प्रॉपर्टी डीलर / ब्रोकर (Dealer)</option>
                      <option value="builder">बिल्डर / डेवलपर (Builder)</option>
                    </select>
                  ) : (
                    <input
                      value={String(catProfile[field] ?? "")}
                      onChange={(e) => setCatProfile((prev) => ({ ...prev, [field]: e.target.value }))}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  )}
                </div>
                );
              })}
            </div>
          ) : questions[onboardStep].key === "uiTheme" ? (
            <TemplatePicker
              category={onboard.category}
              value={onboard.uiTheme}
              onPick={(id) => setOnboard({ ...onboard, uiTheme: id })}
            />
          ) : questions[onboardStep].key === "openingHours" ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setOnboard({ ...onboard, openingHours: "00:00-23:59" })}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                    onboard.openingHours === "00:00-23:59" || /24\s*[x*×/]?\s*7/i.test(onboard.openingHours)
                      ? "bg-[#0FA67A] text-white border-[#0FA67A]"
                      : "bg-emerald-50 text-emerald-900 border-emerald-200 hover:border-emerald-400"
                  }`}
                >
                  🕒 24/7 (24 घंटे खुला)
                </button>
                <button
                  type="button"
                  onClick={() => setOnboard({ ...onboard, openingHours: "09:00-21:00" })}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                    onboard.openingHours === "09:00-21:00"
                      ? "bg-[#0A5A72] text-white border-[#0A5A72]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400"
                  }`}
                >
                  🕘 सामान्य (09:00-21:00)
                </button>
              </div>
              <input
                value={onboard.openingHours}
                onChange={(e) => setOnboard({ ...onboard, openingHours: e.target.value })}
                placeholder={questions[onboardStep].placeholder}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm"
              />
              {(onboard.openingHours === "00:00-23:59" || /24\s*[x*×/]?\s*7/i.test(onboard.openingHours)) && (
                <p className="text-[11px] font-semibold text-emerald-700">
                  ✓ यह स्टोर / अस्पताल ग्राहकों को &quot;24 घंटे खुला (24/7)&quot; दिखेगा।
                </p>
              )}
            </div>
          ) : questions[onboardStep].key === "category" ? null : (
            <input
              value={onboard[questions[onboardStep].key as "name" | "ownerName" | "address" | "openingHours" | "morningCheckinTime"]}
              onChange={(e) =>
                setOnboard({ ...onboard, [questions[onboardStep].key]: e.target.value })
              }
              placeholder={questions[onboardStep].placeholder}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm"
            />
          )}
          {err && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold px-3 py-2 rounded-xl"
            >
              {err}
            </div>
          )}
          <div className="flex gap-2">
            {onboardStep > 0 && (
              <button
                type="button"
                onClick={() => {
                  setErr("");
                  setOnboardStep((s) => s - 1);
                  onboardCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="px-4 py-2.5 rounded-2xl border border-slate-300 text-xs font-bold cursor-pointer"
              >
                पीछे
              </button>
            )}
            {onboardStep < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  const key = questions[onboardStep].key;
                  if (key === "category" && !catPicked) {
                    setErr("पहले ऊपर से अपनी कैटेगरी चुनें (जैसे मेडिकल स्टोर, अस्पताल, क्लिनिक, एम्बुलेंस)।");
                    return;
                  }
                  if (key === "name" && onboard.name.trim().length < 2) {
                    setErr(`कृपया ${noun.label} का नाम (कम से कम 2 अक्षर) लिखें।`);
                    return;
                  }
                  if (key === "ownerName" && onboard.ownerName.trim().length < 2) {
                    setErr("कृपया मालिक / संचालक का नाम (कम से कम 2 अक्षर) लिखें।");
                    return;
                  }
                  if (key === "address" && onboard.address.trim().length < 3) {
                    setErr("कृपया पूरा पता (कम से कम 3 अक्षर) लिखें।");
                    return;
                  }
                  setErr("");
                  setOnboardStep((s) => s + 1);
                  // On phones the next question starts above the fold after a long category list.
                  onboardCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="flex-1 py-2.5 rounded-2xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                आगे बढ़ें
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={submitOnboarding}
                className="flex-1 py-2.5 rounded-2xl bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                रजिस्टर करें
              </button>
            )}
          </div>
          {questions[onboardStep].key === "categoryProfile" && onboardStep < questions.length - 1 && (
            <button
              type="button"
              onClick={() => {
                setErr("");
                setOnboardStep((s) => s + 1);
                onboardCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="w-full py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              अभी स्किप करें (बाद में जोड़ें) →
            </button>
          )}
        </div>
      )}

      {/* STEP 4: Ready Dashboard + Verification, free first month, then ₹99/month by UPI */}
      {step === "ready" && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-line shadow-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-base">आप लॉगिन हैं ({role === "shopkeeper" ? "दुकानदार" : "होलसेलर"})</h2>
              <button
                type="button"
                disabled={busy}
                onClick={handleVendorLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-xs font-bold text-slate-700 cursor-pointer transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                लॉगआउट
              </button>
            </div>
            <Link
              href={role === "shopkeeper" ? "/shopkeeper" : "/wholesaler"}
              className="flex items-center justify-between w-full px-4 py-3.5 rounded-2xl bg-slate-900 text-white font-bold text-sm"
            >
              <span>{role === "shopkeeper" ? "वॉइस-फ़र्स्ट दुकानदार ऐप खोलें" : "होलसेलर डैशबोर्ड खोलें"}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {role === "shopkeeper" && payState && (
            <div className="bg-white rounded-3xl border border-line shadow-card p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm flex items-center gap-1.5">
                  <IndianRupee className="w-4 h-4 text-teal-600" /> दुकान स्थिति व ₹{payState.monthlyFeeInr}/माह शुल्क
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]">
                  {payState.planStatus}
                </span>
              </div>

              {payState.planStatus === "pending_verification" && (
                <p className="text-slate-600 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-600" /> आपकी दुकान की जाँच बाकी है। जाँच पास होते ही दुकान 1 महीने के फ़्री ट्रायल पर लाइव होगी। उसके बाद ₹{payState.monthlyFeeInr}/माह।
                </p>
              )}

              {payState.planStatus === "rejected" && (
                <p className="text-red-700 font-semibold">
                  सत्यापन रद्द: {payState.verificationRejectionReason || "कृपया दस्तावेज़ सुधारें।"}
                </p>
              )}

              {payState.planStatus === "active" && (
                <p className="text-emerald-800 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> आपकी दुकान लाइव है!{" "}
                  {payState.paidUntil
                    ? payState.freeTrialUntil && payState.freeTrialUntil.slice(0, 10) === payState.paidUntil.slice(0, 10)
                      ? `फ़्री महीना ${payState.paidUntil.slice(0, 10)} तक, उसके बाद ₹${payState.monthlyFeeInr}/माह।`
                      : `वैधता: ${payState.paidUntil.slice(0, 10)}`
                    : ""}
                  {payState.visibility.expiringSoon && payState.visibility.daysUntilExpiry !== null && (
                    <span className="text-amber-700 ml-1">({payState.visibility.daysUntilExpiry} दिन में समाप्त)</span>
                  )}
                </p>
              )}

              {payState.planStatus === "payment_submitted" && (
                <p className="text-teal-800 font-semibold">
                  आपका UTR जाँच के लिए भेज दिया गया है। एडमिन मंज़ूरी पर दुकान लाइव हो जाएगी।
                </p>
              )}

              {(["verified_awaiting_payment", "expired"].includes(payState.planStatus) ||
                (payState.planStatus === "active" && payState.visibility.daysUntilExpiry !== null && payState.visibility.daysUntilExpiry <= 7)) && (
                <div className="space-y-3 pt-1">
                  <div className="bg-teal-50 border border-teal-200 rounded-2xl p-3 space-y-2">
                    <p className="font-bold text-slate-900">
                      {payState.planStatus === "active"
                        ? `दुकान लाइव रखने के लिए अगले महीने का ₹${payState.monthlyFeeInr} UPI से भुगतान करें:`
                        : `अब ₹${payState.monthlyFeeInr}/माह का UPI भुगतान करें:`}
                    </p>
                    {payState.upiQrUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={payState.upiQrUrl} alt="Platform UPI QR" className="w-40 h-40 mx-auto rounded-xl border border-line bg-white p-1" />
                    )}
                    {payState.upiId && <div className="text-center font-mono font-bold">{payState.upiId}</div>}
                    {payState.upiPayLink && (
                      <a href={payState.upiPayLink} className="block text-center py-2.5 rounded-xl bg-teal-600 text-white font-bold">
                        UPI से ₹{payState.monthlyFeeInr} भुगतान करें
                      </a>
                    )}
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setErr("");
                      const fd = new FormData();
                      fd.set("utr", utr);
                      if (screenshot) fd.set("screenshot", screenshot);
                      const res = await fetch("/api/shop/payment", { method: "POST", body: fd });
                      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; messageHi?: string };
                      if (res.ok && d.ok) {
                        setMsg(d.messageHi || "UTR सबमिट हो गया।");
                        setUtr("");
                        setScreenshot(null);
                        await loadPaymentState();
                      } else {
                        setErr(d.error || "UTR सबमिट नहीं हुआ।");
                      }
                    }}
                    className="space-y-2"
                  >
                    <input
                      value={utr}
                      onChange={(e) => setUtr(e.target.value)}
                      placeholder="12 अंकों का UTR नंबर दर्ज करें"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
                      required
                    />
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.pdf"
                      onChange={(e) => setScreenshot(e.target.files?.[0] || null)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                    />
                    <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-700 text-white font-bold cursor-pointer">
                      भुगतान पुष्टि के लिए भेजें
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
