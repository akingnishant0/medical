import { z } from "zod";
import type { CategoryConfig } from "./types";

export const otherConfig: CategoryConfig = {
  id: "other",
  labelHi: "अन्य दुकान / व्यवसाय",
  labelEn: "Other Business",
  emoji: "🏪",
  group: "other",
  defaultTheme: "minimal",
  aliases: [
    "other",
    "bank & atm",
    "bank-atm",
    "bank",
    "atm",
    "अन्य",
  ],
  accent: {
    gradientFrom: "#f97316",
    gradientTo: "#c2410c",
    text: "#9a3412",
    soft: "#fff7ed",
    cssVars: {
      "--cat-from": "#f97316",
      "--cat-to": "#c2410c",
      "--cat-text": "#9a3412",
      "--cat-soft": "#fff7ed",
    },
  },
  dashboard: {
    titleHi: "दुकान व बिज़नेस डैशबोर्ड",
    homeWidgets: ["inquiries_summary", "quick_timings"],
    modules: [
      "aaj",
      "rate_card",
      "notices",
      "inquiries",
      "profile",
      "timings",
      "gallery",
      "documents",
      "assistant",
      "qr_page",
      "plan",
      "settings",
    ],
    quickActions: [
      { id: "edit_services", labelHi: "सेवाएँ व उत्पाद", moduleId: "rate_card" },
      { id: "post_notice", labelHi: "नया नोटिस", moduleId: "notices" },
    ],
    assistantPromptsHi: [
      "आज की पूछताछ बताओ",
      "दुकान का समय अपडेट करो",
    ],
  },
  publicPage: {
    primaryCta: "call",
    secondaryCtas: ["whatsapp", "directions", "inquiry"],
    sections: ["about", "services", "notices", "timings", "contact", "map"],
  },
  requiredOnboardingFields: ["specialization"],
  inquiryKind: "general",
  profileSchema: z.object({
    specialization: z.string().max(160).optional().default(""),
    serviceAreas: z.string().max(160).optional().default(""),
    visitingFee: z.coerce.number().min(0).max(50000).nullable().optional().default(null),
    servicesList: z
      .array(
        z.object({
          id: z.string(),
          name: z.string().max(80),
          rate: z.string().max(40),
          note: z.string().max(120).optional(),
        })
      )
      .optional()
      .default([]),
  }),
  liveStatusSchema: z.object({
    openNow: z.boolean().default(true),
  }),
  privateFields: [],
  compliance: {
    docTypes: ["udyam", "gst"],
    verifiedBadges: ["gst"],
  },
  listingCard: {
    fields: ["specialization"],
  },
};
