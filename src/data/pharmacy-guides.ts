export interface BilingualText {
  hi: string;
  en: string;
}

export interface PharmacyGuide {
  slug: string;
  badgeHi: string;
  badgeEn: string;
  titleHi: string;
  titleEn: string;
  summaryHi: string;
  summaryEn: string;
  readTimeMin: number;
  sections: Array<{
    headingHi: string;
    headingEn: string;
    points: BilingualText[];
  }>;
  ctaHref: string;
  ctaLabelHi: string;
  ctaLabelEn: string;
}

export const UP_FSDA_CORE_REQUIREMENTS: Array<{
  num: string;
  titleHi: string;
  titleEn: string;
  descHi: string;
  descEn: string;
}> = [
  {
    num: "01",
    titleHi: "मेडिकल स्टोर व ड्रग लाइसेंस विवरण",
    titleEn: "Pharmacy & Drug Licence Details",
    descHi:
      "लाइसेंस के अनुसार स्टोर का नाम, लाइसेंस धारक (व्यक्ति/फर्म) का नाम, प्रत्येक ड्रग लाइसेंस नंबर व फॉर्म (Form 20, 21, 20-F, 20-B, 21-B), वैधता तिथि और लाइसेंस प्राप्त पूरा पता।",
    descEn:
      "Store name matching the licence, licence holder name, every drug licence number and form (Form 20, 21, 20-F, 20-B, 21-B), validity date, and full licensed premises address.",
  },
  {
    num: "02",
    titleHi: "रजिस्टर्ड फ़ार्मासिस्ट की जानकारी व फ़ोटो",
    titleEn: "Appointed Registered Pharmacist & Photo",
    descHi:
      "फ़ार्मासिस्ट का पूरा नाम, स्टेट फ़ार्मेसी काउंसिल रजिस्ट्रेशन नंबर, काउंसिल का नाम, और साफ़ फ्रंट-फेसिंग फ़ोटो। फ़ार्मासिस्ट बदलने पर उसी सप्ताह अपडेट करें।",
    descEn:
      "Pharmacist full name, State Pharmacy Council registration number, council name, and a clear recent front-facing photo. Update the same week if the pharmacist changes.",
  },
  {
    num: "03",
    titleHi: "साप्ताहिक दवा स्टॉक अपडेट (हर 7 दिन)",
    titleEn: "Weekly Medicine Stock Updates (Every 7 Days)",
    descHi:
      "दवाओं की उपलब्धता हर 7 दिन में अपडेट करें। वेबसाइट पर 'Stock as of' तारीख और उपलब्ध / स्टॉक खत्म स्थिति दिखनी चाहिए। 14+ दिन पुराने स्टॉक पर चेतावनी दिखती है।",
    descEn:
      "Update medicine availability at least once every 7 days. Your public page shows the 'Stock as of' date and In stock / Out of stock status, with a stale-list notice after 14 days.",
  },
  {
    num: "04",
    titleHi: "काउंटर पर वेबसाइट लिंक व QR कोड",
    titleEn: "Website Address & QR Code at Counter",
    descHi:
      "बिलिंग काउंटर के पास ग्राहक को साफ दिखने वाले A4 पोस्टर या स्टिकर पर अपनी वेबसाइट का लिंक और स्थायी QR कोड लगाएं।",
    descEn:
      "Display your pharmacy website URL and permanent QR code clearly near the billing counter on a laminated A4 poster or counter sticker.",
  },
  {
    num: "05",
    titleHi: "अस्पताल फ़ार्मेसी के लिए PTR और PTC दरें",
    titleEn: "PTR & PTC Pricing for Hospital Pharmacies",
    descHi:
      "अस्पतालों के अंदर या अस्पताल मरीजों को सेवा देने वाली फ़ार्मेसी के लिए दवाओं का PTR (Price to Retailer) और PTC (Price to Consumer / MRP) दिखाना आवश्यक माना जाता है।",
    descEn:
      "Pharmacies inside hospitals or serving hospital patients are expected to display PTR (Price to Retailer) and PTC (Price to Consumer / MRP) alongside medicine listings.",
  },
];

