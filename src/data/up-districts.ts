/**
 * Complete directory of all 75 districts of Uttar Pradesh across 18 divisions.
 * Used for statewide location resolution, shop onboarding, search, and area filtering.
 * Zero paid APIs required — instant on cheap Android phones and slow networks.
 */

export interface UpDistrict {
  slug: string;
  nameHi: string;
  nameEn: string;
  divisionHi: string;
  divisionEn: string;
  /** District headquarters / representative PIN code (full locality PIN directory requires India Post CSV import). */
  pincode: string;
  /** Optional known major city/tehsil PIN codes belonging to this district. */
  additionalPincodes?: string[];
  lat: number;
  lng: number;
}

export const UP_DISTRICTS: UpDistrict[] = [
  // Agra Division
  { slug: "agra", nameHi: "आगरा", nameEn: "Agra", divisionHi: "आगरा", divisionEn: "Agra", pincode: "282001", lat: 27.1767, lng: 78.0081 },
  { slug: "firozabad", nameHi: "फ़िरोज़ाबाद", nameEn: "Firozabad", divisionHi: "आगरा", divisionEn: "Agra", pincode: "283203", lat: 27.1592, lng: 78.3957 },
  { slug: "mainpuri", nameHi: "मैनपुरी", nameEn: "Mainpuri", divisionHi: "आगरा", divisionEn: "Agra", pincode: "205001", lat: 27.2356, lng: 79.0268 },
  { slug: "mathura", nameHi: "मथुरा", nameEn: "Mathura", divisionHi: "आगरा", divisionEn: "Agra", pincode: "281001", lat: 27.4924, lng: 77.6737 },

  // Aligarh Division
  { slug: "aligarh", nameHi: "अलीगढ़", nameEn: "Aligarh", divisionHi: "अलीगढ़", divisionEn: "Aligarh", pincode: "202001", lat: 27.8974, lng: 78.088 },
  { slug: "etah", nameHi: "एटा", nameEn: "Etah", divisionHi: "अलीगढ़", divisionEn: "Aligarh", pincode: "207001", lat: 27.5588, lng: 78.6656 },
  { slug: "hathras", nameHi: "हाथरस", nameEn: "Hathras", divisionHi: "अलीगढ़", divisionEn: "Aligarh", pincode: "204101", lat: 27.5968, lng: 78.052 },
  { slug: "kasganj", nameHi: "कासगंज", nameEn: "Kasganj", divisionHi: "अलीगढ़", divisionEn: "Aligarh", pincode: "207123", lat: 27.808, lng: 78.6458 },

  // Ayodhya Division
  { slug: "ambedkar-nagar", nameHi: "अम्बेडकर नगर", nameEn: "Ambedkar Nagar", divisionHi: "अयोध्या", divisionEn: "Ayodhya", pincode: "224122", lat: 26.4307, lng: 82.533 },
  { slug: "amethi", nameHi: "अमेठी", nameEn: "Amethi", divisionHi: "अयोध्या", divisionEn: "Ayodhya", pincode: "227405", lat: 26.1541, lng: 81.8142 },
  { slug: "ayodhya", nameHi: "अयोध्या", nameEn: "Ayodhya", divisionHi: "अयोध्या", divisionEn: "Ayodhya", pincode: "224123", lat: 26.7922, lng: 82.1998 },
  { slug: "barabanki", nameHi: "बाराबंकी", nameEn: "Barabanki", divisionHi: "अयोध्या", divisionEn: "Ayodhya", pincode: "225001", lat: 26.9268, lng: 81.1834 },
  { slug: "sultanpur", nameHi: "सुल्तानपुर", nameEn: "Sultanpur", divisionHi: "अयोध्या", divisionEn: "Ayodhya", pincode: "228001", lat: 26.2648, lng: 82.0727 },

  // Azamgarh Division
  { slug: "azamgarh", nameHi: "आज़मगढ़", nameEn: "Azamgarh", divisionHi: "आज़मगढ़", divisionEn: "Azamgarh", pincode: "276001", lat: 26.0739, lng: 83.1859 },
  { slug: "ballia", nameHi: "बलिया", nameEn: "Ballia", divisionHi: "आज़मगढ़", divisionEn: "Azamgarh", pincode: "277001", lat: 25.7584, lng: 84.1489 },
  { slug: "mau", nameHi: "मऊ", nameEn: "Mau", divisionHi: "आज़मगढ़", divisionEn: "Azamgarh", pincode: "275101", lat: 25.9417, lng: 83.5611 },

  // Bareilly Division
  { slug: "badaun", nameHi: "बदायूँ", nameEn: "Badaun", divisionHi: "बरेली", divisionEn: "Bareilly", pincode: "243601", lat: 28.0369, lng: 79.126 },
  { slug: "bareilly", nameHi: "बरेली", nameEn: "Bareilly", divisionHi: "बरेली", divisionEn: "Bareilly", pincode: "243001", lat: 28.367, lng: 79.4304 },
  { slug: "pilibhit", nameHi: "पीलीभीत", nameEn: "Pilibhit", divisionHi: "बरेली", divisionEn: "Bareilly", pincode: "262001", lat: 28.6312, lng: 79.8044 },
  { slug: "shahjahanpur", nameHi: "शाहजहाँपुर", nameEn: "Shahjahanpur", divisionHi: "बरेली", divisionEn: "Bareilly", pincode: "242001", lat: 27.8837, lng: 79.912 },

  // Basti Division
  { slug: "basti", nameHi: "बस्ती", nameEn: "Basti", divisionHi: "बस्ती", divisionEn: "Basti", pincode: "272001", lat: 26.814, lng: 82.763 },
  { slug: "sant-kabir-nagar", nameHi: "संत कबीर नगर", nameEn: "Sant Kabir Nagar", divisionHi: "बस्ती", divisionEn: "Basti", pincode: "272175", lat: 26.7745, lng: 83.0352 },
  { slug: "siddharthnagar", nameHi: "सिद्धार्थनगर", nameEn: "Siddharthnagar", divisionHi: "बस्ती", divisionEn: "Basti", pincode: "272207", lat: 27.2747, lng: 83.0956 },

  // Chitrakoot Division
  { slug: "banda", nameHi: "बांदा", nameEn: "Banda", divisionHi: "चित्रकूट", divisionEn: "Chitrakoot", pincode: "210001", lat: 25.4763, lng: 80.3396 },
  { slug: "chitrakoot", nameHi: "चित्रकूट", nameEn: "Chitrakoot", divisionHi: "चित्रकूट", divisionEn: "Chitrakoot", pincode: "210205", lat: 25.1774, lng: 80.9165 },
  { slug: "hamirpur", nameHi: "हमीरपुर", nameEn: "Hamirpur", divisionHi: "चित्रकूट", divisionEn: "Chitrakoot", pincode: "210301", lat: 25.9571, lng: 80.1481 },
  { slug: "mahoba", nameHi: "महोबा", nameEn: "Mahoba", divisionHi: "चित्रकूट", divisionEn: "Chitrakoot", pincode: "210427", lat: 25.2916, lng: 79.8732 },

  // Devipatan Division
  { slug: "bahraich", nameHi: "बहराइच", nameEn: "Bahraich", divisionHi: "देवीपाटन", divisionEn: "Devipatan", pincode: "271801", lat: 27.5743, lng: 81.595 },
  { slug: "balrampur", nameHi: "बलरामपुर", nameEn: "Balrampur", divisionHi: "देवीपाटन", divisionEn: "Devipatan", pincode: "271201", lat: 27.4307, lng: 82.1811 },
  { slug: "gonda", nameHi: "गोंडा", nameEn: "Gonda", divisionHi: "देवीपाटन", divisionEn: "Devipatan", pincode: "271001", lat: 27.134, lng: 81.9619 },
  { slug: "shravasti", nameHi: "श्रावस्ती", nameEn: "Shravasti", divisionHi: "देवीपाटन", divisionEn: "Devipatan", pincode: "271835", lat: 27.5082, lng: 81.8998 },

  // Gorakhpur Division
  { slug: "deoria", nameHi: "देवरिया", nameEn: "Deoria", divisionHi: "गोरखपुर", divisionEn: "Gorakhpur", pincode: "274001", lat: 26.5024, lng: 83.7791 },
  { slug: "gorakhpur", nameHi: "गोरखपुर", nameEn: "Gorakhpur", divisionHi: "गोरखपुर", divisionEn: "Gorakhpur", pincode: "273001", lat: 26.7606, lng: 83.3732 },
  { slug: "kushinagar", nameHi: "कुशीनगर", nameEn: "Kushinagar", divisionHi: "गोरखपुर", divisionEn: "Gorakhpur", pincode: "274304", lat: 26.7405, lng: 83.888 },
  { slug: "maharajganj", nameHi: "महराजगंज", nameEn: "Maharajganj", divisionHi: "गोरखपुर", divisionEn: "Gorakhpur", pincode: "273303", lat: 27.1449, lng: 83.562 },

  // Jhansi Division
  { slug: "jalaun", nameHi: "जालौन", nameEn: "Jalaun", divisionHi: "झाँसी", divisionEn: "Jhansi", pincode: "285123", lat: 26.1445, lng: 79.3366 },
  { slug: "jhansi", nameHi: "झाँसी", nameEn: "Jhansi", divisionHi: "झाँसी", divisionEn: "Jhansi", pincode: "284001", lat: 25.4484, lng: 78.5685 },
  { slug: "lalitpur", nameHi: "ललितपुर", nameEn: "Lalitpur", divisionHi: "झाँसी", divisionEn: "Jhansi", pincode: "284403", lat: 24.6915, lng: 78.4138 },

  // Kanpur Division
  { slug: "auraiya", nameHi: "औरैया", nameEn: "Auraiya", divisionHi: "कानपुर", divisionEn: "Kanpur", pincode: "206122", lat: 26.4638, lng: 79.5067 },
  { slug: "etawah", nameHi: "इटावा", nameEn: "Etawah", divisionHi: "कानपुर", divisionEn: "Kanpur", pincode: "206001", lat: 26.7855, lng: 79.0215 },
  { slug: "farrukhabad", nameHi: "फ़र्रुख़ाबाद", nameEn: "Farrukhabad", divisionHi: "कानपुर", divisionEn: "Kanpur", pincode: "209625", lat: 27.3923, lng: 79.5801 },
  { slug: "kannauj", nameHi: "कन्नौज", nameEn: "Kannauj", divisionHi: "कानपुर", divisionEn: "Kanpur", pincode: "209725", lat: 27.0514, lng: 79.9137 },
  { slug: "kanpur-dehat", nameHi: "कानपुर देहात", nameEn: "Kanpur Dehat", divisionHi: "कानपुर", divisionEn: "Kanpur", pincode: "209101", lat: 26.427, lng: 79.9749 },
  { slug: "kanpur-nagar", nameHi: "कानपुर नगर", nameEn: "Kanpur Nagar", divisionHi: "कानपुर", divisionEn: "Kanpur", pincode: "208001", lat: 26.4499, lng: 80.3319 },

  // Lucknow Division
  { slug: "hardoi", nameHi: "हरदोई", nameEn: "Hardoi", divisionHi: "लखनऊ", divisionEn: "Lucknow", pincode: "241001", lat: 27.3944, lng: 80.1311 },
  { slug: "lakhimpur-kheri", nameHi: "लखीमपुर खीरी", nameEn: "Lakhimpur Kheri", divisionHi: "लखनऊ", divisionEn: "Lucknow", pincode: "262701", lat: 27.9462, lng: 80.7784 },
  { slug: "lucknow", nameHi: "लखनऊ", nameEn: "Lucknow", divisionHi: "लखनऊ", divisionEn: "Lucknow", pincode: "226001", lat: 26.8467, lng: 80.9462 },
  { slug: "raebareli", nameHi: "रायबरेली", nameEn: "Raebareli", divisionHi: "लखनऊ", divisionEn: "Lucknow", pincode: "229001", lat: 26.2345, lng: 81.2409 },
  { slug: "sitapur", nameHi: "सीतापुर", nameEn: "Sitapur", divisionHi: "लखनऊ", divisionEn: "Lucknow", pincode: "261001", lat: 27.568, lng: 80.6828 },
  { slug: "unnao", nameHi: "उन्नाव", nameEn: "Unnao", divisionHi: "लखनऊ", divisionEn: "Lucknow", pincode: "209801", lat: 26.5393, lng: 80.4878 },

  // Meerut Division
  { slug: "baghpat", nameHi: "बागपत", nameEn: "Baghpat", divisionHi: "मेरठ", divisionEn: "Meerut", pincode: "250609", lat: 28.9438, lng: 77.2185 },
  { slug: "bulandshahr", nameHi: "बुलंदशहर", nameEn: "Bulandshahr", divisionHi: "मेरठ", divisionEn: "Meerut", pincode: "203001", lat: 28.4069, lng: 77.8498 },
  { slug: "gautam-buddha-nagar", nameHi: "गौतम बुद्ध नगर (नोएडा)", nameEn: "Gautam Buddha Nagar", divisionHi: "मेरठ", divisionEn: "Meerut", pincode: "201301", lat: 28.5355, lng: 77.391 },
  { slug: "ghaziabad", nameHi: "ग़ाज़ियाबाद", nameEn: "Ghaziabad", divisionHi: "मेरठ", divisionEn: "Meerut", pincode: "201001", lat: 28.6692, lng: 77.4538 },
  { slug: "hapur", nameHi: "हापुड़", nameEn: "Hapur", divisionHi: "मेरठ", divisionEn: "Meerut", pincode: "245101", lat: 28.7306, lng: 77.7759 },
  { slug: "meerut", nameHi: "मेरठ", nameEn: "Meerut", divisionHi: "मेरठ", divisionEn: "Meerut", pincode: "250001", lat: 28.9845, lng: 77.7064 },

  // Mirzapur Division
  { slug: "bhadohi", nameHi: "भदोही", nameEn: "Bhadohi", divisionHi: "मिर्ज़ापुर", divisionEn: "Mirzapur", pincode: "221401", lat: 25.3948, lng: 82.5707 },
  { slug: "mirzapur", nameHi: "मिर्ज़ापुर", nameEn: "Mirzapur", divisionHi: "मिर्ज़ापुर", divisionEn: "Mirzapur", pincode: "231001", lat: 25.1337, lng: 82.5644 },
  { slug: "sonbhadra", nameHi: "सोनभद्र", nameEn: "Sonbhadra", divisionHi: "मिर्ज़ापुर", divisionEn: "Mirzapur", pincode: "231216", lat: 24.6897, lng: 83.0684 },

  // Moradabad Division
  { slug: "amroha", nameHi: "अमरोहा", nameEn: "Amroha", divisionHi: "मुरादाबाद", divisionEn: "Moradabad", pincode: "244221", lat: 28.9034, lng: 78.4673 },
  { slug: "bijnor", nameHi: "बिजनौर", nameEn: "Bijnor", divisionHi: "मुरादाबाद", divisionEn: "Moradabad", pincode: "246701", lat: 29.3724, lng: 78.1358 },
  { slug: "moradabad", nameHi: "मुरादाबाद", nameEn: "Moradabad", divisionHi: "मुरादाबाद", divisionEn: "Moradabad", pincode: "244001", lat: 28.8386, lng: 78.7733 },
  { slug: "rampur", nameHi: "रामपुर", nameEn: "Rampur", divisionHi: "मुरादाबाद", divisionEn: "Moradabad", pincode: "244901", lat: 28.7983, lng: 79.022 },
  { slug: "sambhal", nameHi: "संभल", nameEn: "Sambhal", divisionHi: "मुरादाबाद", divisionEn: "Moradabad", pincode: "244302", additionalPincodes: ["244301", "244303", "244410", "244412"], lat: 28.5844, lng: 78.5718 },

  // Prayagraj Division
  { slug: "fatehpur", nameHi: "फ़तेहपुर", nameEn: "Fatehpur", divisionHi: "प्रयागराज", divisionEn: "Prayagraj", pincode: "212601", lat: 25.928, lng: 80.813 },
  { slug: "kaushambi", nameHi: "कौशाम्बी", nameEn: "Kaushambi", divisionHi: "प्रयागराज", divisionEn: "Prayagraj", pincode: "212207", lat: 25.5315, lng: 81.3771 },
  { slug: "pratapgarh", nameHi: "प्रतापगढ़", nameEn: "Pratapgarh", divisionHi: "प्रयागराज", divisionEn: "Prayagraj", pincode: "230001", lat: 25.8972, lng: 81.9442 },
  { slug: "prayagraj", nameHi: "प्रयागराज", nameEn: "Prayagraj", divisionHi: "प्रयागराज", divisionEn: "Prayagraj", pincode: "211001", lat: 25.4358, lng: 81.8463 },

  // Saharanpur Division
  { slug: "muzaffarnagar", nameHi: "मुज़फ़्फ़रनगर", nameEn: "Muzaffarnagar", divisionHi: "सहारनपुर", divisionEn: "Saharanpur", pincode: "251001", lat: 29.4727, lng: 77.7085 },
  { slug: "saharanpur", nameHi: "सहारनपुर", nameEn: "Saharanpur", divisionHi: "सहारनपुर", divisionEn: "Saharanpur", pincode: "247001", lat: 29.968, lng: 77.5552 },
  { slug: "shamli", nameHi: "शामली", nameEn: "Shamli", divisionHi: "सहारनपुर", divisionEn: "Saharanpur", pincode: "247776", lat: 29.4487, lng: 77.3116 },

  // Varanasi Division
  { slug: "chandauli", nameHi: "चंदौली", nameEn: "Chandauli", divisionHi: "वाराणसी", divisionEn: "Varanasi", pincode: "232104", lat: 25.2607, lng: 83.2683 },
  { slug: "ghazipur", nameHi: "ग़ाज़ीपुर", nameEn: "Ghazipur", divisionHi: "वाराणसी", divisionEn: "Varanasi", pincode: "233001", lat: 25.5878, lng: 83.5783 },
  { slug: "jaunpur", nameHi: "जौनपुर", nameEn: "Jaunpur", divisionHi: "वाराणसी", divisionEn: "Varanasi", pincode: "222001", lat: 25.7464, lng: 82.6837 },
  { slug: "varanasi", nameHi: "वाराणसी", nameEn: "Varanasi", divisionHi: "वाराणसी", divisionEn: "Varanasi", pincode: "221001", lat: 25.3176, lng: 82.9739 },
];

