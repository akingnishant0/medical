"use client";

import { useState } from "react";
import Link from "next/link";
import { Shield, Trash2, FileText, Phone } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { revokeAnalyticsConsent } from "@/lib/analytics";

export default function PrivacyPage() {
  const { t } = useI18n();
  const [userType, setUserType] = useState<"buyer" | "shopkeeper" | "wholesaler">("buyer");
  const [identifier, setIdentifier] = useState("");
  const [msg, setMsg] = useState("");

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    const res = await fetch("/api/privacy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", userType, identifier }),
    });
    const d = (await res.json()) as { messageHi?: string; messageEn?: string; error?: string };
    if (res.ok) {
      if (userType === "buyer") {
        window.localStorage.removeItem("medical_app_buyer_id");
        revokeAnalyticsConsent();
      }
      setMsg(t(d.messageHi || "डेटा हटा दिया गया।", d.messageEn || "Data deleted."));
      setIdentifier("");
    } else {
      setMsg(d.error || "Failed");
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-10">
      <div className="bg-white rounded-3xl border border-teal-200 p-6 space-y-4 shadow-card">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-teal-800">
            <Shield className="w-6 h-6" />
            <h1 className="text-xl font-bold">
              {t("गोपनीयता नीति और डेटा सुरक्षा (MediList • DPDP Act)", "Privacy Policy & Data Protection (MediList • DPDP Act)")}
            </h1>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            {t("अंतिम अपडेट: 26 दिसंबर 2026", "Last updated: 26 Dec 2026")}
          </span>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">
          {t(
            "MediList (medilist.in) भारत के Digital Personal Data Protection (DPDP) Act के तहत आपकी व्यक्तिगत और स्वास्थ्य जानकारी की सुरक्षा के लिए प्रतिबद्ध है।",
            "MediList (medilist.in) is committed to protecting your personal and healthcare data in accordance with India's Digital Personal Data Protection (DPDP) Act."
          )}
        </p>

        <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <div>
            <h2 className="font-bold text-slate-900">
              {t("1. हम कौन-सा डेटा लेते हैं", "1. Data We Collect")}
            </h2>
            <ul className="list-disc list-inside space-y-1 mt-1">
              <li>
                {t(
                  "मरीज़ / ग्राहक: केवल खोजे गए इलाक़े का मोटा ग्रिड (coarse area), नाम/फ़ोन (जब आप अपॉइंटमेंट, बुकिंग या पर्चा अपलोड करते हैं) और स्पष्ट सहमति का समय।",
                  "Patients / Customers: coarse area/grid cell for nearby search, and name/phone only when you submit an inquiry, booking, or prescription with explicit consent."
                )}
              </li>
              <li>
                {t(
                  "मेडिकल स्टोर, अस्पताल, क्लिनिक व होलसेलर: बिज़नेस का नाम, पता, संपर्क नंबर, ईमेल, लाइसेंस नंबर (Drug Licence / CEA / GSTIN) और सत्यापन दस्तावेज़।",
                  "Medical Stores, Hospitals, Clinics & Wholesalers: business name, address, contact details, email, licence numbers (Drug Licence / CEA / GSTIN), and verification documents."
                )}
              </li>
            </ul>
          </div>

          <div>
            <h2 className="font-bold text-slate-900">
              {t("2. स्वास्थ्य, पर्चा और बिज़नेस गोपनीयता", "2. Health, Prescription & Store Privacy")}
            </h2>
            <ul className="list-disc list-inside space-y-1 mt-1">
              <li>
                {t(
                  "आधार, PAN, निजी लाइसेंस दस्तावेज़, और पर्चे (prescriptions) निजी स्टोरेज में सुरक्षित रहते हैं और कभी भी पब्लिक पेज पर नहीं दिखाए जाते।",
                  "Aadhaar, PAN, private licence files, and prescriptions are stored in private storage and are never exposed on public pages."
                )}
              </li>
              <li>
                {t(
                  "किसी मेडिकल स्टोर की बिक्री, बिलिंग, स्टॉक संख्या या उधार खाता कभी भी दूसरे स्टोर या थोक विक्रेता को नहीं दिखता।",
                  "A store's sales, billing, exact stock counts, or khata are never visible to other stores or wholesalers."
                )}
              </li>
              <li>
                {t(
                  "एनालिटिक्स (GA4/GTM) केवल आपकी अनुमति (Consent) के बाद ही सक्रिय होता है और इसमें कभी भी मेडिकल जानकारी या फ़ोन नंबर नहीं भेजे जाते।",
                  "Analytics (GA4/GTM) activates only after your consent and never receives medical details or personal phone numbers."
                )}
              </li>
            </ul>
          </div>

          <div>
            <h2 className="font-bold text-slate-900">
              {t("3. शिकायत व सहायता (Grievance / Contact)", "3. Grievance & Contact")}
            </h2>
            <p className="mt-1">
              {t(
                "डेटा सुधार, अनक्लेम्ड लिस्टिंग हटाने या गोपनीयता से जुड़े किसी भी सवाल के लिए संपर्क करें:",
                "For data correction, unclaimed listing removal, or privacy questions, contact us:"
              )}{" "}
              <a href="tel:+918527534903" className="font-bold text-[#0A5A72] hover:underline inline-flex items-center gap-1">
                <Phone className="w-3.5 h-3.5" /> +91 85275 34903
              </a>{" "}
              •{" "}
              <Link href="/support" className="font-bold text-[#0A5A72] hover:underline">
                {t("सपोर्ट फ़ॉर्म", "Support Form")}
              </Link>
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-3 text-xs font-bold">
          <Link href="/terms" className="inline-flex items-center gap-1.5 text-[#0A5A72] hover:underline">
            <FileText className="w-4 h-4" />
            {t("नियम और शर्तें पढ़ें (Terms & Conditions)", "Read Terms & Conditions")}
          </Link>
        </div>
      </div>

      <form onSubmit={handleDelete} className="bg-white rounded-3xl border border-red-200 p-6 space-y-3 shadow-card">
        <div className="flex items-center gap-2 text-red-700">
          <Trash2 className="w-5 h-5" />
          <h2 className="font-bold text-base">{t("मेरा डेटा हटाएँ (Delete My Data)", "Delete My Data")}</h2>
        </div>
        <p className="text-xs text-slate-600">
          {t(
            "आप अपने खाते और उससे जुड़े व्यक्तिगत डेटा को यहाँ से स्थायी रूप से हटा सकते हैं। (अनिवार्य ऑडिट लॉग से व्यक्तिगत पहचान हटाकर सुरक्षित रखा जाता है।)",
            "You can permanently delete your account and associated personal data here. (Required audit logs are retained in redacted form without personal identifiers.)"
          )}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <select value={userType} onChange={(e) => setUserType(e.target.value as typeof userType)} className="rounded-xl border border-slate-300 px-3 py-2">
            <option value="buyer">{t("ग्राहक / मरीज़ (Buyer)", "Patient / Buyer")}</option>
            <option value="shopkeeper">{t("मेडिकल स्टोर / अस्पताल (Shopkeeper)", "Medical Store / Hospital")}</option>
            <option value="wholesaler">{t("थोक विक्रेता (Wholesaler)", "Wholesaler")}</option>
          </select>
          <input
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder={t("रजिस्टर्ड फ़ोन नंबर या आईडी", "Registered phone number or ID")}
            className="rounded-xl border border-slate-300 px-3 py-2"
            required
          />
        </div>
        <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer">
          {t("मेरा डेटा स्थायी रूप से हटाएँ", "Permanently Delete My Data")}
        </button>
        {msg && <p className="text-xs font-semibold text-teal-800">{msg}</p>}
      </form>
    </div>
  );
}
