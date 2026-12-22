export type ServiceUnit = "प्रति काम" | "प्रति घंटा" | "प्रति वर्ग फ़ुट";

export interface ServicePresetItem {
  id: string;
  name: string;
  /** Empty by default — the service pro fills their own price. Never invent prices. */
  price: number | null;
  unit: ServiceUnit;
}

export interface ServicePresetFaq {
  id: string;
  question: string;
  answer: string;
}

export interface ServicePreset {
  serviceId: string;
  labelHi: string;
  items: ServicePresetItem[];
  faqs: ServicePresetFaq[];
}

function makePreset(
  serviceId: string,
  labelHi: string,
  jobs: Array<{ name: string; unit?: ServiceUnit }>,
  questions: [string, string, string]
): ServicePreset {
  return {
    serviceId,
    labelHi,
    items: jobs.map((j, idx) => ({
      id: `${serviceId}_job_${idx + 1}`,
      name: j.name,
      price: null,
      unit: j.unit || "प्रति काम",
    })),
    faqs: questions.map((q, idx) => ({
      id: `${serviceId}_faq_${idx + 1}`,
      question: q,
      answer: "",
    })),
  };
}

export const SERVICE_PRESETS: Record<string, ServicePreset> = {
  plumber: makePreset(
    "plumber",
    "प्लंबर",
    [
      { name: "नल ठीक करना" },
      { name: "पाइप लीकेज" },
      { name: "टंकी फ़िटिंग" },
      { name: "बाथरूम फ़िटिंग" },
      { name: "सिंक व ड्रेन जाम खोलना" },
      { name: "मोटर / पंप कनेक्शन" },
    ],
    [
      "क्या विज़िटिंग चार्ज काम तय होने पर एडजस्ट होता है?",
      "क्या पाइप या नल का सामान ग्राहक को लाना होगा?",
      "आपातकालीन लीकेज के लिए कितनी देर में आ सकते हैं?",
    ]
  ),
  electrician: makePreset(
    "electrician",
    "इलेक्ट्रीशियन",
    [
      { name: "पंखा लगाना" },
      { name: "वायरिंग" },
      { name: "MCB बदलना" },
      { name: "इन्वर्टर कनेक्शन" },
      { name: "स्विच बोर्ड मरम्मत" },
      { name: "गीज़र / हीटर पॉइंट" },
    ],
    [
      "क्या विज़िटिंग चार्ज अलग से लगेगा?",
      "क्या नई वायरिंग के लिए सामग्री आप लाते हैं?",
      "काम की कितनी वारंटी मिलती है?",
    ]
  ),
  carpenter: makePreset(
    "carpenter",
    "बढ़ई (कारपेंटर)",
    [
      { name: "दरवाज़ा व कब्ज़ा मरम्मत" },
      { name: "ताला / हैंडल लगाना" },
      { name: "अलमारी / दराज़ ठीक करना" },
      { name: "बेड व फ़र्नीचर असेंबली" },
      { name: "पर्दा रॉड / शेल्फ़ लगाना" },
    ],
    [
      "क्या छोटा काम भी घर आकर करते हैं?",
      "क्या प्लाईवुड और हार्डवेयर ग्राहक का होता है?",
      "प्रति घंटा या प्रति काम किस हिसाब से चार्ज होता है?",
    ]
  ),
  painter: makePreset(
    "painter",
    "पेंटर",
    [
      { name: "दीवार पुट्टी व प्राइमर", unit: "प्रति वर्ग फ़ुट" },
      { name: "कमरा पेंटिंग", unit: "प्रति वर्ग फ़ुट" },
      { name: "वॉटरप्रूफ़िंग कोटिंग", unit: "प्रति वर्ग फ़ुट" },
      { name: "दरवाज़ा व ग्रिल पेंट" },
    ],
    [
      "क्या पेंट और सामग्री की क़ीमत अलग होती है?",
      "एक कमरे को पेंट करने में कितना समय लगता है?",
      "क्या आप मुफ़्त नाप-जोख और अनुमान देते हैं?",
    ]
  ),
  mason: makePreset(
    "mason",
    "राजमिस्त्री (मेसन)",
    [
      { name: "प्लास्टर मरम्मत", unit: "प्रति वर्ग फ़ुट" },
      { name: "टाइल / मार्बल लगाना", unit: "प्रति वर्ग फ़ुट" },
      { name: "ईंट दीवार चिनाई", unit: "प्रति वर्ग फ़ुट" },
      { name: "बाथरूम लीकेज सील" },
    ],
    [
      "क्या मज़दूर (बेलदार) साथ लाते हैं?",
      "क्या प्रति वर्ग फ़ुट रेट बिना सामग्री का है?",
      "छोटी मरम्मत के लिए न्यूनतम चार्ज क्या है?",
    ]
  ),
  "house-cleaning": makePreset(
    "house-cleaning",
    "घर की सफ़ाई",
    [
      { name: "पूरे घर की डीप क्लीनिंग" },
      { name: "बाथरूम सफ़ाई" },
      { name: "किचन व चिमनी सफ़ाई" },
      { name: "पानी की टंकी सफ़ाई" },
      { name: "सोफ़ा / गद्दा क्लीनिंग" },
    ],
    [
      "क्या सफ़ाई के केमिकल व मशीन आप लाते हैं?",
      "पूरे घर की सफ़ाई में कितने लोग आते हैं?",
      "कितना समय पहले बुकिंग करनी होगी?",
    ]
  ),
  "pest-control": makePreset(
    "pest-control",
    "पेस्ट कंट्रोल",
    [
      { name: "कॉकरोच व चींटी ट्रीटमेंट" },
      { name: "दीमक (Termite) ट्रीटमेंट", unit: "प्रति वर्ग फ़ुट" },
      { name: "खटमल ट्रीटमेंट" },
      { name: "चूहा नियंत्रण" },
    ],
    [
      "क्या इस्तेमाल होने वाली दवा बच्चों और पालतू जानवरों के लिए सुरक्षित है?",
      "ट्रीटमेंट के बाद घर कितने घंटे बंद रखना होगा?",
      "दीमक ट्रीटमेंट पर कितने समय की सेवा गारंटी है?",
    ]
  ),
  "ac-repair": makePreset(
    "ac-repair",
    "AC रिपेयर",
    [
      { name: "सर्विस" },
      { name: "गैस भरना" },
      { name: "लगाना / हटाना" },
      { name: "कूलिंग व लीकेज जाँच" },
      { name: "PCB / कैपेसिटर बदलना" },
    ],
    [
      "क्या फ़ोम-जेट या सामान्य सर्विस दोनों उपलब्ध हैं?",
      "गैस चार्जिंग के बाद लीकेज की जाँच शामिल है?",
      "विंडो और स्प्लिट AC दोनों की मरम्मत होती है?",
    ]
  ),
  "refrigerator-repair": makePreset(
    "refrigerator-repair",
    "फ़्रिज रिपेयर",
    [
      { name: "फ़्रिज जांच व विज़िट" },
      { name: "गैस भरना" },
      { name: "थर्मोस्टेट / रिले बदलना" },
      { name: "कंप्रेसर मरम्मत" },
      { name: "डोर रबर बदलना" },
    ],
    [
      "क्या सिंगल और डबल डोर दोनों फ़्रिज ठीक होते हैं?",
      "क्या मरम्मत घर पर ही हो जाती है?",
      "पुर्ज़े बदलने पर वारंटी मिलती है?",
    ]
  ),
  "washing-machine-repair": makePreset(
    "washing-machine-repair",
    "वॉशिंग मशीन रिपेयर",
    [
      { name: "मशीन जांच व सर्विस" },
      { name: "ड्रेन / स्पिन मोटर मरम्मत" },
      { name: "इनलेट वाल्व / पाइप बदलना" },
      { name: "PCB बोर्ड रिपेयर" },
    ],
    [
      "क्या फ़्रंट लोड और टॉप लोड दोनों मशीनें ठीक होती हैं?",
      "क्या पुराने पुर्ज़े बदलकर नए की रसीद मिलती है?",
      "जाँच का न्यूनतम शुल्क कितना है?",
    ]
  ),
  "ro-water-service": makePreset(
    "ro-water-service",
    "RO वाटर सर्विस",
    [
      { name: "RO फ़िल्टर सर्विस" },
      { name: "मेम्ब्रेन बदलना" },
      { name: "नया RO इंस्टॉलेशन" },
      { name: "TDS जाँच व पंप मरम्मत" },
    ],
    [
      "क्या सभी ब्रांड के RO फ़िल्टर उपलब्ध हैं?",
      "सर्विस के बाद पानी का TDS चेक किया जाता है?",
      "कितने महीने में RO सर्विस करवानी चाहिए?",
    ]
  ),
  "appliance-repair": makePreset(
    "appliance-repair",
    "अन्य उपकरण रिपेयर",
    [
      { name: "मिक्सर ग्राइंडर मरम्मत" },
      { name: "माइक्रोवेव ओवन रिपेयर" },
      { name: "गीज़र मरम्मत" },
      { name: "इंडक्शन चूल्हा रिपेयर" },
    ],
    [
      "क्या छोटे उपकरण दुकान पर लाकर देने होंगे?",
      "अनुमानित खर्च पहले बताया जाता है?",
      "मरम्मत में कितना समय लगता है?",
    ]
  ),
  mechanic: makePreset(
    "mechanic",
    "मैकेनिक",
    [
      { name: "बाइक सामान्य सर्विस" },
      { name: "कार सामान्य सर्विस" },
      { name: "बैटरी / स्टार्टिंग समस्या" },
      { name: "ब्रेक व क्लच मरम्मत" },
      { name: "ऑन-रोड पंक्चर / सहायता" },
    ],
    [
      "क्या रास्ते में गाड़ी बंद होने पर ऑन-स्पॉट सेवा मिलती है?",
      "क्या इंजन ऑयल और स्पेयर पार्ट्स की कीमत अलग होती है?",
      "सर्विसिंग में कितना समय लगता है?",
    ]
  ),
  "cctv-installation": makePreset(
    "cctv-installation",
    "CCTV इंस्टॉलेशन",
    [
      { name: "नया कैमरा सेटअप (प्रति कैमरा)" },
      { name: "DVR / हार्ड डिस्क सेटअप" },
      { name: "मोबाइल पर लाइव व्यू सेटअप" },
      { name: "कैमरा केबल व कनेक्टर मरम्मत" },
    ],
    [
      "क्या कैमरा और केबल आपके पास से भी मिल जाते हैं?",
      "मोबाइल ऐप में रिकॉर्डिंग देखने की सेटिंग शामिल है?",
      "साइट विज़िट के बाद कोटेशन देते हैं?",
    ]
  ),
  "computer-repair": makePreset(
    "computer-repair",
    "कंप्यूटर रिपेयर",
    [
      { name: "विंडोज़ / सॉफ़्टवेयर इंस्टॉल" },
      { name: "SSD / RAM अपग्रेड" },
      { name: "लैपटॉप कीबोर्ड / स्क्रीन बदलना" },
      { name: "प्रिंटर व नेटवर्क सेटअप" },
    ],
    [
      "क्या घर या दुकान पर आकर भी कंप्यूटर ठीक करते हैं?",
      "डेटा सुरक्षित रहने की सावधानी रखी जाती है?",
      "क्या पुराने लैपटॉप की बैटरी भी बदलते हैं?",
    ]
  ),
  "mobile-repair": makePreset(
    "mobile-repair",
    "मोबाइल रिपेयर",
    [
      { name: "स्क्रीन / कॉम्बो बदलना" },
      { name: "बैटरी बदलना" },
      { name: "चार्जिंग जैक मरम्मत" },
      { name: "सॉफ़्टवेयर / हैंग समस्या" },
    ],
    [
      "स्क्रीन बदलने में कितना समय लगता है?",
      "क्या ओरिजिनल और कॉपी दोनों क्वालिटी विकल्प उपलब्ध हैं?",
      "मरम्मत के दौरान फ़ोन का डेटा सुरक्षित रहता है?",
    ]
  ),
};

export function getServicePreset(serviceTypeOrCategory?: string | null): ServicePreset | null {
  if (!serviceTypeOrCategory) return null;
  const lc = serviceTypeOrCategory.trim().toLowerCase();
  if (lc in SERVICE_PRESETS) return SERVICE_PRESETS[lc];
  for (const preset of Object.values(SERVICE_PRESETS)) {
    if (lc.includes(preset.serviceId) || lc.includes(preset.labelHi.toLowerCase())) {
      return preset;
    }
  }
  return null;
}
