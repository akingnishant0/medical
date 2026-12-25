"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  User,
  ShoppingBag,
  ShieldCheck,
  LogOut,
  ArrowRight,
  Clock,
  CheckCircle2,
  Package,
  Truck,
  Store,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface BuyerProfile {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  consentAt: string | null;
}

interface SentList {
  id: string;
  shopId: string;
  shopName: string;
  shopArea: string;
  shopPhone: string;
  rawList: string;
  fulfillment: "pickup" | "delivery";
  eta: string;
  note: string;
  status: "sent" | "accepted" | "packing" | "ready" | "completed" | "rejected";
  shopNote: string | null;
  createdAt: string;
}

const STATUS_META: Record<SentList["status"], { hi: string; en: string; cls: string }> = {
  sent: { hi: "भेजी गई", en: "Sent", cls: "bg-[#E7F3F6] text-[#0A5A72]" },
  accepted: { hi: "मंज़ूर हुई", en: "Accepted", cls: "bg-sky-50 text-sky-800" },
  packing: { hi: "पैकिंग चालू", en: "Packing", cls: "bg-amber-50 text-amber-800" },
  ready: { hi: "तैयार है! ले जाएँ", en: "Ready for Pickup", cls: "bg-[#E3F6EF] text-[#0B8763]" },
  completed: { hi: "पूरी हुई", en: "Completed", cls: "bg-slate-100 text-slate-700" },
  rejected: { hi: "अस्वीकृत", en: "Rejected", cls: "bg-rose-50 text-rose-700" },
};

