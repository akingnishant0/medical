import type { BookableResourceSchedule, WindowScheduleConfig } from "./availability";
import type { Shop, ShopBooking } from "@/lib/types";

export function findBookableResource(
  profile: Record<string, unknown> | undefined,
  resourceId?: string | null
): (BookableResourceSchedule & { id: string; name: string; fee?: number; qualification?: string; role?: string }) | null {
  if (!profile || !resourceId) return null;
  for (const key of ["doctors", "stylists", "trainers", "tables"]) {
    const list = profile[key];
    if (!Array.isArray(list)) continue;
    const found = list.find(
      (item): item is BookableResourceSchedule & { id: string; name: string } =>
        Boolean(item && typeof item === "object" && (item as { id?: string }).id === resourceId)
    );
    if (found) return found;
  }
  return null;
}

export function getWindowScheduleFromProfile(profile: Record<string, unknown> | undefined): WindowScheduleConfig {
  const winCfg = (profile?.windowSchedule as WindowScheduleConfig | undefined) || {};
  return {
    windows: winCfg.windows || [
      { label: "सुबह 9–12", start: "09:00", end: "12:00" },
      { label: "दोपहर 12–4", start: "12:00", end: "16:00" },
      { label: "शाम 4–7", start: "16:00", end: "19:00" },
    ],
    maxJobsPerWindow: winCfg.maxJobsPerWindow ?? 3,
    workDays: winCfg.workDays ?? [0, 1, 2, 3, 4, 5, 6],
    holidays: winCfg.holidays ?? [],
    bookingWindowDays: winCfg.bookingWindowDays ?? 7,
    sameDayCutoffMinutes: winCfg.sameDayCutoffMinutes ?? 30,
  };
}

export function maskPhoneDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "****";
  return `******${digits.slice(-4)}`;
}

export function formatHindiBookingDate(dateStr?: string | null): string {
  if (!dateStr) return "";
  try {
    const dt = new Date(`${dateStr}T12:00:00Z`);
    return new Intl.DateTimeFormat("hi-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(dt);
  } catch {
    return dateStr;
  }
}

/**
 * Builds clean WhatsApp text & URL on the server.
 * NEVER includes shop notes, health words, symptoms, or private fields.
 */
export function buildBookingWhatsappAction(params: {
  shop: Pick<Shop, "name" | "slug" | "categoryId">;
  booking: ShopBooking;
  action: "confirm" | "reschedule" | "cancel" | "complete" | "no_show";
  statusUrl: string;
}): { waText: string; waUrl: string } {
  const { shop, booking, action, statusUrl } = params;
  const digits = booking.contactPhone.replace(/\D/g, "").slice(-10);
  const dateLabel = formatHindiBookingDate(
    action === "reschedule" && booking.proposedDate ? booking.proposedDate : booking.bookingDate
  );
  const timeLabel =
    action === "reschedule"
      ? booking.proposedSlot || booking.proposedWindow || ""
      : booking.slotStart || booking.windowLabel || "";
  const resName = booking.resourceNameSnapshot || shop.name;

  let waText = "";
  if (action === "confirm") {
    if (booking.kind === "appointment" && shop.categoryId === "health") {
      waText = `नमस्ते ${booking.contactName} जी, ${shop.name} में ${resName} के साथ आपका अपॉइंटमेंट ${dateLabel} ${timeLabel} बजे पक्का है। स्थिति देखें: ${statusUrl}`;
    } else {
      waText = `नमस्ते ${booking.contactName} जी, ${shop.name} में आपकी बुकिंग (${dateLabel} ${timeLabel}) पक्की हो गई है। स्थिति देखें: ${statusUrl}`;
    }
  } else if (action === "reschedule") {
    waText = `नमस्ते ${booking.contactName} जी, ${shop.name} की ओर से नया समय प्रस्तावित है: ${dateLabel} ${timeLabel}। कृपया स्थिति देखें: ${statusUrl}`;
  } else if (action === "cancel") {
    waText = `नमस्ते ${booking.contactName} जी, ${shop.name} में ${dateLabel} की बुकिंग रद्द कर दी गई है। अधिक जानकारी के लिए दुकान पर कॉल करें।`;
  } else if (action === "complete") {
    waText = `नमस्ते ${booking.contactName} जी, ${shop.name} आने के लिए धन्यवाद। अपना अनुभव साझा करने के लिए लिंक देखें: ${statusUrl}`;
  } else {
    waText = `नमस्ते ${booking.contactName} जी, ${shop.name} में आज आपकी बुकिंग का समय बीत गया है। नई बुकिंग के लिए पेज देखें: ${statusUrl}`;
  }

  const waUrl = digits.length === 10 ? `https://wa.me/91${digits}?text=${encodeURIComponent(waText)}` : "";
  return { waText, waUrl };
}
