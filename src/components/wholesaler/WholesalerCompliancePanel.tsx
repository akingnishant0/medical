"use client";

import { useState } from "react";
import Link from "next/link";
import { ShieldCheck, ShieldAlert, Camera } from "lucide-react";

export interface WholesalerComplianceView {
  drugLicense20b: string | null;
  drugLicense21b: string | null;
  drugLicenseValidTill: string | null;
  gstin: string | null;
  licenceHolderName: string | null;
  pharmacistName: string | null;
  pharmacistRegNo: string | null;
  address: string | null;
  pincode: string | null;
  status: "not_submitted" | "submitted" | "verified" | "rejected";
  verifiedAt: string | null;
  rejectionReason: string | null;
  vendorPhotoUrl: string | null;
  licencePhotoUrl: string | null;
  medicine: boolean;
  missing: string[];
}

const STATUS_UI: Record<WholesalerComplianceView["status"], { label: string; cls: string }> = {
  not_submitted: { label: "जानकारी नहीं भरी", cls: "bg-slate-100 text-slate-700" },
  submitted: { label: "एडमिन जाँच बाकी", cls: "bg-amber-50 text-amber-800" },
  verified: { label: "✓ एडमिन से सत्यापित", cls: "bg-emerald-50 text-emerald-700" },
  rejected: { label: "सुधार के लिए लौटाया गया", cls: "bg-red-50 text-red-700" },
};

type FormState = {
  drugLicense20b: string;
  drugLicense21b: string;
  drugLicenseValidTill: string;
  gstin: string;
  licenceHolderName: string;
  pharmacistName: string;
  pharmacistRegNo: string;
  address: string;
  pincode: string;
};

function toForm(c: WholesalerComplianceView): FormState {
  return {
    drugLicense20b: c.drugLicense20b || "",
    drugLicense21b: c.drugLicense21b || "",
    drugLicenseValidTill: c.drugLicenseValidTill || "",
    gstin: c.gstin || "",
    licenceHolderName: c.licenceHolderName || "",
    pharmacistName: c.pharmacistName || "",
    pharmacistRegNo: c.pharmacistRegNo || "",
    address: c.address || "",
    pincode: c.pincode || "",
  };
}

