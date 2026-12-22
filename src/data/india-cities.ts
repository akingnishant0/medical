export interface IndiaCity {
  slug: string;
  nameHi: string;
  nameEn: string;
  stateEn: string;
  pincode: string;
  lat: number;
  lng: number;
}

/** Major Indian cities & state/UT capitals for instant Pan-India offline fallback. */
export const INDIA_MAJOR_CITIES: IndiaCity[] = [
  { slug: "new-delhi", nameHi: "नई दिल्ली", nameEn: "New Delhi", stateEn: "Delhi", pincode: "110001", lat: 28.6139, lng: 77.209 },
  { slug: "delhi", nameHi: "दिल्ली", nameEn: "Delhi", stateEn: "Delhi", pincode: "110001", lat: 28.7041, lng: 77.1025 },
  { slug: "gurugram", nameHi: "गुरुग्राम", nameEn: "Gurugram", stateEn: "Haryana", pincode: "122001", lat: 28.4595, lng: 77.0266 },
  { slug: "faridabad", nameHi: "फ़रीदाबाद", nameEn: "Faridabad", stateEn: "Haryana", pincode: "121001", lat: 28.4089, lng: 77.3178 },
  { slug: "mumbai", nameHi: "मुंबई", nameEn: "Mumbai", stateEn: "Maharashtra", pincode: "400001", lat: 19.076, lng: 72.8777 },
  { slug: "pune", nameHi: "पुणे", nameEn: "Pune", stateEn: "Maharashtra", pincode: "411001", lat: 18.5204, lng: 73.8567 },
  { slug: "nagpur", nameHi: "नागपुर", nameEn: "Nagpur", stateEn: "Maharashtra", pincode: "440001", lat: 21.1458, lng: 79.0882 },
  { slug: "bengaluru", nameHi: "बेंगलुरु", nameEn: "Bengaluru", stateEn: "Karnataka", pincode: "560001", lat: 12.9716, lng: 77.5946 },
  { slug: "hyderabad", nameHi: "हैदराबाद", nameEn: "Hyderabad", stateEn: "Telangana", pincode: "500001", lat: 17.385, lng: 78.4867 },
  { slug: "chennai", nameHi: "चेन्नई", nameEn: "Chennai", stateEn: "Tamil Nadu", pincode: "600001", lat: 13.0827, lng: 80.2707 },
  { slug: "kolkata", nameHi: "कोलकाता", nameEn: "Kolkata", stateEn: "West Bengal", pincode: "700001", lat: 22.5726, lng: 88.3639 },
  { slug: "jaipur", nameHi: "जयपुर", nameEn: "Jaipur", stateEn: "Rajasthan", pincode: "302001", lat: 26.9124, lng: 75.7873 },
  { slug: "jodhpur", nameHi: "जोधपुर", nameEn: "Jodhpur", stateEn: "Rajasthan", pincode: "342001", lat: 26.2389, lng: 73.0243 },
  { slug: "udaipur", nameHi: "उदयपुर", nameEn: "Udaipur", stateEn: "Rajasthan", pincode: "313001", lat: 24.5854, lng: 73.7125 },
  { slug: "patna", nameHi: "पटना", nameEn: "Patna", stateEn: "Bihar", pincode: "800001", lat: 25.5941, lng: 85.1376 },
  { slug: "ranchi", nameHi: "रांची", nameEn: "Ranchi", stateEn: "Jharkhand", pincode: "834001", lat: 23.3441, lng: 85.3096 },
  { slug: "bhopal", nameHi: "भोपाल", nameEn: "Bhopal", stateEn: "Madhya Pradesh", pincode: "462001", lat: 23.2599, lng: 77.4126 },
  { slug: "indore", nameHi: "इंदौर", nameEn: "Indore", stateEn: "Madhya Pradesh", pincode: "452001", lat: 22.7196, lng: 75.8577 },
  { slug: "ahmedabad", nameHi: "अहमदाबाद", nameEn: "Ahmedabad", stateEn: "Gujarat", pincode: "380001", lat: 23.0225, lng: 72.5714 },
  { slug: "surat", nameHi: "सूरत", nameEn: "Surat", stateEn: "Gujarat", pincode: "395001", lat: 21.1702, lng: 72.8311 },
  { slug: "chandigarh", nameHi: "चंडीगढ़", nameEn: "Chandigarh", stateEn: "Chandigarh", pincode: "160001", lat: 30.7333, lng: 76.7794 },
  { slug: "dehradun", nameHi: "देहरादून", nameEn: "Dehradun", stateEn: "Uttarakhand", pincode: "248001", lat: 30.3165, lng: 78.0322 },
  { slug: "haridwar", nameHi: "हरिद्वार", nameEn: "Haridwar", stateEn: "Uttarakhand", pincode: "249401", lat: 29.9457, lng: 78.1642 },
  { slug: "ludhiana", nameHi: "लुधियाना", nameEn: "Ludhiana", stateEn: "Punjab", pincode: "141001", lat: 30.901, lng: 75.8573 },
  { slug: "amritsar", nameHi: "अमृतसर", nameEn: "Amritsar", stateEn: "Punjab", pincode: "143001", lat: 31.634, lng: 74.8723 },
  { slug: "bhubaneswar", nameHi: "भुवनेश्वर", nameEn: "Bhubaneswar", stateEn: "Odisha", pincode: "751001", lat: 20.2961, lng: 85.8245 },
  { slug: "guwahati", nameHi: "गुवाहाटी", nameEn: "Guwahati", stateEn: "Assam", pincode: "781001", lat: 26.1445, lng: 91.7362 },
  { slug: "raipur", nameHi: "रायपुर", nameEn: "Raipur", stateEn: "Chhattisgarh", pincode: "492001", lat: 21.2514, lng: 81.6296 },
  { slug: "kochi", nameHi: "कोच्चि", nameEn: "Kochi", stateEn: "Kerala", pincode: "682001", lat: 9.9312, lng: 76.2673 },
  { slug: "visakhapatnam", nameHi: "विशाखापट्टनम", nameEn: "Visakhapatnam", stateEn: "Andhra Pradesh", pincode: "530001", lat: 17.6868, lng: 83.2185 },
  { slug: "srinagar", nameHi: "श्रीनगर", nameEn: "Srinagar", stateEn: "Jammu & Kashmir", pincode: "190001", lat: 34.0837, lng: 74.7973 },
  { slug: "shimla", nameHi: "शिमला", nameEn: "Shimla", stateEn: "Himachal Pradesh", pincode: "171001", lat: 31.1048, lng: 77.1734 },
];
