/** Plain Hindi label and tone for a shop's plan status, shared by the shop dashboard and admin. */
export type PlanStatusTone = "live" | "waiting" | "action" | "rejected";

export function planStatusInfo(planStatus?: string | null): { labelHi: string; labelEn: string; tone: PlanStatusTone } {
  switch (planStatus) {
    case "active":
      return { labelHi: "लाइव", labelEn: "Live", tone: "live" };
    case "verified_awaiting_payment":
      return { labelHi: "जाँच पूरी, ₹99/माह भुगतान बाकी", labelEn: "Verified, ₹99/month payment due", tone: "action" };
    case "payment_submitted":
      return { labelHi: "भुगतान की जाँच हो रही है", labelEn: "Payment under review", tone: "waiting" };
    case "expired":
      return { labelHi: "फ़्री महीना या प्लान खत्म, भुगतान बाकी", labelEn: "Free month or plan ended, payment due", tone: "action" };
    case "rejected":
      return { labelHi: "जाँच में लौटाई गई", labelEn: "Verification returned", tone: "rejected" };
    default:
      return { labelHi: "जाँच बाकी", labelEn: "Pending verification", tone: "waiting" };
  }
}

export const PLAN_TONE_CLASS: Record<PlanStatusTone, string> = {
  live: "bg-emerald-100 text-emerald-900 border-emerald-200",
  waiting: "bg-slate-100 text-slate-800 border-slate-200",
  action: "bg-amber-100 text-amber-900 border-amber-200",
  rejected: "bg-red-100 text-red-900 border-red-200",
};