export const UP_FSDA_FAQS: Array<{
  qHi: string;
  qEn: string;
  aHi: string;
  aEn: string;
}> = [
  {
    qHi: "क्या MediList.in कोई सरकारी या UP FSDA की आधिकारिक वेबसाइट है?",
    qEn: "Is MediList.in an official government or UP FSDA portal?",
    aHi: "नहीं। MediList एक निजी हेल्थकेयर डिस्कवरी और वेबसाइट प्लेटफॉर्म है। यह UP FSDA से अनुमोदित या संचालित नहीं है। सटीक नियमों के लिए आधिकारिक UP FSDA आदेश और अपने जिले के ड्रग इंस्पेक्टर के निर्देश ही अंतिम मान्य हैं।",
    aEn: "No. MediList is a private healthcare discovery and pharmacy website platform, not operated or endorsed by UP FSDA. Always verify exact legal requirements with the official UP FSDA order and your local District Drug Inspector.",
  },
  {
    qHi: "क्या वेबसाइट पर दवाओं की ऑनलाइन बिक्री या होम डिलीवरी ऑर्डर लेना ज़रूरी है?",
    qEn: "Does the pharmacy website allow online medicine sales or e-pharmacy orders?",
    aHi: "नहीं। यह वेबसाइट केवल जानकारी (सूचनात्मक प्रोफ़ाइल, लाइसेंस, फ़ार्मासिस्ट और स्टॉक उपलब्धता) के लिए है। शेड्यूल दवाओं की बिक्री केवल लाइसेंस प्राप्त स्टोर पर वैध प्रिस्क्रिप्शन के आधार पर ही की जाती है।",
    aEn: "No. Your public pharmacy page is strictly informational (store details, licence info, pharmacist, and stock availability). Prescription medicines are dispensed only at the licensed physical store against a valid prescription.",
  },
  {
    qHi: "कौन-से दस्तावेज़ वेबसाइट पर कभी पब्लिक नहीं करने चाहिए?",
    qEn: "Which documents should NEVER be published publicly?",
    aHi: "आधार कार्ड, पैन कार्ड, वोटर आईडी, फ़ार्मासिस्ट का निजी मोबाइल नंबर या घर का पता, और मूल लाइसेंस/रजिस्ट्रेशन प्रमाणपत्रों की स्कैन कॉपी कभी पब्लिक पेज पर न डालें।",
    aEn: "Never publish Aadhaar, PAN, Voter ID, the pharmacist's personal mobile number or home address, or raw certificate scans publicly on your website.",
  },
  {
    qHi: "रिटेल मेडिकल स्टोर और अस्पताल फ़ार्मेसी के नियमों में क्या अंतर है?",
    qEn: "How do hospital pharmacy requirements differ from retail medical stores?",
    aHi: "रिटेल स्टोर को लाइसेंस, फ़ार्मासिस्ट और साप्ताहिक उपलब्धता दिखानी होती है, जबकि अस्पताल फ़ार्मेसी को प्रत्येक दवा के साथ PTR और PTC (उपभोक्ता मूल्य) भी दिखाने के निर्देश दिए गए हैं।",
    aEn: "Retail stores show licence, pharmacist, and weekly availability, while hospital pharmacies are specifically asked to display PTR and PTC rates alongside medicines.",
  },
  {
    qHi: "Marg, Tally, Busy या Excel से स्टॉक कैसे अपलोड करें?",
    qEn: "How do I upload stock from Marg, Tally, Busy, or Excel?",
    aHi: "अपने बिलिंग सॉफ्टवेयर से स्टॉक रिपोर्ट CSV/Excel में एक्सपोर्ट करें और MediList शॉपकीपर डैशबोर्ड के इन्वेंट्री/इम्पोर्ट सेक्शन में अपलोड करें। जीरो स्टॉक वाली दवाएं अपने आप 'स्टॉक खत्म' दिखेंगी।",
    aEn: "Export your stock report as CSV/Excel from your billing software and upload it in the MediList Shopkeeper Dashboard. Zero-quantity items automatically show as Out of Stock.",
  },
  {
    qHi: "दवा से रिएक्शन (ADR) होने पर मरीज़ कहाँ शिकायत या रिपोर्ट कर सकते हैं?",
    qEn: "Where can patients report Adverse Drug Reactions (ADR) under PvPI?",
    aHi: "भारत सरकार के Pharmacovigilance Programme of India (PvPI) के टोल-फ्री हेल्पलाइन 1800-180-3024 पर कॉल करके या आधिकारिक PvPI/CDSCO पोर्टल पर दवा के साइड-इफेक्ट की रिपोर्ट की जा सकती है।",
    aEn: "Patients and pharmacists can report suspected Adverse Drug Reactions to the Government of India's PvPI toll-free helpline 1800-180-3024 or official IPC/CDSCO reporting channels.",
  },
];

