"use client";

/**
 * Home page sections that explain MediList plainly:
 * - PatientSteps: how a patient uses the site, in three steps.
 * - ForBusiness: what a medical store / hospital / wholesaler gets, how to join,
 *   the 15 designs, what we check, and what MediList is not.
 * - HomeFaq: short answers to the common questions.
 */
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  FileSpreadsheet,
  Globe,
  MessageCircle,
  PhoneCall,
  QrCode,
  Search,
  ShieldCheck,
  Store,
  XCircle,
  Info,
  ChevronDown,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { TemplateStrip } from "@/components/templates/TemplateGallery";
import { pricingLine } from "@/lib/compliance";

const SUPPORT_WA = "https://wa.me/918527534903";

export function PatientSteps() {
  const { t } = useI18n();
  const steps = [
    {
      Icon: Search,
      hi: "दवा, अस्पताल या एम्बुलेंस खोजें",
      en: "Search a medicine, hospital or ambulance",
      subHi: "नाम लिखें या बोलकर बताएँ",
      subEn: "Type it or say it",
    },
    {
      Icon: BadgeCheck,
      hi: "पास की जगह, समय और लाइसेंस देखें",
      en: "See nearby places, hours and licences",
      subHi: "जाँची हुई जगहों पर हरा निशान",
      subEn: "Checked places carry a green mark",
    },
    {
      Icon: PhoneCall,
      hi: "सीधे कॉल, WhatsApp या रास्ता",
      en: "Call, WhatsApp or get directions",
      subHi: "कोई बीच वाला नहीं, कोई फ़ीस नहीं",
      subEn: "No middleman, no fee",
    },
  ];
  return (
    <section className="space-y-3" aria-labelledby="patient-steps">
      <h2 id="patient-steps" className="text-lg font-bold text-slate-900">
        {t("MediList कैसे काम करता है", "How MediList works")}
      </h2>
      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {steps.map(({ Icon, hi, en, subHi, subEn }, i) => (
          <li key={en} className="rounded-2xl bg-white border border-[var(--border)] p-3.5 flex items-start gap-3">
            <span className="relative w-10 h-10 rounded-xl bg-[var(--emerald-soft)] text-[var(--emerald-dark)] flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" aria-hidden />
              <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-[var(--navy)] text-white text-[10px] font-extrabold flex items-center justify-center">
                {i + 1}
              </span>
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-slate-900 leading-snug">{t(hi, en)}</span>
              <span className="block text-xs text-slate-500 mt-0.5">{t(subHi, subEn)}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const OFFERS = [
  {
    Icon: Globe,
    hi: "अपना पब्लिक पेज",
    en: "Your own public page",
    descHi: "10 डिज़ाइन में से चुनें, अपना लिंक पाएँ। चाहें तो अपना डोमेन भी जोड़ें।",
    descEn: "Pick one of 15 designs and get your own link. Add your own domain if you like.",
  },
  {
    Icon: ShieldCheck,
    hi: "लाइसेंस और फ़ार्मासिस्ट साफ़ दिखें",
    en: "Licence and pharmacist shown clearly",
    descHi: "ड्रग लाइसेंस, फ़ार्मासिस्ट और स्टॉक की तारीख एक जगह, ताकि ग्राहक भरोसा करें।",
    descEn: "Drug licence, pharmacist and stock date in one place, so customers can trust you.",
  },
  {
    Icon: QrCode,
    hi: "काउंटर के लिए QR पोस्टर",
    en: "QR poster for your counter",
    descHi: "प्रिंट करके लगाएँ। ग्राहक स्कैन करके आपका पेज खोलें।",
    descEn: "Print and put it up. Customers scan it to open your page.",
  },
  {
    Icon: FileSpreadsheet,
    hi: "Marg या Excel से स्टॉक",
    en: "Stock from Marg or Excel",
    descHi: "Marg, Busy, Tally या Excel की फ़ाइल डालें, या हाथ से लिखें।",
    descEn: "Upload a Marg, Busy, Tally or Excel file, or type it in by hand.",
  },
  {
    Icon: MessageCircle,
    hi: "मरीज़ सीधे आपसे बात करें",
    en: "Patients reach you directly",
    descHi: "कॉल, WhatsApp और रास्ते के बटन। ग्राहक से कोई फ़ीस नहीं ली जाती।",
    descEn: "Call, WhatsApp and directions buttons. Customers are never charged.",
  },
  {
    Icon: CalendarClock,
    hi: "अस्पताल और क्लिनिक के लिए OPD",
    en: "OPD for hospitals and clinics",
    descHi: "OPD का समय, डॉक्टर और अपॉइंटमेंट की पूछताछ एक पेज पर।",
    descEn: "OPD hours, doctors and appointment requests on one page.",
  },
];

const JOIN_STEPS = [
  { hi: "मोबाइल या ईमेल से रजिस्टर करें", en: "Register with mobile or email" },
  { hi: "बिज़नेस का प्रकार और डिज़ाइन चुनें", en: "Choose business type and design" },
  { hi: "लाइसेंस, फ़ार्मासिस्ट या GSTIN जोड़ें", en: "Add licence, pharmacist or GSTIN" },
  { hi: "हमारी टीम जानकारी जाँचती है", en: "Our team checks the details" },
  { hi: "पेज लाइव, पहला महीना फ़्री", en: "Page goes live, first month free" },
];

export function ForBusiness() {
  const { t } = useI18n();
  return (
    <section id="for-business" className="scroll-mt-24 space-y-5" aria-labelledby="for-business-title">
      <div className="rounded-[var(--radius-sheet)] bg-gradient-to-br from-[#0F1F3D] to-[#0A5A72] text-white p-5 sm:p-7 relative overflow-hidden">
        <div className="absolute inset-0 bg-cross-grid opacity-40" aria-hidden />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
              <Store className="w-3.5 h-3.5" aria-hidden />
              {t("मेडिकल स्टोर • अस्पताल • क्लिनिक • लैब • होलसेलर", "Medical store • Hospital • Clinic • Lab • Wholesaler")}
            </span>
            <h2 id="for-business-title" className="text-xl sm:text-3xl font-bold leading-snug">
              {t("अपना बिज़नेस MediList पर लाएँ", "Bring your business to MediList")}
            </h2>
            <p className="text-sm text-slate-200">
              {t(
                "पास के मरीज़ आपको ढूँढ सकें, आपका लाइसेंस देखें और सीधे कॉल करें।",
                "Let nearby patients find you, see your licence and call you directly."
              )}
            </p>
            <p className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-400/20 border border-emerald-300/40 text-sm font-bold text-emerald-50">
              {t(`${pricingLine("hi")}। अभी कोई भुगतान नहीं।`, `${pricingLine("en")}. Nothing to pay now.`)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/vendor" className="min-h-[48px] px-5 rounded-xl bg-white text-[#0F1F3D] font-bold inline-flex items-center gap-2">
              {t("रजिस्टर करें", "Register")} <ArrowRight className="w-4 h-4" aria-hidden />
            </Link>
            <Link href="/templates" className="min-h-[48px] px-5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold inline-flex items-center gap-2">
              {t("डिज़ाइन देखें", "See designs")}
            </Link>
          </div>
        </div>
      </div>

      {/* What you get */}
      <div className="space-y-3">
        <h3 className="text-base font-bold text-slate-900">{t("आपको क्या मिलेगा", "What you get")}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {OFFERS.map(({ Icon, hi, en, descHi, descEn }) => (
            <div key={en} className="rounded-2xl bg-white border border-[var(--border)] p-4 flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-[var(--navy-soft)] text-[var(--navy)] flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-slate-900">{t(hi, en)}</span>
                <span className="block text-xs text-slate-600 leading-relaxed mt-0.5">{t(descHi, descEn)}</span>
              </span>
            </div>
          ))}
        </div>
        <Link href="/features" className="text-sm font-bold text-[var(--navy)] inline-flex items-center gap-1 hover:underline">
          {t("सारे फ़ीचर विस्तार से", "All features in detail")} <ArrowRight className="w-4 h-4" aria-hidden />
        </Link>
      </div>

      {/* How to join */}
      <div className="rounded-3xl bg-white border border-[var(--border)] p-4 sm:p-6 space-y-4">
        <h3 className="text-base font-bold text-slate-900">{t("जुड़ने के 5 आसान स्टेप", "Join in 5 simple steps")}</h3>
        <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3 sm:gap-2">
          {JOIN_STEPS.map((s, i) => (
            <li key={s.en} className="relative flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2">
              <span className="w-8 h-8 rounded-full bg-[var(--navy)] text-white text-sm font-extrabold flex items-center justify-center shrink-0 z-10">
                {i + 1}
              </span>
              {i < JOIN_STEPS.length - 1 && (
                <span className="hidden sm:block absolute top-4 left-8 right-0 h-0.5 bg-[var(--border)]" aria-hidden />
              )}
              <span className="text-sm font-semibold text-slate-800 leading-snug sm:pr-2">{t(s.hi, s.en)}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Designs */}
      <div className="space-y-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">{t("15 डिज़ाइन, जो चाहें चुनें", "15 designs, pick any")}</h3>
          <p className="text-xs text-slate-500">
            {t("किसी भी डिज़ाइन पर क्लिक करके पूरा नमूना पेज देखें। बाद में कभी भी बदल सकते हैं।", "Tap any design to see a full sample page. You can change it later.")}
          </p>
        </div>
        <TemplateStrip />
      </div>

      {/* Checks + what we are not */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-3xl bg-[var(--emerald-soft)] border border-emerald-200 p-4 sm:p-5 space-y-2.5">
          <h3 className="text-base font-bold text-emerald-900 inline-flex items-center gap-2">
            <BadgeCheck className="w-5 h-5" aria-hidden /> {t("हम क्या जाँचते हैं", "What we check")}
          </h3>
          <ul className="space-y-1.5 text-sm text-emerald-950">
            {[
              { hi: "मेडिकल स्टोर: ड्रग लाइसेंस और फ़ार्मासिस्ट", en: "Medical store: drug licence and pharmacist" },
              { hi: "होलसेलर: 20B/21B लाइसेंस और GSTIN", en: "Wholesaler: 20B/21B licence and GSTIN" },
              { hi: "अस्पताल व क्लिनिक: पंजीकरण के कागज़", en: "Hospital and clinic: registration papers" },
              { hi: "जाँच के बाद ही पेज पर हरा निशान लगता है", en: "The green mark appears only after the check" },
            ].map((r) => (
              <li key={r.en} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" aria-hidden /> {t(r.hi, r.en)}
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-emerald-900/80">
            {t("आधार, PAN जैसे निजी नंबर पेज पर कभी नहीं दिखते।", "Private numbers like Aadhaar or PAN are never shown on a page.")}
          </p>
        </div>
        <div className="rounded-3xl bg-white border border-[var(--border)] p-4 sm:p-5 space-y-2.5">
          <h3 className="text-base font-bold text-slate-900">{t("MediList क्या नहीं है", "What MediList is not")}</h3>
          <ul className="space-y-1.5 text-sm text-slate-700">
            {[
              { hi: "ऑनलाइन दवा की दुकान नहीं, हम दवा नहीं बेचते", en: "Not an online pharmacy, we don't sell medicines" },
              { hi: "डॉक्टर की सलाह की जगह नहीं", en: "Not a replacement for a doctor's advice" },
              { hi: "कोई सरकारी सेवा नहीं, एक निजी लिस्टिंग साइट", en: "Not a government service, a private listing site" },
            ].map((r) => (
              <li key={r.en} className="flex items-start gap-2">
                <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" aria-hidden /> {t(r.hi, r.en)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

const FAQ = [
  {
    qHi: "क्या मरीज़ों को कोई पैसा देना पड़ता है?",
    qEn: "Do patients pay anything?",
    aHi: "नहीं। खोजना, पेज देखना और कॉल या WhatsApp करना पूरी तरह मुफ़्त है।",
    aEn: "No. Searching, viewing pages and calling or messaging are completely free.",
  },
  {
    qHi: "क्या MediList दवा बेचता या घर भेजता है?",
    qEn: "Does MediList sell or deliver medicines?",
    aHi: "नहीं। हम सिर्फ़ पास के स्टोर और अस्पताल दिखाते हैं। दवा आप सीधे स्टोर से लेते हैं।",
    aEn: "No. We only show nearby stores and hospitals. You get medicines directly from the store.",
  },
  {
    qHi: "दुकान या अस्पताल को कितना देना होगा?",
    qEn: "How much does a store or hospital pay?",
    aHi: "पहला 1 महीना फ़्री है। जाँच के बाद पेज लाइव हो जाता है, उस समय कोई भुगतान नहीं। उसके बाद ₹99 हर महीने UPI से।",
    aEn: "The first month is free. Your page goes live after the check with nothing to pay. After that it is ₹99 a month by UPI.",
  },
  {
    qHi: "मेरा पेज कब लाइव होगा?",
    qEn: "When will my page go live?",
    aHi: "जानकारी और लाइसेंस जमा करने के बाद हमारी टीम जाँच करती है। जाँच पूरी होते ही पेज सबको दिखने लगता है।",
    aEn: "After you submit your details and licence, our team checks them. Your page goes public as soon as the check is done.",
  },
  {
    qHi: "क्या डिज़ाइन बाद में बदल सकते हैं?",
    qEn: "Can I change the design later?",
    aHi: "हाँ। डैशबोर्ड की सेटिंग में जाकर कभी भी दूसरा डिज़ाइन चुनें। आपकी जानकारी वही रहती है।",
    aEn: "Yes. Pick another design any time in your dashboard settings. Your details stay the same.",
  },
  {
    qHi: "मेरे पास Marg नहीं है, स्टॉक कैसे डालूँ?",
    qEn: "I don't use Marg. How do I add stock?",
    aHi: "Busy, Tally या किसी भी Excel फ़ाइल से डाल सकते हैं, या दवाएँ हाथ से लिख सकते हैं।",
    aEn: "Upload from Busy, Tally or any Excel file, or type medicines in by hand.",
  },
  {
    qHi: "मदद कहाँ मिलेगी?",
    qEn: "Where can I get help?",
    aHi: "WhatsApp पर +91 85275 34903 पर लिखें, या सहायता पेज पर फ़ॉर्म भरें।",
    aEn: "Message +91 85275 34903 on WhatsApp, or fill the form on the help page.",
  },
];

export function HomeFaq() {
  const { t } = useI18n();
  return (
    <section className="space-y-3" aria-labelledby="home-faq">
      <h2 id="home-faq" className="text-lg font-bold text-slate-900">
        {t("अक्सर पूछे जाने वाले सवाल", "Frequently asked questions")}
      </h2>
      <div className="rounded-3xl bg-white border border-[var(--border)] divide-y divide-[var(--border)]">
        {FAQ.map((f) => (
          <details key={f.qEn} className="group px-4 sm:px-5">
            <summary className="min-h-[52px] py-3 flex items-center justify-between gap-3 cursor-pointer list-none text-sm font-bold text-slate-900 [&::-webkit-details-marker]:hidden">
              {t(f.qHi, f.qEn)}
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="pb-4 -mt-1 text-sm text-slate-600 leading-relaxed">{t(f.aHi, f.aEn)}</p>
          </details>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          href={SUPPORT_WA}
          target="_blank"
          rel="noreferrer"
          className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-1.5"
        >
          <MessageCircle className="w-4 h-4" aria-hidden /> {t("WhatsApp पर पूछें", "Ask on WhatsApp")}
        </a>
        <Link
          href="/support"
          className="min-h-[44px] px-4 rounded-xl bg-white border border-[var(--border)] text-slate-800 text-sm font-bold inline-flex items-center gap-1.5"
        >
          <Info className="w-4 h-4 text-slate-500" aria-hidden /> {t("सहायता पेज", "Help page")}
        </Link>
      </div>
    </section>
  );
}
