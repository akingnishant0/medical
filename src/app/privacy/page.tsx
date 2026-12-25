"use client";

import { useState } from "react";
import { Shield, Trash2 } from "lucide-react";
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
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="bg-white rounded-2xl border border-teal-200 p-5 space-y-3">
        <div className="flex items-center gap-2 text-teal-800">
          <Shield className="w-6 h-6" />
          <h1 className="text-xl font-bold">{t("गोपनीयता व डेटा सुरक्षा (DPDP Act)", "Privacy & Data Protection (DPDP Act)")}</h1>
        </div>
        <ul className="text-sm text-slate-700 space-y-2 list-disc list-inside leading-relaxed">
          <li>{t("हर ग्राहक, दुकानदार और थोक व्यापारी से स्पष्ट सहमति ली जाती है और समय दर्ज किया जाता है।", "Explicit consent is collected and timestamped for buyers, shopkeepers, and wholesalers.")}</li>
          <li>{t("ग्राहक की सटीक लोकेशन केवल लाइव खोज के लिए उपयोग होती है; लॉग में केवल मोटा इलाका / ग्रिड सेल रहता है।", "Precise location is only used for live search; logs store coarse area/grid cell only.")}</li>
          <li>{t("किसी दुकान की बिक्री, स्टॉक संख्या और उधार खाता कभी भी दूसरी दुकान या थोक व्यापारी को नहीं दिखता।", "A shop's sales, exact stock counts, and khata are never visible to other shops or wholesalers.")}</li>
          <li>{t("प्रायोजित परिणाम हमेशा साफ़ तौर पर 'प्रायोजित' लेबल के साथ दिखते हैं।", "Sponsored results are always clearly labelled 'प्रायोजित'.")}</li>
        </ul>
      </div>

      <form onSubmit={handleDelete} className="bg-white rounded-2xl border border-red-200 p-5 space-y-3">
        <div className="flex items-center gap-2 text-red-700">
          <Trash2 className="w-5 h-5" />
          <h2 className="font-bold text-base">{t("मेरा डेटा हटाएँ (Delete My Data)", "Delete My Data")}</h2>
        </div>
        <p className="text-xs text-slate-600">
          {t(
            "दुकानदार/थोक व्यापारी WhatsApp पर भी 'मेरा डेटा हटाओ' लिखकर डेटा हटा सकते हैं।",
            "Shopkeepers/wholesalers can also send 'delete my data' / 'मेरा डेटा हटाओ' on WhatsApp."
          )}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <select value={userType} onChange={(e) => setUserType(e.target.value as typeof userType)} className="rounded-xl border border-slate-300 px-3 py-2">
            <option value="buyer">{t("ग्राहक (Buyer)", "Buyer")}</option>
            <option value="shopkeeper">{t("दुकानदार (Shopkeeper)", "Shopkeeper")}</option>
            <option value="wholesaler">{t("थोक व्यापारी (Wholesaler)", "Wholesaler")}</option>
          </select>
          <input
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder={t("फ़ोन नंबर या आईडी", "Phone number or ID")}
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
