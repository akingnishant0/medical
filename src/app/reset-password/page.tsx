"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, KeyRound, Eye, EyeOff, ArrowLeft } from "lucide-react";
import { useI18n } from "@/lib/i18n";

function readTokenRole(token: string): "buyer" | "shopkeeper" | "wholesaler" | null {
  try {
    const body = token.split(".")[0];
    if (!body) return null;
    const base64 = body.replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(atob(base64)) as { role?: string };
    if (json.role === "buyer" || json.role === "shopkeeper" || json.role === "wholesaler") {
      return json.role;
    }
    return null;
  } catch {
    return null;
  }
}

function ResetPasswordInner() {
  const { t } = useI18n();
  const params = useSearchParams();
  const token = params.get("token") || "";
  const role = useMemo(() => readTokenRole(token), [token]);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  const loginHref = role === "buyer" ? "/account" : "/vendor";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!token || !role) {
      setErr(t("पासवर्ड रीसेट लिंक अमान्य है।", "Invalid password reset link."));
      return;
    }
    if (newPassword.length < 8) {
      setErr(t("पासवर्ड कम से कम 8 अक्षर का होना चाहिए।", "Password must be at least 8 characters."));
      return;
    }
    if (newPassword !== confirmPassword) {
      setErr(t("दोनों पासवर्ड मेल नहीं खा रहे हैं।", "Passwords do not match."));
      return;
    }

    setBusy(true);
    try {
      const endpoint = role === "buyer" ? "/api/buyer/auth" : "/api/vendor/auth";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset_email_confirm",
          token,
          newPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErr(data.error || t("पासवर्ड रीसेट नहीं हो सका।", "Could not reset password."));
        return;
      }
      setDone(true);
    } catch {
      setErr(t("सर्वर से जुड़ने में दिक्कत आई।", "Network error. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-8 space-y-5">
      <Link
        href={loginHref}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[var(--navy)]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t("लॉगिन पेज पर वापस जाएँ", "Back to Login")}</span>
      </Link>

      <div className="bg-white rounded-3xl border border-[var(--border)] shadow-card p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-[#0A5A72]">
          <KeyRound className="w-6 h-6" />
          <h1 className="text-xl font-bold">{t("नया पासवर्ड सेट करें", "Set New Password")}</h1>
        </div>

        {done ? (
          <div className="space-y-4 text-center py-3">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-800">
              {t("आपका पासवर्ड सफलतापूर्वक बदल दिया गया है!", "Your password has been updated!")}
            </p>
            <Link
              href={loginHref}
              className="min-h-[44px] px-6 rounded-xl bg-[#0FA67A] text-white text-sm font-bold inline-flex items-center justify-center"
            >
              {t("नए पासवर्ड से लॉगिन करें", "Sign In Now")}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {err && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {err}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                {t("नया पासवर्ड (कम से कम 8 अक्षर)", "New Password (min 8 characters)")}
              </label>
              <div className="relative">
                <input
                  type={showPwd ? "text" : "password"}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 cursor-pointer"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0A5A72] mb-1">
                {t("पासवर्ड दोबारा लिखें", "Confirm New Password")}
              </label>
              <input
                type={showPwd ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !token || !role}
              className="w-full min-h-[46px] rounded-2xl bg-[#0FA67A] hover:bg-[#0B8763] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
            >
              {busy ? t("सेव हो रहा है...", "Saving...") : t("पासवर्ड बदलें", "Reset Password")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="max-w-md mx-auto h-64 rounded-3xl skeleton" />}>
      <ResetPasswordInner />
    </Suspense>
  );
}
