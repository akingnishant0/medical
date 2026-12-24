export interface PlatformFeatureItem {
  id: string;
  badgeHi: string;
  badgeEn: string;
  titleHi: string;
  titleEn: string;
  descHi: string;
  descEn: string;
  href: string;
}

export const PLATFORM_FEATURES: PlatformFeatureItem[] = [
  {
    id: "website-domain",
    badgeHi: "10 डिज़ाइन + डोमेन",
    badgeEn: "10 Designs + Domain",
    titleHi: "अपनी मेडिकल / क्लिनिक वेबसाइट और कस्टम डोमेन",
    titleEn: "Dedicated Pharmacy / Clinic Website & Custom Domain",
    descHi:
      "10 मोबाइल-फ्रेंडली टेम्पलेट्स में से चुनें। हिंदी व अंग्रेज़ी दोनों भाषाओं में पेज, WhatsApp ऑर्डर बटन और Google Maps रास्ता शामिल है।",
    descEn:
      "Choose from 10 mobile-first templates with Hindi/English toggle, direct WhatsApp button, Google Maps directions, and optional custom domain.",
    href: "/vendor",
  },
  {
    id: "fsda-qr",
    badgeHi: "UP FSDA + QR",
    badgeEn: "UP FSDA + QR",
    titleHi: "काउंटर QR पोस्टर, लाइसेंस और फ़ार्मासिस्ट डिस्प्ले",
    titleEn: "Permanent Counter QR Poster, Licence & Pharmacist Display",
    descHi:
      "Form 20/21/20B/21B विवरण, रजिस्टर्ड फ़ार्मासिस्ट का नाम व फ़ोटो, साप्ताहिक स्टॉक तारीख और प्रिंटेबल A4 काउंटर QR पोस्टर।",
    descEn:
      "Display Form 20/21/20B/21B details, registered pharmacist name & photo, weekly stock timestamp, and printable A4 counter QR poster.",
    href: "/fsda-order",
  },
  {
    id: "marg-csv",
    badgeHi: "Marg / Excel इम्पोर्ट",
    badgeEn: "Marg / Excel Import",
    titleHi: "Marg, Tally, Busy या Excel/CSV से स्टॉक अपलोड",
    titleEn: "Fast Stock Upload from Marg, Tally, Busy or CSV/Excel",
    descHi:
      "अपने बिलिंग सॉफ्टवेयर से स्टॉक रिपोर्ट अपलोड करें। जीरो स्टॉक अपने आप 'स्टॉक खत्म' दिखेगा और अस्पताल फ़ार्मेसी में PTR/PTC दिखेगा।",
    descEn:
      "Upload stock exports from your billing software. Zero-stock items auto-flag as Out of Stock, with PTR & PTC support for hospital pharmacies.",
    href: "/guides/marg-csv-stock-export",
  },
  {
    id: "search-opd",
    badgeHi: "खोज + OPD + 108",
    badgeEn: "Search + OPD + 108",
    titleHi: "नज़दीकी दवा, डॉक्टर, अस्पताल व एम्बुलेंस खोज",
    titleEn: "Nearby Medicine, Doctor OPD, Hospital & Ambulance Discovery",
    descHi:
      "मरीज़ अपने पिनकोड, शहर या GPS लोकेशन से नज़दीकी खुले मेडिकल स्टोर, डॉक्टर OPD टाइमिंग, लैब टेस्ट और 24×7 एम्बुलेंस खोज सकते हैं।",
    descEn:
      "Patients discover open pharmacies, doctor OPD slots, lab sample collection, and 24x7 ambulances by PIN code, city, or GPS radius.",
    href: "/search",
  },
  {
    id: "billing-h1",
    badgeHi: "GST बिल + H1 + खाता",
    badgeEn: "GST Bill + H1 + Khata",
    titleHi: "GST टैक्स इनवॉइस PDF, Schedule H1 रजिस्टर और उधार खाता",
    titleEn: "GST Tax Invoice PDF, Schedule H1 Register & Customer Khata",
    descHi:
      "CGST/SGST/IGST बिल PDF जनरेट करें, Schedule H1 रिकॉर्ड एक्सपोर्ट करें, कस्टमर उधार खाता संभालें और सुबह WhatsApp स्टॉक ब्रीफिंग पाएं।",
    descEn:
      "Generate CGST/SGST/IGST invoice PDFs, export Schedule H1 registers, track customer credit (Khata), and receive daily stock alerts.",
    href: "/shopkeeper",
  },
  {
    id: "zero-commission",
    badgeHi: "0% कमीशन • 1 माह ट्रायल",
    badgeEn: "0% Commission • 1-Mo Trial",
    titleHi: "सीधा ग्राहक जुड़ाव — 0% कमीशन और 1-महीना मुफ्त ट्रायल",
    titleEn: "Direct Customer Connect — 0% Commission & 1-Month Free Trial",
    descHi:
      "मरीज़ों से कोई प्लेटफॉर्म शुल्क नहीं। नए वेंडर बिना पेमेंट या GST के 1-महीने का ट्रायल शुरू कर सकते हैं; मदद के लिए +91 85275 34903 पर WhatsApp करें।",
    descEn:
      "Zero platform fee for patients. Vendors can start a 1-month free trial without upfront payment; WhatsApp +91 85275 34903 for onboarding help.",
    href: "/support",
  },
];

export const ONBOARDING_STEPS: Array<{
  step: string;
  titleHi: string;
  titleEn: string;
}> = [
  { step: "1", titleHi: "मोबाइल OTP से रजिस्टर करें", titleEn: "Register with Mobile OTP" },
  { step: "2", titleHi: "कैटेगरी और 10 में से डिज़ाइन चुनें", titleEn: "Pick Category & 1 of 10 Designs" },
  { step: "3", titleHi: "लाइसेंस व फ़ार्मासिस्ट जोड़ें", titleEn: "Add Licence & Pharmacist" },
  { step: "4", titleHi: "Marg / CSV स्टॉक अपलोड करें", titleEn: "Upload Marg / CSV Stock" },
  { step: "5", titleHi: "एडमिन जाँच के बाद लाइव", titleEn: "Go Live After Verification" },
  { step: "6", titleHi: "काउंटर QR पोस्टर लगाएं", titleEn: "Display Counter QR Poster" },
];
