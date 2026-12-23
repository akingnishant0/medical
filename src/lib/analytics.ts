export type AnalyticsEventName =
  | "search_performed"
  | "category_selected"
  | "business_profile_viewed"
  | "phone_call_clicked"
  | "whatsapp_clicked"
  | "directions_clicked"
  | "vendor_registration_started"
  | "vendor_registration_completed"
  | "support_request_submitted"
  | "subscription_enquiry_submitted";

export function hasAnalyticsConsent(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(window.localStorage.getItem("medical_app_consent_at"));
  } catch {
    return false;
  }
}

export function trackEvent(
  eventName: AnalyticsEventName,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === "undefined" || !hasAnalyticsConsent()) return;
  const w = window as unknown as {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: Array<Record<string, unknown>>;
  };
  if (typeof w.gtag === "function") {
    w.gtag("event", eventName, params || {});
  } else if (Array.isArray(w.dataLayer)) {
    w.dataLayer.push({ event: eventName, ...(params || {}) });
  }
}