export const UP_DIVISIONS = Array.from(
  new Map(
    UP_DISTRICTS.map((d) => [d.divisionEn, { divisionHi: d.divisionHi, divisionEn: d.divisionEn }])
  ).values()
);

/** Check whether a 6-digit string falls in the Uttar Pradesh postal range (20xxxx–28xxxx). */
export function isValidUpPincode(pin: string): boolean {
  return /^2[0-8]\d{4}$/.test(pin.trim());
}

/** Find exact or candidate UP districts for a query or 6-digit PIN code without silently guessing ambiguous prefixes. */
export function findUpDistrictCandidates(query: string): {
  exact: UpDistrict | undefined;
  ambiguous: boolean;
  candidates: UpDistrict[];
} {
  const q = query.trim().toLowerCase().replace(/फ़/g, "फ").replace(/ज़/g, "ज").replace(/ख़/g, "ख");
  if (!q) return { exact: undefined, ambiguous: false, candidates: [] };

  // 1. Exact primary or known additional pincode match
  const exactPin = UP_DISTRICTS.find(
    (d) => d.pincode === q || (d.additionalPincodes?.includes(q) ?? false)
  );
  if (exactPin) return { exact: exactPin, ambiguous: false, candidates: [exactPin] };

  // 2. Exact slug / English / Hindi match
  const exactName = UP_DISTRICTS.find((d) => {
    const hiNorm = d.nameHi.toLowerCase().replace(/फ़/g, "फ").replace(/ज़/g, "ज").replace(/ख़/g, "ख");
    return d.slug === q || d.nameEn.toLowerCase() === q || hiNorm === q;
  });
  if (exactName) return { exact: exactName, ambiguous: false, candidates: [exactName] };

  // 3. Common aliases (e.g., "noida" -> Gautam Buddha Nagar, "allahabad" -> Prayagraj, "banaras" -> Varanasi)
  const aliases: Record<string, string> = {
    noida: "gautam-buddha-nagar",
    नोएडा: "gautam-buddha-nagar",
    allahabad: "prayagraj",
    इलाहाबाद: "prayagraj",
    faizabad: "ayodhya",
    फैजाबाद: "ayodhya",
    banaras: "varanasi",
    kashi: "varanasi",
    बनारस: "varanasi",
    kanpur: "kanpur-nagar",
    कानपुर: "kanpur-nagar",
  };
  if (aliases[q]) {
    const found = UP_DISTRICTS.find((d) => d.slug === aliases[q]);
    return { exact: found, ambiguous: false, candidates: found ? [found] : [] };
  }

  // 4. Partial name match
  const partials = UP_DISTRICTS.filter((d) => {
    const hiNorm = d.nameHi.toLowerCase().replace(/फ़/g, "फ").replace(/ज़/g, "ज").replace(/ख़/g, "ख");
    return (
      d.slug.includes(q) ||
      d.nameEn.toLowerCase().includes(q) ||
      hiNorm.includes(q)
    );
  });
  if (partials.length === 1) return { exact: partials[0], ambiguous: false, candidates: partials };
  if (partials.length > 1) return { exact: undefined, ambiguous: true, candidates: partials };

  // 5. 3-digit UP pincode prefix match — ONLY auto-select if unique; otherwise return ambiguous candidates.
  if (isValidUpPincode(q)) {
    const prefix = q.slice(0, 3);
    const prefixMatches = UP_DISTRICTS.filter(
      (d) =>
        d.pincode.startsWith(prefix) ||
        (d.additionalPincodes?.some((p) => p.startsWith(prefix)) ?? false)
    );
    if (prefixMatches.length === 1) {
      return { exact: prefixMatches[0], ambiguous: false, candidates: prefixMatches };
    }
    if (prefixMatches.length > 1) {
      return { exact: undefined, ambiguous: true, candidates: prefixMatches };
    }
  }

  return { exact: undefined, ambiguous: false, candidates: [] };
}

/**
 * Find a UP district by exact/unambiguous Hindi name, English name, slug, or PIN code.
 * Never silently guesses one district when a 3-digit PIN prefix spans multiple districts (e.g. 244xxx).
 */
export function findUpDistrict(query: string): UpDistrict | undefined {
  return findUpDistrictCandidates(query).exact;
}
