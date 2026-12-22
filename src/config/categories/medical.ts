import { z } from "zod";
import type { CategoryConfig } from "./types";

export const medicalConfig: CategoryConfig = {
  id: "medical",
  labelHi: "मेडिकल / फ़ार्मेसी",
  labelEn: "Medical & Pharmacy",
  emoji: "💊",
  group: "health",
  defaultTheme: "medical",
  aliases: ["medical", "pharmacy", "chemist", "medical store", "chemist shop", "ayurvedic", "homeopathy", "मेडिकल", "फ़ार्मेसी"],
  accent: {
    gradientFrom: "#0d9488",
    gradientTo: "#0f766e",
    text: "#115e59",
    soft: "#f0fdfa",
    cssVars: {
      "--cat-from": "#0d9488",
      "--cat-to": "#0f766e",
      "--cat-text": "#115e59",
      "--cat-soft": "#f0fdfa",
    },
  },
  dashboard: {
    titleHi: "फ़ार्मेसी डैशबोर्ड",
    homeWidgets: ["kirana_lists", "low_stock", "expiry_alerts"],
    modules: [
      "aaj",
      "billing",
      "stock",
      "customer_lists",
      "add_items",
      "orders",
      "wholesalers",
      "assistant",
      "documents",
      "qr_page",
      "plan",
      "settings",
    ],
    quickActions: [
      { id: "new_bill", labelHi: "फ़ार्मेसी बिल", moduleId: "billing" },
      { id: "check_stock", labelHi: "दवा स्टॉक", moduleId: "stock" },
      { id: "add_med", labelHi: "दवा जोड़ें", moduleId: "add_items" },
    ],
    assistantPromptsHi: [
      "डोलो 650 10 पत्ते आए",
      "एक्सपायरी अलर्ट दिखाओ",
      "स्टॉक बताओ",
      "क्रोसिन का थोक रेट",
    ],
  },
  publicPage: {
    primaryCta: "whatsapp",
    secondaryCtas: ["call", "directions"],
    sections: ["offers", "items", "delivery", "timings", "licences", "map"],
  },
  requiredOnboardingFields: ["drugLicenseNo", "pharmacistName", "pharmacistRegNo"],
  inquiryKind: "general",
  listingCard: {
    fields: ["open24x7", "homeDelivery"],
    badgeField: "open24x7",
  },
  profileSchema: z.object({
    drugLicenseNo: z.string().max(50).optional().default(""),
    pharmacistName: z.string().max(80).optional().default(""),
    pharmacistRegNo: z.string().max(50).optional().default(""),
    open24x7: z.boolean().default(false),
    homeDelivery: z.boolean().default(false),
  }),
  liveStatusSchema: z.object({
    openNow: z.boolean().default(true),
    pharmacistOnDuty: z.boolean().default(true),
  }),
  privateFields: ["prescriptions", "h1Register", "patientDetails", "pharmacistPhotoPath"],
  compliance: {
    docTypes: ["drug_license", "pharmacist_reg", "gst"],
    verifiedBadges: ["drug_license", "pharmacist_reg"],
    featureFlags: ["FEATURE_PRESCRIPTIONS", "FEATURE_H1_REGISTER"],
  },
};
