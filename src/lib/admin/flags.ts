import { getFeatureFlags, type FeatureFlagKey, type PilotFeatureFlags } from "@/lib/features";

/** Hindi description of each env flag, for the read-only admin flags view. */
export const FEATURE_FLAG_INFO_HI: Record<FeatureFlagKey, string> = {
  FEATURE_PRESCRIPTIONS: "पर्ची (prescription) अपलोड",
  FEATURE_DOCTOR_DIRECTORY: "डॉक्टर डायरेक्टरी",
  FEATURE_H1_REGISTER: "Schedule H1 रजिस्टर",
  FEATURE_HEALTH_APPOINTMENTS: "अस्पताल / क्लिनिक अपॉइंटमेंट",
  FEATURE_SERVICE_BOOKING: "सर्विस / साइट विज़िट बुकिंग",
  FEATURE_PAID_PLANS: "पेड प्लान और लॉक",
  FEATURE_LEADS: "लीड पाइपलाइन",
  FEATURE_SHOP_API: "API और वेबहुक",
  FEATURE_WHATSAPP_API: "WhatsApp Cloud API",
};

export interface AdminFlagRow {
  key: FeatureFlagKey;
  labelHi: string;
  enabled: boolean;
}

export interface FlagWarning {
  keys: FeatureFlagKey[];
  messageHi: string;
}

export function listFlagsForAdmin(flags: PilotFeatureFlags = getFeatureFlags()): AdminFlagRow[] {
  return (Object.keys(flags) as FeatureFlagKey[]).map((key) => ({
    key,
    labelHi: FEATURE_FLAG_INFO_HI[key] || key,
    enabled: flags[key] === true,
  }));
}

/** Combinations that work badly together. Read-only: they are changed in Vercel. */
export function flagWarnings(flags: Partial<PilotFeatureFlags>): FlagWarning[] {
  const out: FlagWarning[] = [];
  if (flags.FEATURE_HEALTH_APPOINTMENTS && !flags.FEATURE_DOCTOR_DIRECTORY) {
    out.push({
      keys: ["FEATURE_HEALTH_APPOINTMENTS", "FEATURE_DOCTOR_DIRECTORY"],
      messageHi: "अपॉइंटमेंट चालू है पर डॉक्टर डायरेक्टरी बंद है: मरीज़ को डॉक्टर की जानकारी कम दिखेगी।",
    });
  }
  if (flags.FEATURE_H1_REGISTER && !flags.FEATURE_PRESCRIPTIONS) {
    out.push({
      keys: ["FEATURE_H1_REGISTER", "FEATURE_PRESCRIPTIONS"],
      messageHi: "H1 रजिस्टर चालू है पर पर्ची अपलोड बंद है: रजिस्टर में पर्ची का रिकॉर्ड नहीं जुड़ेगा।",
    });
  }
  if ((flags.FEATURE_SHOP_API || flags.FEATURE_WHATSAPP_API) && !flags.FEATURE_LEADS) {
    out.push({
      keys: ["FEATURE_LEADS"],
      messageHi: "API या WhatsApp चालू है पर लीड पाइपलाइन बंद है: आने वाली पूछताछ लीड में नहीं जुड़ेगी।",
    });
  }
  return out;
}
