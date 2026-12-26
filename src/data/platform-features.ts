/**
 * What MediList gives a business, and how to register. Plain statements about
 * the product only: no government-rule claims. Price: first month free, then ₹99/month.
 */
export interface PlatformFeatureItem {
  id: "page" | "listing" | "qr" | "store-panel" | "health-panel" | "wholesale-panel";
  titleHi: string;
  titleEn: string;
  descHi: string;
  descEn: string;
  forHi: string;
  forEn: string;
}

export const PLATFORM_FEATURES: PlatformFeatureItem[] = [
  {
    id: "page",
    titleHi: "अपना पब्लिक पेज, 15 डिज़ाइन",
    titleEn: "Your own public page, 15 designs",
    descHi: "नाम, पता, समय, फ़ोन, नक्शा, लाइसेंस और फ़ोटो एक पेज पर। अपना लिंक मिलता है, चाहें तो अपना डोमेन भी जोड़ें।",
    descEn: "Name, address, hours, phone, map, licence and photos on one page. You get your own link and can add your own domain.",
    forHi: "सबके लिए",
    forEn: "Everyone",
  },
  {
    id: "listing",
    titleHi: "पास के मरीज़ आपको खोज पाएँ",
    titleEn: "Nearby patients can find you",
    descHi: "आपका स्टोर या अस्पताल MediList की खोज और कैटेगरी लिस्ट में दिखता है। मरीज़ सीधे कॉल, WhatsApp या रास्ता देख सकते हैं।",
    descEn: "Your store or hospital shows in MediList search and category lists. Patients can call, WhatsApp or get directions directly.",
    forHi: "सबके लिए",
    forEn: "Everyone",
  },
  {
    id: "qr",
    titleHi: "काउंटर के लिए QR पोस्टर",
    titleEn: "QR poster for your counter",
    descHi: "डैशबोर्ड से A4 पोस्टर डाउनलोड करें और प्रिंट करके लगाएँ। ग्राहक स्कैन करके आपका पेज खोलते हैं।",
    descEn: "Download an A4 poster from your dashboard and put it up. Customers scan it to open your page.",
    forHi: "सबके लिए",
    forEn: "Everyone",
  },
  {
    id: "store-panel",
    titleHi: "मेडिकल स्टोर पैनल",
    titleEn: "Medical store panel",
    descHi: "दवाओं की लिस्ट और स्टॉक (Marg, Busy, Tally, Excel या हाथ से), बिलिंग और H1 दवाओं का रिकॉर्ड।",
    descEn: "Medicine list and stock (Marg, Busy, Tally, Excel or by hand), billing and a record of H1 medicines.",
    forHi: "मेडिकल स्टोर",
    forEn: "Medical stores",
  },
  {
    id: "health-panel",
    titleHi: "अस्पताल और क्लिनिक पैनल",
    titleEn: "Hospital and clinic panel",
    descHi: "डॉक्टर, OPD का समय, सेवाएँ और जाँचें, और मरीज़ों की अपॉइंटमेंट पूछताछ।",
    descEn: "Doctors, OPD hours, services and tests, and appointment requests from patients.",
    forHi: "अस्पताल, क्लिनिक, लैब",
    forEn: "Hospitals, clinics, labs",
  },
  {
    id: "wholesale-panel",
    titleHi: "होलसेलर पैनल",
    titleEn: "Wholesaler panel",
    descHi: "थोक रेट, मेडिकल स्टोर से ऑर्डर और GST बिल।",
    descEn: "Wholesale rates, orders from medical stores and GST invoices.",
    forHi: "दवा होलसेलर",
    forEn: "Medicine wholesalers",
  },
];

export interface RegistrationStep {
  titleHi: string;
  titleEn: string;
  descHi: string;
  descEn: string;
}

export const REGISTRATION_STEPS: RegistrationStep[] = [
  {
    titleHi: "खाता बनाएँ",
    titleEn: "Create an account",
    descHi: "रजिस्टर पेज पर अपने मोबाइल नंबर या ईमेल से खाता बनाएँ।",
    descEn: "Create an account with your mobile number or email on the register page.",
  },
  {
    titleHi: "बिज़नेस का प्रकार चुनें",
    titleEn: "Choose your business type",
    descHi: "मेडिकल स्टोर, दवा होलसेलर, अस्पताल, क्लिनिक, लैब या एम्बुलेंस।",
    descEn: "Medical store, medicine wholesaler, hospital, clinic, lab or ambulance.",
  },
  {
    titleHi: "जानकारी भरें",
    titleEn: "Fill in your details",
    descHi: "नाम, पता, नक्शे पर जगह, खुलने का समय और फ़ोन नंबर।",
    descEn: "Name, address, map location, opening hours and phone number.",
  },
  {
    titleHi: "पेज का डिज़ाइन चुनें",
    titleEn: "Pick a page design",
    descHi: "15 में से कोई भी डिज़ाइन। बाद में कभी भी बदल सकते हैं।",
    descEn: "Any of the 15 designs. You can change it any time later.",
  },
  {
    titleHi: "लाइसेंस और कागज़ जोड़ें",
    titleEn: "Add licence and papers",
    descHi: "लाइसेंस नंबर और फ़ोटो, फ़ार्मासिस्ट की जानकारी या GSTIN, जो आपके बिज़नेस पर लागू हो।",
    descEn: "Licence number and photo, pharmacist details or GSTIN, whichever applies to your business.",
  },
  {
    titleHi: "जाँच के बाद पेज लाइव, पहला महीना फ़्री",
    titleEn: "Page goes live after the check, first month free",
    descHi: "हमारी टीम जानकारी जाँचती है। इसके बाद आपका पेज सबको दिखता है और QR पोस्टर डाउनलोड कर सकते हैं। अभी कोई भुगतान नहीं।",
    descEn: "Our team checks your details. Then your page is public and you can download the QR poster. Nothing to pay yet.",
  },
  {
    titleHi: "फ़्री महीने के बाद ₹99/माह",
    titleEn: "₹99/month after the free month",
    descHi: "महीना खत्म होने से पहले डैशबोर्ड याद दिलाता है। UPI से भुगतान करके UTR भेजें, पेज लाइव रहता है।",
    descEn: "Your dashboard reminds you before the month ends. Pay by UPI and send the UTR, and your page stays live.",
  },
];

/** What to keep ready before registering, by business type. */
export const KEEP_READY: Array<{ hi: string; en: string; itemsHi: string[]; itemsEn: string[] }> = [
  {
    hi: "मेडिकल स्टोर",
    en: "Medical store",
    itemsHi: ["ड्रग लाइसेंस नंबर और फ़ोटो", "फ़ार्मासिस्ट का नाम और रजिस्ट्रेशन नंबर", "दुकान की एक फ़ोटो"],
    itemsEn: ["Drug licence number and photo", "Pharmacist's name and registration number", "A photo of the shop"],
  },
  {
    hi: "दवा होलसेलर",
    en: "Medicine wholesaler",
    itemsHi: ["होलसेल ड्रग लाइसेंस (20B/21B)", "GSTIN", "गोदाम या दुकान का पता"],
    itemsEn: ["Wholesale drug licence (20B/21B)", "GSTIN", "Warehouse or shop address"],
  },
  {
    hi: "अस्पताल / क्लिनिक / लैब",
    en: "Hospital / clinic / lab",
    itemsHi: ["पंजीकरण नंबर", "डॉक्टरों के नाम और OPD का समय", "सेवाओं और जाँचों की लिस्ट"],
    itemsEn: ["Registration number", "Doctors' names and OPD hours", "List of services and tests"],
  },
];
