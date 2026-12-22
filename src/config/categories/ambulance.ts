import { z } from "zod";
import type { CategoryConfig } from "./types";

const vehicleSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).max(60),
  type: z.enum(["BLS", "ALS", "ICU", "patient_transport", "dead_body_van"]).default("BLS"),
  ac: z.boolean().default(true),
  regNoMasked: z.string().max(24).default(""),
  oxygen: z.boolean().default(true),
  ventilator: z.boolean().default(false),
  paramedic: z.boolean().default(false),
});

export const ambulanceConfig: CategoryConfig = {
  id: "ambulance",
  labelHi: "एम्बुलेंस सेवा",
  labelEn: "Ambulance Service",
  emoji: "🚑",
  group: "emergency",
  defaultTheme: "medical",
  aliases: ["ambulance", "एम्बुलेंस", "emergency ambulance"],
  accent: {
    gradientFrom: "#dc2626",
    gradientTo: "#b91c1c",
    text: "#991b1b",
    soft: "#fef2f2",
    cssVars: {
      "--cat-from": "#dc2626",
      "--cat-to": "#b91c1c",
      "--cat-text": "#991b1b",
      "--cat-soft": "#fef2f2",
    },
  },
  dashboard: {
    titleHi: "एम्बुलेंस फ़्लीट डैशबोर्ड",
    homeWidgets: ["ambulance_fleet_switch", "inquiries_summary"],
    modules: [
      "aaj",
      "fleet",
      "rate_card",
      "inquiries",
      "documents",
      "profile",
      "timings",
      "qr_page",
      "plan",
      "settings",
    ],
    quickActions: [
      { id: "fleet_status", labelHi: "गाड़ी स्टेटस बदलें", moduleId: "fleet" },
      { id: "edit_rates", labelHi: "किराया रेट", moduleId: "rate_card" },
    ],
    assistantPromptsHi: [
      "गाड़ी 1 अभी उपलब्ध है",
      "गाड़ी 1 ट्रिप पर है",
      "नया कॉल बैक दिखाओ",
    ],
  },
  publicPage: {
    primaryCta: "call",
    secondaryCtas: ["whatsapp", "inquiry"],
    sections: ["emergency_108_banner", "vehicles", "coverage", "rates", "timings", "map"],
    emergencyBanner: true,
  },
  requiredOnboardingFields: ["operatorType", "available24x7"],
  inquiryKind: "callback",
  profileSchema: z.object({
    operatorType: z.enum(["private", "hospital", "ngo", "govt"]).default("private"),
    vehicles: z.array(vehicleSchema).default([]),
    coverageAreas: z.array(z.string()).default([]),
    baseFare: z.coerce.number().min(0).max(50000).optional(),
    ratePerKm: z.coerce.number().min(0).max(500).optional(),
    available24x7: z.boolean().default(true),
  }),
  liveStatusSchema: z.object({
    vehicles: z
      .record(
        z.string(),
        z.object({
          status: z.enum(["available", "on_trip", "offline"]),
          updatedAt: z.string(),
        })
      )
      .default({}),
  }),
  privateFields: ["rcDoc", "permitDoc", "insuranceDoc", "driverLicence", "driverPhone"],
  compliance: {
    docTypes: ["rc", "permit", "insurance", "driver_licence"],
    verifiedBadges: ["rc", "permit"],
  },
  listingCard: {
    fields: ["available24x7", "baseFare"],
  },
};
