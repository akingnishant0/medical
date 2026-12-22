export interface PilotFeatureFlags {
  FEATURE_PRESCRIPTIONS: boolean;
  FEATURE_DOCTOR_DIRECTORY: boolean;
  FEATURE_H1_REGISTER: boolean;
  FEATURE_HEALTH_APPOINTMENTS: boolean;
  FEATURE_SERVICE_BOOKING: boolean;
  FEATURE_PAID_PLANS: boolean;
  FEATURE_LEADS: boolean;
  FEATURE_SHOP_API: boolean;
  FEATURE_WHATSAPP_API: boolean;
}

export type FeatureFlagKey = keyof PilotFeatureFlags;

/**
 * Env-driven feature flags for Medical.
 * All default to false unless explicitly set to "true".
 */
export function getFeatureFlags(): PilotFeatureFlags {
  return {
    FEATURE_PRESCRIPTIONS: process.env.FEATURE_PRESCRIPTIONS === "true",
    FEATURE_DOCTOR_DIRECTORY: process.env.FEATURE_DOCTOR_DIRECTORY === "true",
    FEATURE_H1_REGISTER: process.env.FEATURE_H1_REGISTER === "true",
    FEATURE_HEALTH_APPOINTMENTS: process.env.FEATURE_HEALTH_APPOINTMENTS === "true",
    FEATURE_SERVICE_BOOKING: process.env.FEATURE_SERVICE_BOOKING === "true",
    FEATURE_PAID_PLANS: process.env.FEATURE_PAID_PLANS === "true",
    FEATURE_LEADS: process.env.FEATURE_LEADS === "true",
    FEATURE_SHOP_API: process.env.FEATURE_SHOP_API === "true",
    FEATURE_WHATSAPP_API: process.env.FEATURE_WHATSAPP_API === "true",
  };
}

export function isFeatureEnabled(flag?: FeatureFlagKey): boolean {
  if (!flag) return true;
  return getFeatureFlags()[flag] === true;
}