export const PHARMACY_GUIDES: PharmacyGuide[] = [
  {
    slug: "up-fsda-pharmacy-checklist",
    badgeHi: "कम्प्लायंस चेकलिस्ट",
    badgeEn: "Compliance Checklist",
    titleHi: "UP FSDA मेडिकल स्टोर वेबसाइट चेकलिस्ट",
    titleEn: "UP FSDA Pharmacy Website Checklist",
    summaryHi:
      "उत्तर प्रदेश के सभी 75 जिलों में मेडिकल स्टोर वेबसाइट और काउंटर डिस्प्ले के लिए 5 प्रमुख बिंदुओं की पूरी चेकलिस्ट।",
    summaryEn:
      "Complete 5-point checklist for medical store websites and billing counter display across all 75 districts of Uttar Pradesh.",
    readTimeMin: 4,
    sections: [
      {
        headingHi: "1. स्टोर व लाइसेंस जानकारी",
        headingEn: "1. Store & Licence Information",
        points: [
          {
            hi: "वेबसाइट का नाम ड्रग लाइसेंस पर लिखे नाम से बिल्कुल मेल खाना चाहिए।",
            en: "Store name on the website should exactly match the name on your Drug Licence.",
          },
          {
            hi: "Form 20, Form 21, Form 20-F या Form 20-B/21-B नंबर और वैधता तारीख स्पष्ट लिखें।",
            en: "Display Form 20, 21, 20-F, or 20-B/21-B numbers along with their valid-till dates.",
          },
          {
            hi: "केवल वही पूरा पता दिखाएं जो लाइसेंस में दर्ज है।",
            en: "Display the exact licensed premises address.",
          },
        ],
      },
      {
        headingHi: "2. फ़ार्मासिस्ट और साप्ताहिक स्टॉक",
        headingEn: "2. Pharmacist & Weekly Stock",
        points: [
          {
            hi: "रजिस्टर्ड फ़ार्मासिस्ट का नाम, स्टेट काउंसिल रजिस्ट्रेशन नंबर और साफ़ फ़ोटो अपलोड करें।",
            en: "Add registered pharmacist name, State Pharmacy Council reg no, and clear photo.",
          },
          {
            hi: "हर 7 दिन में कम से कम एक बार स्टॉक अपडेट करें ताकि 'Stock as of' तारीख ताज़ा रहे।",
            en: "Update your stock list at least every 7 days to keep the 'Stock as of' timestamp current.",
          },
        ],
      },
      {
        headingHi: "3. काउंटर पर URL व QR कोड",
        headingEn: "3. Counter URL & QR Code",
        points: [
          {
            hi: "MediList डैशबोर्ड से स्थायी QR पोस्टर डाउनलोड करके बिलिंग काउंटर पर लगाएं।",
            en: "Download your permanent QR poster from the MediList dashboard and place it at eye level near the counter.",
          },
        ],
      },
    ],
    ctaHref: "/vendor",
    ctaLabelHi: "अपना मेडिकल स्टोर जोड़ें",
    ctaLabelEn: "Register Your Medical Store",
  },
  {
    slug: "drug-licence-form-20-21",
    badgeHi: "ड्रग लाइसेंस गाइड",
    badgeEn: "Drug Licence Guide",
    titleHi: "Form 20, 21, 20-B, 21-B और 20-F लाइसेंस क्या हैं?",
    titleEn: "Understanding Drug Licence Forms 20, 21, 20-B, 21-B & 20-F",
    summaryHi:
      "रिटेल मेडिकल स्टोर, अस्पताल फ़ार्मेसी और दवा होलसेलर के लिए अलग-अलग ड्रग लाइसेंस फॉर्म की आसान जानकारी।",
    summaryEn:
      "Clear breakdown of Drugs & Cosmetics Rules, 1945 licence forms for retail pharmacies, hospital pharmacies, and wholesalers.",
    readTimeMin: 4,
    sections: [
      {
        headingHi: "रिटेल और अस्पताल फ़ार्मेसी फॉर्म",
        headingEn: "Retail & Hospital Pharmacy Forms",
        points: [
          {
            hi: "Form 20: सामान्य एलोपैथिक दवाओं की रिटेल बिक्री के लिए (Schedule C/C1/X के अलावा)।",
            en: "Form 20: Retail sale of general allopathic medicines (other than Schedule C, C1, and X).",
          },
          {
            hi: "Form 21: Schedule C और C(1) जैविक व विशेष दवाओं (जैसे इंसुलिन, वैक्सीन) की रिटेल बिक्री के लिए।",
            en: "Form 21: Retail sale of Schedule C and C(1) biological/special products.",
          },
          {
            hi: "Form 20-F: Schedule X (कठोर नियंत्रित) दवाओं की रिटेल बिक्री के लिए (जहाँ लागू हो)।",
            en: "Form 20-F: Retail sale of Schedule X controlled drugs where applicable.",
          },
        ],
      },
      {
        headingHi: "होलसेल / डिस्ट्रीब्यूटर फॉर्म",
        headingEn: "Wholesale / Distributor Forms",
        points: [
          {
            hi: "Form 20-B और Form 21-B: दवाओं की थोक (Wholesale) बिक्री और डिस्ट्रीब्यूशन के लिए अनिवार्य।",
            en: "Form 20-B and Form 21-B: Required for wholesale medicine distribution.",
          },
        ],
      },
    ],
    ctaHref: "/shopkeeper",
    ctaLabelHi: "डैशबोर्ड में लाइसेंस अपडेट करें",
    ctaLabelEn: "Update Licence in Dashboard",
  },
  {
    slug: "pharmacist-details-display",
    badgeHi: "फ़ार्मासिस्ट नियम",
    badgeEn: "Pharmacist Rules",
    titleHi: "वेबसाइट पर फ़ार्मासिस्ट विवरण और फ़ोटो कैसे लगाएं",
    titleEn: "Pharmacist Details & Photo Guidelines for Your Website",
    summaryHi:
      "रजिस्टर्ड फ़ार्मासिस्ट का नाम, स्टेट काउंसिल नंबर और फ़ोटो दिखाने के सही नियम और गोपनीयता सावधानियाँ।",
    summaryEn:
      "What to display for your appointed registered pharmacist and what personal info to keep private.",
    readTimeMin: 3,
    sections: [
      {
        headingHi: "क्या दिखाना ज़रूरी है",
        headingEn: "What to Display",
        points: [
          {
            hi: "फ़ार्मासिस्ट का पूरा नाम (काउंसिल रजिस्ट्रेशन के अनुसार), जैसे D.Pharm / B.Pharm योग्यता।",
            en: "Full name matching the State Pharmacy Council record, plus qualification (D.Pharm / B.Pharm) if applicable.",
          },
          {
            hi: "रजिस्ट्रेशन नंबर और स्टेट फ़ार्मेसी काउंसिल का नाम (जैसे UP State Pharmacy Council)।",
            en: "Registration number and State Pharmacy Council name (e.g., UP State Pharmacy Council).",
          },
          {
            hi: "साफ़, हाल ही की फ्रंट-फेसिंग फ़ोटो (JPG/PNG)। फ़ार्मासिस्ट बदलने पर तुरंत अपडेट करें।",
            en: "Clear, recent front-facing photo (JPG/PNG). Update immediately if the appointed pharmacist changes.",
          },
        ],
      },
      {
        headingHi: "क्या कभी पब्लिक न करें",
        headingEn: "What Never to Publish",
        points: [
          {
            hi: "फ़ार्मासिस्ट का निजी मोबाइल नंबर, घर का पता, आधार कार्ड या प्रमाणपत्र की स्कैन कॉपी कभी पब्लिक न करें।",
            en: "Never publish the pharmacist's personal mobile number, home address, Aadhaar, or raw certificate scans.",
          },
        ],
      },
    ],
    ctaHref: "/shopkeeper",
    ctaLabelHi: "फ़ार्मासिस्ट विवरण जोड़ें",
    ctaLabelEn: "Add Pharmacist Details",
  },
  {
    slug: "weekly-stock-update",
    badgeHi: "साप्ताहिक स्टॉक",
    badgeEn: "Weekly Stock",
    titleHi: "साप्ताहिक स्टॉक अपडेट नियम और 14-दिन की चेतावनी",
    titleEn: "Weekly Stock Update Cadence & 14-Day Stale Warning",
    summaryHi:
      "हर 7 दिन में स्टॉक अपडेट क्यों ज़रूरी है और ग्राहकों को सही उपलब्धता कैसे दिखाई जाती है।",
    summaryEn:
      "Why a 7-day update cadence matters and how stale-stock warnings protect customer trust.",
    readTimeMin: 3,
    sections: [
      {
        headingHi: "स्टॉक अपडेट टाइमलाइन",
        headingEn: "Stock Freshness Timeline",
        points: [
          {
            hi: "0–7 दिन: आपका स्टोर पूरी तरह ताज़ा व कम्प्लायंट दिखता है।",
            en: "0–7 days: Your store stock is marked fresh and compliant.",
          },
          {
            hi: "7+ दिन: डैशबोर्ड और WhatsApp रिमाइंडर आपको नया स्टॉक अपडेट करने की याद दिलाता है।",
            en: "7+ days: Dashboard and WhatsApp reminders prompt you to refresh your stock list.",
          },
          {
            hi: "14+ दिन: ग्राहक पेज पर चेतावनी दिखती है कि कृपया कॉल करके दवा की उपलब्धता कन्फर्म कर लें।",
            en: "14+ days: Public page displays a notice advising patients to call the pharmacy to confirm stock.",
          },
        ],
      },
    ],
    ctaHref: "/shopkeeper",
    ctaLabelHi: "स्टॉक अपडेट करें",
    ctaLabelEn: "Update Stock Now",
  },
  {
    slug: "marg-csv-stock-export",
    badgeHi: "सॉफ्टवेयर इम्पोर्ट",
    badgeEn: "CSV / ERP Import",
    titleHi: "Marg, Tally, Busy या Excel से स्टॉक CSV अपलोड करने का तरीका",
    titleEn: "How to Export & Upload Stock CSV from Marg, Tally, Busy or Excel",
    summaryHi:
      "बिलिंग सॉफ्टवेयर से स्टॉक रिपोर्ट निकालकर कुछ ही मिनटों में MediList पर लाइव करने की आसान प्रक्रिया।",
    summaryEn:
      "Step-by-step guide to exporting stock sheets from billing software and uploading them to MediList.",
    readTimeMin: 4,
    sections: [
      {
        headingHi: "एक्सपोर्ट और अपलोड स्टेप्स",
        headingEn: "Export & Upload Steps",
        points: [
          {
            hi: "अपने सॉफ्टवेयर (Marg ERP, Busy, Tally आदि) के Stock / Closing Stock मेनू से CSV या Excel एक्सपोर्ट करें।",
            en: "Export your Closing Stock report as CSV or Excel from your billing software.",
          },
          {
            hi: "ज़रूरी कॉलम: Item Name, Qty/Stock, MRP/Rate, Batch No, Expiry Date, HSN और GST%।",
            en: "Recommended columns: Item Name, Qty/Stock, MRP/Rate, Batch No, Expiry Date, HSN, and GST%.",
          },
          {
            hi: "MediList शॉपकीपर डैशबोर्ड के इन्वेंट्री इम्पोर्ट में फाइल चुनें, प्रीव्यू देखें और सेव करें।",
            en: "Upload the file in the MediList Shopkeeper Dashboard import tool, preview matched items, and save.",
          },
        ],
      },
    ],
    ctaHref: "/shopkeeper",
    ctaLabelHi: "CSV इम्पोर्ट खोलें",
    ctaLabelEn: "Open Inventory Import",
  },
  {
    slug: "hospital-pharmacy-ptr-ptc",
    badgeHi: "अस्पताल फ़ार्मेसी",
    badgeEn: "Hospital Pharmacy",
    titleHi: "अस्पताल फ़ार्मेसी के लिए PTR और PTC मूल्य नियम",
    titleEn: "PTR & PTC Pricing Guide for Hospital Pharmacies",
    summaryHi:
      "अस्पताल परिसर या मरीज़ों को सेवा देने वाली फ़ार्मेसी में PTR (Price to Retailer) और PTC (Price to Consumer) कैसे दिखाएं।",
    summaryEn:
      "How hospital pharmacies should display PTR (Price to Retailer) and PTC (Price to Consumer) transparently.",
    readTimeMin: 3,
    sections: [
      {
        headingHi: "PTR और PTC में अंतर",
        headingEn: "PTR vs PTC Explained",
        points: [
          {
            hi: "PTR (Price to Retailer): वह थोक दर जिस पर फ़ार्मेसी को दवा प्राप्त होती है।",
            en: "PTR (Price to Retailer): The wholesale acquisition price paid by the pharmacy.",
          },
          {
            hi: "PTC (Price to Consumer): मरीज़/ग्राहक के लिए बिक्री दर (जो MRP से अधिक नहीं हो सकती)।",
            en: "PTC (Price to Consumer): The selling rate charged to the patient (cannot exceed MRP).",
          },
          {
            hi: "रजिस्ट्रेशन के समय 'Hospital Pharmacy' चुनने पर आपकी पब्लिक प्रोफ़ाइल पर PTR व PTC तुलना साफ़ दिखती है।",
            en: "Selecting 'Hospital Pharmacy' at onboarding enables transparent PTR and PTC display on your public profile.",
          },
        ],
      },
    ],
    ctaHref: "/vendor",
    ctaLabelHi: "अस्पताल फ़ार्मेसी रजिस्टर करें",
    ctaLabelEn: "Register Hospital Pharmacy",
  },
  {
    slug: "counter-qr-poster-guide",
    badgeHi: "QR व पोस्टर",
    badgeEn: "Counter QR Guide",
    titleHi: "बिलिंग काउंटर पर QR कोड और A4 पोस्टर लगाने के सही नियम",
    titleEn: "Counter QR Code & A4 Poster Placement Best Practices",
    summaryHi:
      "ग्राहकों और निरीक्षण के दौरान आसानी से स्कैन होने वाला स्थायी QR पोस्टर कैसे प्रिंट करें और कहाँ लगाएं।",
    summaryEn:
      "Best practices for printing, sizing, laminating, and testing your permanent pharmacy QR poster.",
    readTimeMin: 3,
    sections: [
      {
        headingHi: "प्रिंटिंग और प्लेसमेंट टिप्स",
        headingEn: "Printing & Placement Tips",
        points: [
          {
            hi: "A4 काउंटर पोस्टर पर QR कम से कम 8–10 सेमी (और बिल/स्टिकर पर 3 सेमी) चौड़ा और काले-सफेद रंग में रखें।",
            en: "Keep QR codes at least 8–10 cm wide on A4 counter posters (3 cm on stickers) in high-contrast black on white.",
          },
          {
            hi: "बिलिंग काउंटर पर आँखों के स्तर (eye-level) पर लैमिनेट करके लगाएं ताकि धूल या पानी से खराब न हो।",
            en: "Laminate the poster and mount it at eye level near the billing counter.",
          },
          {
            hi: "लगाने के बाद कम से कम दो अलग-अलग फोन के कैमरे से स्कैन करके टेस्ट ज़रूर करें।",
            en: "Test scanning the printed poster on two different smartphones before displaying.",
          },
        ],
      },
    ],
    ctaHref: "/shopkeeper",
    ctaLabelHi: "QR पोस्टर डाउनलोड करें",
    ctaLabelEn: "Download QR Poster",
  },
  {
    slug: "pvpi-adr-reporting-helpline",
    badgeHi: "मरीज़ सुरक्षा (PvPI)",
    badgeEn: "Patient Safety (PvPI)",
    titleHi: "दवा साइड-इफेक्ट (ADR) रिपोर्टिंग और PvPI टोल-फ्री हेल्पलाइन",
    titleEn: "PvPI Adverse Drug Reaction (ADR) Reporting & Helpline Guide",
    summaryHi:
      "भारत सरकार के Pharmacovigilance Programme of India (PvPI) और CDSCO के तहत दवा के प्रतिकूल प्रभाव की रिपोर्ट कैसे करें।",
    summaryEn:
      "How patients, doctors, and pharmacists can report suspected Adverse Drug Reactions under India's PvPI.",
    readTimeMin: 3,
    sections: [
      {
        headingHi: "हेल्पलाइन और रिपोर्टिंग तरीका",
        headingEn: "Helpline & Reporting Steps",
        points: [
          {
            hi: "किसी दवा से असामान्य या गंभीर साइड-इफेक्ट होने पर तुरंत डॉक्टर से संपर्क करें।",
            en: "Consult a qualified doctor immediately if you experience any severe or unexpected side effect.",
          },
          {
            hi: "सरकारी PvPI टोल-फ्री हेल्पलाइन: 1800-180-3024 पर कॉल करके घटना दर्ज कर सकते हैं।",
            en: "Report suspected ADRs to the Government of India PvPI toll-free helpline: 1800-180-3024.",
          },
          {
            hi: "रिपोर्ट करते समय दवा का नाम, बैच नंबर, एक्सपायरी डेट और लक्षण की तारीख नोट रखें।",
            en: "Keep the medicine name, batch number, expiry date, and symptom onset details ready when reporting.",
          },
        ],
      },
    ],
    ctaHref: "/support",
    ctaLabelHi: "MediList सहायता केंद्र",
    ctaLabelEn: "MediList Support Center",
  },
];

export function getPharmacyGuideBySlug(slug: string): PharmacyGuide | undefined {
  return PHARMACY_GUIDES.find((g) => g.slug === slug);
}
