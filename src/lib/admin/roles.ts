import type { AdminRole } from "@/lib/types";

/**
 * Two control roles for the admin panel.
 * - owner: everything.
 * - reviewer: verify documents and UTRs, moderate reviews and photos.
 *   Cannot change prices, plans, modules or integrations.
 *
 * Existing accounts map onto them: "admin" (ADMIN_EMAIL) -> owner,
 * "ops" (OPS_EMAIL) -> reviewer. "field_agent" gets no control-panel access.
 */
export type ControlRole = "owner" | "reviewer";

export type AdminCapability =
  | "view"
  | "verify_payments"
  | "verify_documents"
  | "moderate"
  | "change_prices"
  | "change_plans"
  | "extend_or_suspend_plan"
  | "change_modules"
  | "change_integrations";

const REVIEWER_CAPS: ReadonlySet<AdminCapability> = new Set<AdminCapability>([
  "view",
  "verify_payments",
  "verify_documents",
  "moderate",
]);

export function toControlRole(role: AdminRole | string | null | undefined): ControlRole | null {
  if (role === "owner" || role === "admin") return "owner";
  if (role === "reviewer" || role === "ops") return "reviewer";
  return null;
}

export function adminCan(role: AdminRole | string | null | undefined, cap: AdminCapability): boolean {
  const control = toControlRole(role);
  if (!control) return false;
  if (control === "owner") return true;
  return REVIEWER_CAPS.has(cap);
}

export const CONTROL_ROLE_LABEL_HI: Record<ControlRole, string> = {
  owner: "मालिक (सब कुछ)",
  reviewer: "रिव्यूअर (सत्यापन व मॉडरेशन)",
};
