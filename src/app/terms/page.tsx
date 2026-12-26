"use client";

import Link from "next/link";
import { FileText, ShieldCheck, AlertTriangle, Phone, ArrowLeft } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export default function TermsPage() {
  const { t } = useI18n();

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-10">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[var(--navy)]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t("होम पर वापस जाएँ", "Back to Home")}</span>
      </Link>

      <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-5 shadow-card">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-[#0A5A72]">
            <FileText className="w-6 h-6" />
            <h1 className="text-xl font-bold">
              {t("नियम और शर्तें (Terms & Conditions — MediList)", "Terms & Conditions — MediList (medilist.in)")}
            </h1>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            {t("अंतिम अपडेट: 26 दिसंबर 2026", "Last updated: 26 Dec 2026")}
          </span>
        </div>

        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong>{t("चिकित्सा अस्वीकरण (Medical Disclaimer):", "Medical Disclaimer:")}</strong>{" "}
            {t(
              "MediList (medilist.in) कोई ऑनलाइन फ़ार्मेसी या डॉक्टर नहीं है। हम सीधे दवा नहीं बेचते और न ही कोई चिकित्सीय सलाह देते हैं। किसी भी दवा की खुराक या इलाज के लिए हमेशा योग्य डॉक्टर या रजिस्टर्ड फ़ार्मासिस्ट से सलाह लें। इमरजेंसी में तुरंत 108 पर कॉल करें।",
              "MediList (medilist.in) is a discovery and information platform, not an online pharmacy or medical provider. We do not sell medicines directly or offer medical advice. Always consult a qualified doctor or registered pharmacist before taking any medicine. In an emergency, call 108 immediately."
            )}
          </div>
        </div>

        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <section>
            <h2 className="font-bold text-slate-900">
              {t("1. प्लेटफ़ॉर्म की भूमिका (Platform Scope)", "1. Platform Scope")}
            </h2>
            <p className="mt-1">
              {t(
                "MediList मरीज़ों को नज़दीकी मेडिकल स्टोर, जन औषधि केंद्र, अस्पताल, क्लिनिक, पैथोलॉजी लैब और एम्बुलेंस खोजने और उनसे सीधे संपर्क करने की सुविधा देता है। मरीज़ों से कोई प्लेटफ़ॉर्म शुल्क या कमीशन नहीं लिया जाता।",
                "MediList helps patients discover nearby medical stores, Jan Aushadhi Kendras, hospitals, clinics, diagnostic labs, and ambulances and contact them directly. Patients are charged zero platform fee or commission."
              )}
            </p>
          </section>

          <section>
            <h2 className="font-bold text-slate-900">
              {t("2. विक्रेता, फ़ार्मेसी और अस्पताल की ज़िम्मेदारी", "2. Vendor, Pharmacy & Hospital Obligations")}
            </h2>
            <ul className="list-disc list-inside space-y-1 mt-1">
              <li>
                {t(
                  "हर मेडिकल स्टोर और होलसेलर के पास वैध ड्रग लाइसेंस (Form 20/21 या 20B/21B) और रजिस्टर्ड फ़ार्मासिस्ट होना अनिवार्य है।",
                  "Every medical store and wholesaler must hold a valid Drug Licence (Form 20/21 or 20B/21B) and registered pharmacist details as required under Indian law."
                )}
              </li>
              <li>
                {t(
                  "Schedule H, H1 और X की दवाओं की बिक्री केवल वैध डॉक्टर के पर्चे और कानूनी नियमों (Drugs & Cosmetics Act, UP FSDA) के अनुसार ही की जाएगी।",
                  "Schedule H, H1, and X medicines must only be dispensed against a valid prescription and in full compliance with the Drugs & Cosmetics Act and UP FSDA guidelines."
                )}
              </li>
              <li>
                {t(
                  "नए रजिस्ट्रेशन एडमिन सत्यापन (Admin Verification) के बाद ही पब्लिक साइट पर लाइव होते हैं। गलत या फ़र्ज़ी दस्तावेज़ पाए जाने पर लिस्टिंग तुरंत निलंबित की जा सकती है।",
                  "New registrations go live on the public directory only after admin verification. Any false or expired licence information may result in immediate suspension."
                )}
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-bold text-slate-900">
              {t("3. अनक्लेम्ड डायरेक्टरी लिस्टिंग (Unclaimed Listings)", "3. Unclaimed Directory Listings")}
            </h2>
            <p className="mt-1">
              {t(
                "सार्वजनिक स्रोतों (जैसे OpenStreetMap या सरकारी स्वास्थ्य डायरेक्टरी) से ली गई लिस्टिंग 'Unclaimed' के रूप में दिख सकती हैं। वास्तविक मालिक '/vendor' से अपनी लिस्टिंग क्लेम कर सकते हैं या '/support' के माध्यम से सुधार/हटाने का अनुरोध कर सकते हैं।",
                "Listings sourced from public directories (such as OpenStreetMap or public health registries) may appear as 'Unclaimed'. Verified owners can claim their listing via /vendor or request edits/removal through /support."
              )}
            </p>
          </section>

          <section>
            <h2 className="font-bold text-slate-900">
              {t("4. ट्रायल, प्लान और 0% कमीशन", "4. Trial, Plans & 0% Commission")}
            </h2>
            <p className="mt-1">
              {t(
                "नए वेंडर्स को 1 महीने का मुफ़्त ट्रायल मिलता है (बिना किसी अग्रिम पेमेंट के)। ट्रायल के बाद बेसिक प्लान ₹99/माह या वार्षिक कस्टम डोमेन प्लान उपलब्ध हैं। MediList किसी भी ऑर्डर या कॉल पर कमीशन नहीं लेता।",
                "New vendors receive a 1-month free trial with no upfront payment. After the trial, plans start at ₹99/month or annual custom-domain packages. MediList charges 0% commission on orders or calls."
              )}
            </p>
          </section>

          <section>
            <h2 className="font-bold text-slate-900">
              {t("5. संपर्क और सहायता (Contact & Support)", "5. Contact & Support")}
            </h2>
            <p className="mt-1">
              {t("किसी भी प्रश्न या विवाद के लिए संपर्क करें:", "For any questions or disputes, reach out to:")}{" "}
              <a href="tel:+918527534903" className="font-bold text-[#0A5A72] hover:underline inline-flex items-center gap-1">
                <Phone className="w-3.5 h-3.5" /> +91 85275 34903
              </a>{" "}
              •{" "}
              <Link href="/support" className="font-bold text-[#0A5A72] hover:underline">
                {t("सपोर्ट केंद्र", "Support Center")}
              </Link>
            </p>
          </section>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-3 text-xs font-bold">
          <Link href="/privacy" className="inline-flex items-center gap-1.5 text-[#0A5A72] hover:underline">
            <ShieldCheck className="w-4 h-4" />
            {t("गोपनीयता नीति व डेटा हटाएँ (Privacy Policy)", "Privacy Policy & Delete Data")}
          </Link>
        </div>
      </div>
    </div>
  );
}