function AccountInner() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "";

  const [loading, setLoading] = useState(true);
  const [buyer, setBuyer] = useState<BuyerProfile | null>(null);
  const [lists, setLists] = useState<SentList[]>([]);

  const [mode, setMode] = useState<"otp" | "login" | "register" | "forgot">("login");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpStatus, setOtpStatus] = useState<{ available: boolean; labelHi: string }>({
    available: false,
    labelHi: "OTP भेजें",
  });
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetOtp, setResetOtp] = useState("");
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const [editName, setEditName] = useState("");
  const [nameSaved, setNameSaved] = useState("");

  const loadAccount = useCallback(async () => {
    try {
      const [sr, or] = await Promise.all([fetch("/api/buyer/session"), fetch("/api/buyer/otp")]);
      if (or.ok) {
        const od = (await or.json()) as { available?: boolean; labelHi?: string };
        const avail = od.available !== false;
        setOtpStatus({ available: avail, labelHi: od.labelHi || "OTP भेजें" });
        if (!avail) {
          setMode((cur) => (cur === "otp" ? "login" : cur));
        }
      }
      const sd = (await sr.json()) as { authenticated: boolean; buyer?: BuyerProfile };
      if (sd.authenticated && sd.buyer) {
        setBuyer(sd.buyer);
        setEditName(sd.buyer.name);
        const lr = await fetch("/api/lists");
        if (lr.ok) {
          const ld = (await lr.json()) as { lists: SentList[] };
          setLists(ld.lists || []);
        }
      } else {
        setBuyer(null);
        setLists([]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  const handleOtpSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await fetch("/api/buyer/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", phone }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        messageHi?: string;
        devPreviewOtp?: string;
      };
      if (!res.ok || !d.ok) {
        setErr(d.error || t("OTP भेजने में दिक्कत आई।", "Could not send OTP."));
        return;
      }
      setOtpSent(true);
      setMsg(d.devPreviewOtp ? `${d.messageHi || "OTP भेजा गया।"} (Dev: ${d.devPreviewOtp})` : d.messageHi || "OTP भेजा गया।");
    } catch {
      setErr(t("सर्वर से जुड़ने में दिक्कत आई — कृपया दोबारा कोशिश करें।", "Network error."));
    } finally {
      setBusy(false);
    }
  };

  const handleOtpVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await fetch("/api/buyer/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", phone, otp: otpCode.trim(), name: name || undefined }),
      });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !d.ok) {
        setErr(d.error || t("OTP गलत है।", "Invalid OTP."));
        return;
      }
      window.dispatchEvent(new Event("dy-auth-change"));
      if (nextUrl) {
        router.push(nextUrl);
        return;
      }
      await loadAccount();
    } catch {
      setErr(t("सर्वर से जुड़ने में दिक्कत आई — कृपया दोबारा कोशिश करें।", "Network error."));
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await fetch("/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", email, password }),
      });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !d.ok) {
        setErr(d.error || t("लॉगिन विफल रहा।", "Login failed."));
        return;
      }
      if (nextUrl && nextUrl.startsWith("/")) {
        router.push(nextUrl);
        return;
      }
      await loadAccount();
      window.dispatchEvent(new Event("dy-auth-changed"));
    } catch {
      setErr(t("सर्वर से जुड़ने में दिक्कत आई — कृपया दोबारा कोशिश करें।", "Network or server error. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await fetch("/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "register", name, phone, email, password }),
      });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !d.ok) {
        setErr(d.error || t("रजिस्ट्रेशन विफल रहा।", "Registration failed."));
        return;
      }
      if (nextUrl && nextUrl.startsWith("/")) {
        router.push(nextUrl);
        return;
      }
      await loadAccount();
      window.dispatchEvent(new Event("dy-auth-changed"));
    } catch {
      setErr(t("सर्वर से जुड़ने में दिक्कत आई — कृपया दोबारा कोशिश करें।", "Network or server error. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const actionName = otpStatus.available ? "reset_request" : "reset_email_request";
      const res = await fetch("/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: actionName, email }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        messageHi?: string;
        devPreviewOtp?: string;
        devPreviewUrl?: string;
      };
      if (!res.ok || !d.ok) {
        setErr(d.error || t("अनुरोध भेजने में दिक्कत आई।", "Could not send reset request."));
        return;
      }
      if (otpStatus.available) {
        setResetOtpSent(true);
        setMsg(
          d.devPreviewOtp
            ? `${d.messageHi || "OTP भेजा गया।"} (Dev OTP: ${d.devPreviewOtp})`
            : d.messageHi || t("अगर यह ईमेल पंजीकृत है, तो रजिस्टर्ड मोबाइल नंबर पर OTP भेजा गया है।", "If registered, an OTP was sent to your mobile.")
        );
      } else {
        setMsg(
          d.devPreviewUrl
            ? `${d.messageHi} (Dev Link: ${d.devPreviewUrl})`
            : d.messageHi || t("यदि यह ईमेल रजिस्टर्ड है, तो पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है।", "If this email is registered, a password reset link has been sent.")
        );
      }
    } catch {
      setErr(t("सर्वर से जुड़ने में दिक्कत आई — कृपया दोबारा कोशिश करें।", "Network or server error. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await fetch("/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset_confirm",
          email,
          otp: resetOtp.trim(),
          newPassword,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; messageHi?: string };
      if (!res.ok || !d.ok) {
        setErr(d.error || t("पासवर्ड रीसेट नहीं हो सका।", "Could not reset password."));
        return;
      }
      setMsg(d.messageHi || t("पासवर्ड बदल दिया गया। अब लॉगिन करें।", "Password updated. Please login."));
      setPassword("");
      setNewPassword("");
      setResetOtp("");
      setResetOtpSent(false);
      setMode("login");
    } catch {
      setErr(t("सर्वर से जुड़ने में दिक्कत आई — कृपया दोबारा कोशिश करें।", "Network or server error. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameSaved("");
    const res = await fetch("/api/buyer/session", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: editName }),
    });
    if (res.ok) {
      setNameSaved(t("नाम सेव हो गया ✓", "Name saved ✓"));
      await loadAccount();
      window.dispatchEvent(new Event("dy-auth-changed"));
    }
  };

  const logout = async () => {
    await fetch("/api/buyer/session", { method: "DELETE" });
    setBuyer(null);
    setLists([]);
    setPassword("");
    setMode("login");
  };

  if (loading) {
    return (
      <div className="max-w-xl mx-auto py-12 space-y-3">
        <div className="h-24 rounded-2xl skeleton" />
        <div className="h-44 rounded-2xl skeleton" />
      </div>
    );
  }

  if (!buyer) {
    return (
      <div className="max-w-md mx-auto space-y-5 py-4">
        <Link
          href="/vendor"
          className="block rounded-3xl border-2 border-[#0FA67A] bg-emerald-50 p-4 space-y-1 hover:bg-emerald-100 transition"
        >
          <span className="flex items-center gap-2 text-sm font-bold text-[#0A5A72]">
            <Store className="w-4 h-4 text-[#0FA67A]" />
            {t("दुकान, मेडिकल, अस्पताल या कोई व्यापार है?", "Own a shop, pharmacy, hospital or business?")}
          </span>
          <span className="block text-xs text-slate-700">
            {t(
              "यह पेज ग्राहकों के लिए है। अपना व्यापार जोड़ने के लिए यहाँ दबाएँ — पहले कैटेगरी चुनेंगे, फिर नाम।",
              "This page is for customers. Tap here to list your business: choose the category first, then the name."
            )}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0FA67A]">
            {t("अपना व्यापार जोड़ें →", "List your business →")}
          </span>
        </Link>
        <div className="bg-[#0A5A72] text-white rounded-3xl p-6 space-y-2 shadow-lift">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-xs font-bold text-emerald-100">
            <User className="w-3.5 h-3.5 text-[#0FA67A]" />
            {t("ग्राहक खाता", "Customer Account")}
          </span>
          <h1 className="text-2xl font-bold leading-snug">
            {mode === "register"
              ? t("नया ग्राहक रजिस्ट्रेशन", "New Customer Registration")
              : mode === "forgot"
              ? t("पासवर्ड रीसेट करें", "Reset Password")
              : t("ग्राहक लॉगिन", "Customer Login")}
          </h1>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            {t(
              "ईमेल और पासवर्ड से लॉगिन करके अपनी शॉपिंग लिस्ट सीधे नज़दीकी दुकानदार को भेजें — सामान पहुँचने से पहले पैक मिलेगा।",
              "Sign in with email and password to send your shopping list to nearby shops for advance packing."
            )}
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-[#D4E6EC] shadow-card p-6 space-y-4">
          {mode !== "forgot" && (
            <div className={`grid ${otpStatus.available ? "grid-cols-3" : "grid-cols-2"} gap-1.5 p-1 rounded-2xl bg-[#F3F8F9] border border-[#DDEAEF]`}>
              {otpStatus.available && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("otp");
                    setErr("");
                    setMsg("");
                  }}
                  className={`py-2 rounded-xl text-[11px] font-bold cursor-pointer transition ${
                    mode === "otp" ? "bg-[#0A5A72] text-white shadow-card" : "text-slate-600"
                  }`}
                >
                  {t("मोबाइल + OTP", "Mobile + OTP")}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErr("");
                  setMsg("");
                }}
                className={`py-2 rounded-xl text-[11px] font-bold cursor-pointer transition ${
                  mode === "login" ? "bg-[#0A5A72] text-white shadow-card" : "text-slate-600"
                }`}
              >
                {t("ईमेल + पासवर्ड", "Email + Pass")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErr("");
                  setMsg("");
                }}
                className={`py-2 rounded-xl text-[11px] font-bold cursor-pointer transition ${
                  mode === "register" ? "bg-[#0A5A72] text-white shadow-card" : "text-slate-600"
                }`}
              >
                {t("रजिस्टर", "Register")}
              </button>
            </div>
          )}

          {mode === "otp" && (
            <form onSubmit={otpSent ? handleOtpVerify : handleOtpSend} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                  {t("10 अंकों का मोबाइल नंबर", "10-digit Mobile Number")}
                </label>
                <input
                  type="tel"
                  required
                  disabled={otpSent}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98970XXXXX"
                  className="w-full rounded-xl border border-[#D4E6EC] px-3.5 py-2.5 text-sm outline-none focus:border-[#0FA67A]"
                />
              </div>
              {otpSent && (
                <div>
                  <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                    {t("6 अंकों का OTP", "6-digit OTP")}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="••••••"
                    className="w-full rounded-xl border border-[#D4E6EC] px-3.5 py-2.5 text-sm font-mono tracking-widest outline-none focus:border-[#0FA67A]"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={busy || (!otpSent && !otpStatus.available)}
                className="w-full py-3 rounded-xl bg-[#0FA67A] hover:bg-[#0B8763] disabled:opacity-60 text-white font-bold text-sm cursor-pointer transition"
              >
                {busy
                  ? t("कृपया प्रतीक्षा करें…", "Please wait…")
                  : otpSent
                  ? t("OTP सत्यापित करें", "Verify OTP")
                  : otpStatus.available
                  ? t("OTP भेजें", "Send OTP")
                  : otpStatus.labelHi}
              </button>
              {!otpStatus.available && (
                <button
                  type="button"
                  onClick={() => setMode("login")}
                  className="w-full text-xs font-semibold text-[#0A5A72] underline cursor-pointer"
                >
                  {t("ईमेल + पासवर्ड से लॉगिन करें", "Login with Email + Password")}
                </button>
              )}
            </form>
          )}

          {err && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {err}
            </div>
          )}
          {msg && (
            <div className="p-3 rounded-xl bg-[#E3F6EF] border border-[#0FA67A]/30 text-xs font-semibold text-[#0B8763]">
              {msg}
            </div>
          )}

          {mode === "login" && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#0A5A72] mb-1.5">
                  {t("ईमेल आईडी", "Email ID")}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-[#D4E6EC] px-3.5 py-2.5 text-sm outline-none focus:border-[#0FA67A]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0A5A72] mb-1.5">
                  {t("पासवर्ड", "Password")}
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-xl border border-[#D4E6EC] px-3.5 py-2.5 text-sm outline-none focus:border-[#0FA67A]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-[#0FA67A] hover:bg-[#0B8763] disabled:opacity-60 text-white font-bold text-sm cursor-pointer transition"
              >
                {busy ? t("जाँच रहे हैं…", "Signing in…") : t("लॉगिन करें", "Sign In")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("forgot");
                  setErr("");
                  setMsg("");
                }}
                className="w-full text-xs font-semibold text-[#0A5A72] hover:text-[#0FA67A] cursor-pointer"
              >
                {t("पासवर्ड भूल गए? (Forgot Password)", "Forgot Password?")}
              </button>
            </form>
          )}

          {mode === "register" && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                  {t("पूरा नाम", "Full Name")}
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("जैसे: अमित वर्मा", "e.g. Amit Verma")}
                  className="w-full rounded-xl border border-[#D4E6EC] px-3.5 py-2.5 text-sm outline-none focus:border-[#0FA67A]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                  {t("मोबाइल नंबर (10 अंक)", "Mobile Number (10 digits)")}
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98970XXXXX"
                  className="w-full rounded-xl border border-[#D4E6EC] px-3.5 py-2.5 text-sm outline-none focus:border-[#0FA67A]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                  {t("ईमेल आईडी", "Email ID")}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-[#D4E6EC] px-3.5 py-2.5 text-sm outline-none focus:border-[#0FA67A]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                  {t("पासवर्ड (कम से कम 8 अक्षर)", "Password (min 8 characters)")}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-xl border border-[#D4E6EC] px-3.5 py-2.5 text-sm outline-none focus:border-[#0FA67A]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-[#0A5A72] hover:bg-[#074457] disabled:opacity-60 text-white font-bold text-sm cursor-pointer transition"
              >
                {busy ? t("खाता बना रहे हैं…", "Creating account…") : t("रजिस्टर करें", "Create Account")}
              </button>
            </form>
          )}

          {mode === "forgot" && (
            <form
              onSubmit={resetOtpSent ? handleResetConfirm : handleResetRequest}
              className="space-y-3.5"
            >
              <div>
                <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                  {t("रजिस्टर्ड ईमेल आईडी", "Registered Email ID")}
                </label>
                <input
                  type="email"
                  required
                  disabled={resetOtpSent}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-[#D4E6EC] px-3.5 py-2.5 text-sm outline-none focus:border-[#0FA67A]"
                />
              </div>
              {resetOtpSent && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                      {t("मोबाइल पर आया 6 अंकों का OTP", "6-digit OTP sent to mobile")}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      required
                      value={resetOtp}
                      onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, ""))}
                      placeholder="6 अंकों का OTP"
                      className="w-full rounded-xl border border-[#D4E6EC] px-3.5 py-2.5 text-sm font-mono tracking-widest outline-none focus:border-[#0FA67A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                      {t("नया पासवर्ड (कम से कम 8 अक्षर)", "New Password (min 8 characters)")}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full rounded-xl border border-[#D4E6EC] px-3.5 py-2.5 text-sm outline-none focus:border-[#0FA67A]"
                    />
                  </div>
                </>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-[#0A5A72] hover:bg-[#074457] disabled:opacity-60 text-white font-bold text-sm cursor-pointer transition"
              >
                {busy
                  ? t("प्रक्रिया चल रही है…", "Please wait…")
                  : resetOtpSent
                  ? t("OTP सत्यापित करें और पासवर्ड बदलें", "Verify OTP & Reset Password")
                  : otpStatus.available
                  ? t("रजिस्टर्ड मोबाइल पर OTP भेजें", "Send OTP to Registered Mobile")
                  : t("ईमेल पर रीसेट लिंक भेजें", "Send Reset Link to Email")}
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
                  className="w-full text-xs font-semibold text-[#5A677D] cursor-pointer"
                >
                  {t("ईमेल बदलें / दोबारा OTP भेजें", "Change email / resend OTP")}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setResetOtpSent(false);
                  setResetOtp("");
                  setErr("");
                }}
                className="w-full text-xs font-semibold text-slate-500 hover:text-[#0A5A72] cursor-pointer"
              >
                {t("← लॉगिन पर वापस जाएँ", "← Back to login")}
              </button>
            </form>
          )}

          <div className="pt-3 border-t border-[#DDEAEF] flex items-center justify-between text-[11.5px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0FA67A]" />
              {t("DPDP सुरक्षित", "DPDP Protected")}
            </span>
            <Link href="/vendor" className="font-bold text-[#0A5A72] hover:text-[#0FA67A] inline-flex items-center gap-1">
              <Store className="w-3.5 h-3.5" />
              {t("दुकानदार / होलसेलर लॉगिन", "Vendor Login")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-8">
      <div className="bg-[#0A5A72] text-white rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4 shadow-lift">
        <div className="space-y-1">
          <div className="text-xs font-bold text-emerald-200">{t("स्वागत है", "Welcome back")}</div>
          <h1 className="text-2xl font-bold">{buyer.name}</h1>
          <p className="text-xs text-slate-300 font-mono">{buyer.phone}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/search"
            className="px-4 py-2.5 rounded-xl bg-[#0FA67A] hover:bg-[#0B8763] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ShoppingBag className="w-4 h-4" />
            {t("नई लिस्ट भेजें", "Send new list")}
          </Link>
          <button
            type="button"
            onClick={logout}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {t("लॉगआउट", "Logout")}
          </button>
        </div>
      </div>

      {/* A business owner who signed up here by mistake needs the business signup instead. */}
      <Link
        href="/vendor"
        className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0FA67A] bg-emerald-50 p-4 hover:bg-emerald-100 transition"
      >
        <span className="space-y-0.5">
          <span className="flex items-center gap-2 text-sm font-bold text-[#0A5A72]">
            <Store className="w-4 h-4 text-[#0FA67A]" />
            {t("दुकान, मेडिकल या अस्पताल जोड़ना है?", "Want to list a shop, pharmacy or hospital?")}
          </span>
          <span className="block text-xs text-slate-700">
            {t(
              "यह ग्राहक खाता है। व्यापार के लिए अलग रजिस्ट्रेशन होता है — पहले कैटेगरी, फिर नाम।",
              "This is a customer account. Businesses register separately: category first, then name."
            )}
          </span>
        </span>
        <span className="shrink-0 text-xs font-bold text-white bg-[#0FA67A] rounded-xl px-3 py-2">
          {t("व्यापार जोड़ें", "List business")}
        </span>
      </Link>

      {/* Edit Name */}
      <form
        onSubmit={saveName}
        className="bg-white rounded-2xl border border-[#D4E6EC] shadow-card p-4 flex flex-wrap items-end gap-3"
      >
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-bold text-[#0A5A72] mb-1">
            {t("दुकानदार को दिखने वाला आपका नाम", "Your name shown to shops")}
          </label>
          <input
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            className="w-full rounded-xl border border-[#D4E6EC] px-3 py-2 text-sm outline-none focus:border-[#0FA67A]"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-[#0A5A72] text-white text-xs font-bold cursor-pointer"
        >
          {t("नाम अपडेट करें", "Save name")}
        </button>
        {nameSaved && <span className="text-xs font-bold text-[#0B8763]">{nameSaved}</span>}
      </form>

      {/* Sent Shopping Lists */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#0A5A72] flex items-center gap-2">
            <Package className="w-5 h-5 text-[#0FA67A]" />
            {t("मेरी भेजी हुई पैकिंग लिस्ट", "My Sent Packing Lists")}
          </h2>
          <button
            type="button"
            onClick={() => void loadAccount()}
            className="text-xs font-bold text-[#0A5A72] hover:text-[#0FA67A] cursor-pointer"
          >
            {t("रिफ्रेश करें", "Refresh")}
          </button>
        </div>

        {lists.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#D4E6EC] p-8 text-center space-y-3">
            <p className="text-sm text-slate-600">
              {t(
                "आपने अभी किसी दुकान को लिस्ट नहीं भेजी है।",
                "You haven't sent any shopping list to a shop yet."
              )}
            </p>
            <Link
              href="/search"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0FA67A] text-white text-xs font-bold"
            >
              {t("शॉपिंग लिस्ट खोजें और भेजें", "Search & send a list")} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {lists.map((l) => {
              const st = STATUS_META[l.status] || STATUS_META.sent;
              return (
                <div
                  key={l.id}
                  className="bg-white rounded-2xl border border-[#D4E6EC] shadow-card p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-base text-[#0A5A72]">{l.shopName}</h3>
                      <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          {l.fulfillment === "delivery" ? (
                            <Truck className="w-3.5 h-3.5" />
                          ) : (
                            <Store className="w-3.5 h-3.5" />
                          )}
                          {l.fulfillment === "delivery"
                            ? t("होम डिलीवरी", "Home delivery")
                            : t("दुकान से पिकअप", "Store pickup")}
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> {l.eta}
                        </span>
                      </p>
                    </div>
                    <span className={`text-xs font-bold px-3 py-1 rounded-full ${st.cls}`}>
                      {lang === "hi" ? st.hi : st.en}
                    </span>
                  </div>

                  <div className="bg-[#F3F8F9] rounded-xl p-3 text-xs text-[#1E3440] whitespace-pre-wrap">
                    {l.rawList}
                  </div>

                  {l.shopNote && (
                    <div className="p-2.5 rounded-xl bg-[#E3F6EF] text-[#0B8763] text-xs font-semibold flex items-start gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {t("दुकानदार का संदेश:", "Shop reply:")} {l.shopNote}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="text-center text-xs text-slate-500">
        <Link href="/privacy" className="underline hover:text-[#0A5A72]">
          {t("DPDP गोपनीयता और अपना डेटा हटाएँ", "DPDP Privacy & Delete My Data")}
        </Link>
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-xl mx-auto py-12">
          <div className="h-48 rounded-2xl skeleton" />
        </div>
      }
    >
      <AccountInner />
    </Suspense>
  );
}
