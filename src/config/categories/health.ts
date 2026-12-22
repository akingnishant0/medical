import { z } from "zod";
import type { CategoryConfig } from "./types";

const scheduleFields = {
  bookingEnabled: z.boolean().default(false),
  opdWeekdays: z.array(z.number().int().min(0).max(6)).default([1, 2, 3, 4, 5, 6]),
  weekdays: z.array(z.number().int().min(0).max(6)).default([1, 2, 3, 4, 5, 6]),
  sessions: z
    .array(z.object({ start: z.string().max(10), end: z.string().max(10) }))
    .max(3)
    .default([{ start: "10:00", end: "14:00" }]),
  slotMinutes: z.coerce.number().refine((v) => [10, 15, 20, 30].includes(v), {
    message: "Invalid slotMinutes",
  }).default(15),
  maxPerSlot: z.coerce.number().int().min(1).max(10).default(2),
  bookingWindowDays: z.coerce.number().int().min(1).max(14).default(7),
  sameDayCutoffMinutes: z.coerce.number().int().min(0).max(720).default(60),
  leaveDates: z.array(z.string()).default([]),
};

const doctorSchema = z.object({
  id: z.string().optional(),
  updatedAt: z.string().optional(),
  name: z.string().min(1).max(80),
  qualification: z.string().max(80).default(""),
  speciality: z.string().max(80).default(""),
  regNo: z.string().max(50).default(""),
  council: z.string().max(60).default("UPMC"),
  opdDays: z.string().max(60).default("सोम–शनि"),
  opdTime: z.string().max(60).default("10:00–14:00"),
  fee: z.coerce.number().min(0).max(50000).default(200),
  ...scheduleFields,
});

export const healthConfig: CategoryConfig = {
  id: "health",
  labelHi: "अस्पताल / क्लिनिक / नर्सिंग होम",
  labelEn: "Hospital & Clinic",
  emoji: "🏥",
  group: "health",
  defaultTheme: "clinic",
  aliases: [
    "health",
    "hospital",
    "clinic",
    "doctor",
    "doctor / clinic",
    "hospital / nursing home",
    "nursing home",
    "nursing_home",
    "dentist",
    "pathology",
    "pathology lab",
    "diagnostic",
    "अस्पताल",
    "क्लिनिक",
    "डॉक्टर",
  ],
  accent: {
    gradientFrom: "#0284c7",
    gradientTo: "#0369a1",
    text: "#075985",
    soft: "#f0f9ff",
    cssVars: {
      "--cat-from": "#0284c7",
      "--cat-to": "#0369a1",
      "--cat-text": "#075985",
      "--cat-soft": "#f0f9ff",
    },
  },
  dashboard: {
    titleHi: "अस्पताल व क्लिनिक डैशबोर्ड",
    homeWidgets: ["health_emergency_beds", "health_opd_today", "inquiries_summary"],
    modules: [
      "aaj",
      "appointments",
      "bookings",
      "opd_doctors",
      "facilities_beds",
      "emergency",
      "inquiries",
      "notices",
      "timings",
      "profile",
      "documents",
      "qr_page",
      "plan",
      "settings",
    ],
    quickActions: [
      { id: "update_beds", labelHi: "बेड अपडेट करें", moduleId: "facilities_beds" },
      { id: "add_doctor", labelHi: "डॉक्टर जोड़ें", moduleId: "opd_doctors" },
      { id: "view_inquiries", labelHi: "पूछताछ देखें", moduleId: "inquiries" },
    ],
    assistantPromptsHi: [
      "आज के OPD डॉक्टर दिखाओ",
      "इमरजेंसी अभी खुली है",
      "जनरल बेड 5 खाली हैं",
    ],
  },
  publicPage: {
    primaryCta: "call",
    secondaryCtas: ["whatsapp", "directions", "inquiry"],
    sections: [
      "emergency_108_banner",
      "doctors_opd",
      "beds",
      "departments",
      "facilities",
      "empanelments",
      "notices",
      "timings",
      "map",
    ],
    emergencyBanner: true,
  },
  requiredOnboardingFields: ["facilityType", "establishmentRegNo"],
  inquiryKind: "appointment",
  listingCard: {
    fields: ["emergencyOpen", "nextOpd"],
    badgeField: "emergencyOpen",
  },
  bookingSpec: {
    kind: "appointment",
    mode: "slot",
    resourceLabelHi: "डॉक्टर",
    needsLocality: false,
    showItems: false,
    flag: "FEATURE_HEALTH_APPOINTMENTS",
    extraGates: ["establishment_verified"],
    dashboardLabelHi: "अपॉइंटमेंट",
  },
  profileSchema: z.object({
    facilityType: z.enum(["clinic", "nursing_home", "hospital", "lab"]).default("clinic"),
    appointmentsEnabled: z.boolean().default(false),
    appointmentNoticeHi: z.string().max(120).optional().default(""),
    bookingEnabled: z.boolean().default(false),
    bookingPausedToday: z.boolean().default(false),
    bookingNoticeHi: z.string().max(120).optional().default(""),
    windows: z
      .array(z.object({ label: z.string().max(40), start: z.string().max(10), end: z.string().max(10) }))
      .optional()
      .default([
        { label: "सुबह 7–10", start: "07:00", end: "10:00" },
        { label: "दोपहर 12–3", start: "12:00", end: "15:00" },
      ]),
    maxJobsPerWindow: z.coerce.number().int().min(1).max(30).optional().default(5),
    tests: z
      .array(z.object({ id: z.string(), name: z.string().max(100), price: z.coerce.number().min(0) }))
      .optional()
      .default([]),
    departments: z.array(z.string()).default([]),
    doctors: z.array(doctorSchema).default([]),
    facilities: z.array(z.string()).default([]),
    empanelments: z.array(z.string()).default([]),
    establishmentRegNo: z.string().max(60).optional().default(""),
  }),
  liveStatusSchema: z.object({
    emergencyOpen: z.boolean().default(false),
    bedsGeneralFree: z.coerce.number().int().min(0).max(2000).optional(),
    bedsIcuFree: z.coerce.number().int().min(0).max(500).optional(),
  }),
  privateFields: ["patientRecords", "internalNotes", "opdQueue"],
  compliance: {
    docTypes: ["establishment_reg", "doctor_reg", "empanelment_doc", "cmo_registration"],
    verifiedBadges: ["establishment_reg", "doctor_reg", "empanelment_doc"],
    blockedWords: ["guaranteed", "100%", "गारंटी", "पक्का इलाज", "best doctor"],
    featureFlags: ["FEATURE_HEALTH_APPOINTMENTS", "FEATURE_DOCTOR_DIRECTORY"],
  },
};