export function WholesalerCompliancePanel({
  wholesalerId,
  compliance,
  onSaved,
  flash,
}: {
  wholesalerId: string;
  compliance: WholesalerComplianceView;
  onSaved: () => Promise<void> | void;
  flash: (msg: string) => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(compliance));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<"vendor" | "licence" | null>(null);
  const status = STATUS_UI[compliance.status];

  const field = (key: keyof FormState, label: string, opts: { placeholder?: string; type?: string; mono?: boolean } = {}) => (
    <label className="block text-xs space-y-1">
      <span className="font-semibold text-slate-700">{label}</span>
      <input
        type={opts.type || "text"}
        value={form[key]}
        placeholder={opts.placeholder}
        onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))}
        className={`w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-sm ${opts.mono ? "font-mono uppercase" : ""}`}
      />
    </label>
  );

  const upload = async (kind: "vendor" | "licence", file: File | undefined) => {
    if (!file) return;
    setUploading(kind);
    const fd = new FormData();
    fd.append("photo", file);
    const res = await fetch(`/api/wholesaler/photo/${encodeURIComponent(wholesalerId)}/${kind}`, {
      method: "POST",
      body: fd,
    }).catch(() => null);
    setUploading(null);
    if (!res || !res.ok) {
      const e = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : {};
      flash(e.error || "फ़ोटो अपलोड नहीं हुई, दोबारा कोशिश करें।");
      return;
    }
    flash(kind === "vendor" ? "विक्रेता की फ़ोटो सेव हो गई।" : "लाइसेंस की फ़ोटो सेव हो गई।");
    await onSaved();
  };

  const photoBox = (kind: "vendor" | "licence", label: string, url: string | null) => (
    <div className="space-y-1.5">
      <div className="text-xs font-semibold text-slate-700">{label}</div>
      {url ? (
        <img src={url} alt={label} className="w-24 h-24 rounded-xl object-cover border border-slate-200" />
      ) : (
        <div className="w-24 h-24 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-slate-400">
          <Camera className="w-6 h-6" />
        </div>
      )}
      <label className="inline-flex items-center px-3 py-1.5 rounded-lg bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer">
        {uploading === kind ? "अपलोड हो रही है..." : url ? "फ़ोटो बदलें" : "फ़ोटो लगाएँ"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          disabled={uploading !== null}
          onChange={(e) => void upload(kind, e.target.files?.[0])}
        />
      </label>
    </div>
  );

  return (
    <section id="licence" className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-sm flex items-center gap-2">
          {compliance.status === "verified" ? (
            <ShieldCheck className="w-4 h-4 text-[#0FA67A]" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-amber-600" />
          )}
          लाइसेंस, GSTIN और फ़ोटो
        </h2>
        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${status.cls}`}>{status.label}</span>
      </div>

      {compliance.status === "rejected" && compliance.rejectionReason && (
        <p className="text-xs rounded-xl bg-red-50 border border-red-200 text-red-800 p-2.5">
          एडमिन ने लौटाया: {compliance.rejectionReason}
        </p>
      )}
      <p className="text-xs text-slate-600">
        {compliance.medicine
          ? "दवा के थोक काम के लिए Form 20B और 21B लाइसेंस, GSTIN, लाइसेंस की फ़ोटो और आपकी फ़ोटो ज़रूरी है। एडमिन की जाँच के बाद ही आपके पेज पर \"सत्यापित\" दिखेगा।"
          : "GSTIN, लाइसेंस होल्डर का नाम और आपकी फ़ोटो भरें। एडमिन की जाँच के बाद ही आपके पेज पर \"सत्यापित\" दिखेगा।"}
      </p>
      {compliance.missing.length > 0 && (
        <p className="text-xs text-amber-800">अभी बाकी: {compliance.missing.join(", ")}</p>
      )}

      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          const res = await fetch("/api/wholesaler/dashboard", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "save_compliance", ...form }),
          }).catch(() => null);
          setSaving(false);
          if (!res || !res.ok) {
            const err = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : {};
            flash(err.error || "जानकारी सेव नहीं हुई, दोबारा कोशिश करें।");
            return;
          }
          flash("जानकारी सेव हो गई और एडमिन की जाँच में भेज दी गई।");
          await onSaved();
        }}
      >
        <div className="grid sm:grid-cols-2 gap-3">
          {field("licenceHolderName", "लाइसेंस होल्डर का नाम *")}
          {field("gstin", "GSTIN (वैकल्पिक — अभी स्किप कर सकते हैं)", { placeholder: "09ABCDE1234F1Z5", mono: true })}
          {field("drugLicense20b", compliance.medicine ? "ड्रग लाइसेंस Form 20B *" : "ड्रग लाइसेंस Form 20B", { mono: true })}
          {field("drugLicense21b", compliance.medicine ? "ड्रग लाइसेंस Form 21B *" : "ड्रग लाइसेंस Form 21B", { mono: true })}
          {field("drugLicenseValidTill", "लाइसेंस वैध तारीख़ तक", { type: "date" })}
          {field("pharmacistName", compliance.medicine ? "फ़ार्मासिस्ट / सक्षम व्यक्ति का नाम *" : "फ़ार्मासिस्ट / सक्षम व्यक्ति का नाम")}
          {field("pharmacistRegNo", "फ़ार्मासिस्ट रजिस्ट्रेशन नंबर")}
          {field("pincode", "पिनकोड", { placeholder: "6 अंक" })}
        </div>
        {field("address", "दुकान / गोदाम का पूरा पता")}
        <div className="flex flex-wrap gap-6">
          {photoBox("vendor", "विक्रेता (आपकी) फ़ोटो", compliance.vendorPhotoUrl)}
          {photoBox("licence", "ड्रग लाइसेंस की फ़ोटो", compliance.licencePhotoUrl)}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 rounded-xl bg-[#0A5A72] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
          >
            {saving ? "सेव हो रहा है..." : "सेव करें और जाँच के लिए भेजें"}
          </button>
          <Link
            href="/wholesaler"
            className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center"
          >
            अभी स्किप करें (बाद में भरें) →
          </Link>
        </div>
      </form>
    </section>
  );
}
