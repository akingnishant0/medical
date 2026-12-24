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

export type AnalyticsPrimitive = string | number | boolean;

/**
 * Strict allowlist of non-PII, non-medical metadata keys permitted in analytics.
 * Personal identifiers (phone, email, name, address, lat/lng) and medical queries
 * (medicine names, prescriptions, symptoms) are never forwarded.
 */
const ALLOWED_ANALYTICS_KEYS = new Set([
  "category",
  "city",
  "radius_km",
  "entity_type",
  "source",
  "role",
  "topic",
  "result_count",
  "action",
]);

const DEDUPE_WINDOW_MS = 1500;
const recentEvents = new Map<string, number>();

export function resetAnalyticsDedupe(): void {
  recentEvents.clear();
}

export function sanitizeAnalyticsParams(
  params?: Record<string, AnalyticsPrimitive | undefined>
): Record<string, AnalyticsPrimitive> {
  if (!params) return {};
  const clean: Record<string, AnalyticsPrimitive> = {};
  for (const [key, value] of Object.entries(params)) {
    if (!ALLOWED_ANALYTICS_KEYS.has(key)) continue;
    if (value === undefined || value === null) continue;
    if (typeof value === "string") {
      const trimmed = value.trim().slice(0, 64);
      if (trimmed) clean[key] = trimmed;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      clean[key] = value;
    } else if (typeof value === "boolean") {
      clean[key] = value;
    }
  }
  return clean;
}

export function hasAnalyticsConsent(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(window.localStorage.getItem("medical_app_consent_at"));
  } catch {
    return false;
  }
}

export function revokeAnalyticsConsent(): void {
  resetAnalyticsDedupe();
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem("medical_app_consent_at");
    const w = window as unknown as {
      gtag?: (...args: unknown[]) => void;
    };
    if (typeof w.gtag === "function") {
      w.gtag("consent", "update", { analytics_storage: "denied", ad_storage: "denied" });
    }
    window.dispatchEvent(new Event("dy-consent-revoked"));
  } catch {
    // ignore storage errors
  }
}

export function trackEvent(
  eventName: AnalyticsEventName,
  params?: Record<string, AnalyticsPrimitive | undefined>
): boolean {
  if (typeof window === "undefined" || !hasAnalyticsConsent()) return false;

  const cleanParams = sanitizeAnalyticsParams(params);
  const signature = `${eventName}:${Object.keys(cleanParams)
    .sort()
    .map((k) => `${k}=${String(cleanParams[k])}`)
    .join("&")}`;

  const now = Date.now();
  const lastAt = recentEvents.get(signature);
  if (lastAt !== undefined && now - lastAt < DEDUPE_WINDOW_MS) {
    return false;
  }
  recentEvents.set(signature, now);
  if (recentEvents.size > 100) {
    for (const [k, ts] of recentEvents) {
      if (now - ts >= DEDUPE_WINDOW_MS) recentEvents.delete(k);
    }
  }

  const w = window as unknown as {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: Array<Record<string, unknown>>;
  };
  if (typeof w.gtag === "function") {
    w.gtag("event", eventName, cleanParams);
    return true;
  }
  if (Array.isArray(w.dataLayer)) {
    w.dataLayer.push({ event: eventName, ...cleanParams });
    return true;
  }
  return false;
}
