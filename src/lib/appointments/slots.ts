import type { PilotFeatureFlags } from "@/lib/features";
import type { ShopAppointment } from "@/lib/types";
import {
  addDaysToDateStr,
  formatMinutesToHHMM,
  getNowInIST,
  parseTimeToMinutes,
} from "@/lib/bookings/availability";

export interface DoctorScheduleProfile {
  id?: string;
  name?: string;
  qualification?: string;
  speciality?: string;
  fee?: number;
  bookingEnabled?: boolean;
  opdWeekdays?: number[];
  weekdays?: number[];
  sessions?: Array<{ start: string; end: string }>;
  slotMinutes?: 10 | 15 | 20 | 30;
  maxPerSlot?: number;
  bookingWindowDays?: number;
  sameDayCutoffMinutes?: number;
  leaveDates?: string[];
  updatedAt?: string;
}

export interface SlotItem {
  start: string;
  period: "morning" | "afternoon" | "evening";
  remaining: number;
  full: boolean;
}

export interface AppointmentDay {
  date: string;
  weekday: number;
  status: "available" | "full" | "leave" | "closed";
  slots: SlotItem[];
}

export function getAvailableSlots(params: {
  doctor: DoctorScheduleProfile;
  fromDate?: string;
  days?: number;
  now?: Date;
  bookedCounts?: Map<string, number> | Record<string, number>;
}): AppointmentDay[] {
  const nowIst = getNowInIST(params.now || new Date());
  const startDate =
    params.fromDate && params.fromDate >= nowIst.dateStr ? params.fromDate : nowIst.dateStr;
  const totalDays = Math.min(
    14,
    Math.max(1, Number(params.days ?? params.doctor.bookingWindowDays ?? 7))
  );
  const slotMinutes = ([10, 15, 20, 30].includes(Number(params.doctor.slotMinutes))
    ? Number(params.doctor.slotMinutes)
    : 15) as 10 | 15 | 20 | 30;
  const maxPerSlot = Math.min(10, Math.max(1, Number(params.doctor.maxPerSlot ?? 2)));
  const cutoffMinutes = Math.max(0, Number(params.doctor.sameDayCutoffMinutes ?? 60));
  const weekdays = new Set(params.doctor.opdWeekdays ?? params.doctor.weekdays ?? [1, 2, 3, 4, 5, 6]);
  const leaveSet = new Set(params.doctor.leaveDates ?? []);
  const sessions = (
    params.doctor.sessions?.length ? params.doctor.sessions : [{ start: "10:00", end: "14:00" }]
  ).slice(0, 3);

  const getCount = (date: string, hhmm: string): number => {
    const key = `${date}|${hhmm}`;
    if (!params.bookedCounts) return 0;
    if (params.bookedCounts instanceof Map) return params.bookedCounts.get(key) || 0;
    return params.bookedCounts[key] || 0;
  };

  const out: AppointmentDay[] = [];
  for (let i = 0; i < totalDays; i++) {
    const date = addDaysToDateStr(startDate, i);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();

    if (leaveSet.has(date)) {
      out.push({ date, weekday, status: "leave", slots: [] });
      continue;
    }
    if (!weekdays.has(weekday)) {
      out.push({ date, weekday, status: "closed", slots: [] });
      continue;
    }

    const isToday = date === nowIst.dateStr;
    const slots: SlotItem[] = [];
    for (const sess of sessions) {
      const sMin = parseTimeToMinutes(sess.start);
      const eMin = parseTimeToMinutes(sess.end);
      for (let t = sMin; t + slotMinutes <= eMin; t += slotMinutes) {
        if (isToday && t <= nowIst.minutesSinceMidnight + cutoffMinutes) continue;
        const hhmm = formatMinutesToHHMM(t);
        const used = getCount(date, hhmm);
        const remaining = Math.max(0, maxPerSlot - used);
        slots.push({
          start: hhmm,
          period: t < 12 * 60 ? "morning" : t < 17 * 60 ? "afternoon" : "evening",
          remaining,
          full: remaining === 0,
        });
      }
    }

    const hasOpen = slots.some((s) => !s.full);
    out.push({
      date,
      weekday,
      status: slots.length === 0 ? "closed" : hasOpen ? "available" : "full",
      slots,
    });
  }
  return out;
}

export function canBookAppointments(params: {
  shop: {
    status: string;
    planStatus?: string | null;
    categoryId?: string | null;
    profile?: Record<string, unknown> | null;
  };
  doctor?: DoctorScheduleProfile | null;
  flags: Partial<PilotFeatureFlags>;
  verifiedDocTypes?: string[];
}): { allowed: boolean; reasonHi?: string } {
  const { shop, doctor, flags, verifiedDocTypes = [] } = params;
  if (!flags.FEATURE_HEALTH_APPOINTMENTS || !flags.FEATURE_DOCTOR_DIRECTORY) {
    return { allowed: false, reasonHi: "ऑनलाइन अपॉइंटमेंट अभी चालू नहीं है।" };
  }
  if ((shop.categoryId || "other") !== "health") {
    return { allowed: false, reasonHi: "यह सुविधा केवल अस्पताल और क्लिनिक के लिए है।" };
  }
  if (shop.status !== "active" || shop.planStatus !== "active") {
    return { allowed: false, reasonHi: "अस्पताल अभी सक्रिय नहीं है।" };
  }
  const verifiedSet = new Set(verifiedDocTypes);
  if (!verifiedSet.has("establishment_reg") && !verifiedSet.has("cmo_registration")) {
    return { allowed: false, reasonHi: "अस्पताल पंजीकरण का एडमिन सत्यापन बाकी है।" };
  }
  if (!shop.profile?.appointmentsEnabled) {
    return { allowed: false, reasonHi: "अस्पताल ने अभी ऑनलाइन अपॉइंटमेंट चालू नहीं किए हैं।" };
  }
  if (doctor !== undefined) {
    if (!doctor || !doctor.bookingEnabled) {
      return { allowed: false, reasonHi: "इस डॉक्टर के लिए ऑनलाइन बुकिंग बंद है।" };
    }
  }
  return { allowed: true };
}

export function formatAppointmentDateHi(dateStr: string): string {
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
 * Builds clean WhatsApp text & URL for hospital appointment actions.
 * NEVER includes hospitalNote, illness, or health words.
 */
export function buildAppointmentWhatsappAction(params: {
  hospitalName: string;
  appointment: ShopAppointment;
  action: "confirm" | "reschedule" | "cancel" | "visited" | "no_show";
  reason?: "doctor_unavailable" | "slot_full" | "other";
  statusUrl: string;
}): { waText: string; waUrl: string } {
  const { hospitalName, appointment, action, reason, statusUrl } = params;
  const digits = appointment.contactPhone.replace(/\D/g, "").slice(-10);
  const doctorName = appointment.doctorNameSnapshot || "डॉक्टर";
  const dateLabel = formatAppointmentDateHi(
    action === "reschedule" && appointment.proposedDate ? appointment.proposedDate : appointment.apptDate
  );
  const slotLabel =
    action === "reschedule" && appointment.proposedSlot ? appointment.proposedSlot : appointment.slotStart;

  let waText = "";
  if (action === "confirm") {
    waText = `नमस्ते ${appointment.contactName} जी, ${hospitalName} में ${doctorName} के साथ आपका अपॉइंटमेंट ${dateLabel} ${slotLabel} बजे पक्का है। स्थिति देखें: ${statusUrl}`;
  } else if (action === "reschedule") {
    waText = `नमस्ते ${appointment.contactName} जी, ${hospitalName} में ${doctorName} के लिए नया समय ${dateLabel} ${slotLabel} बजे प्रस्तावित है। क्या यह समय ठीक है? स्थिति देखें: ${statusUrl}`;
  } else if (action === "cancel") {
    const reasonHi =
      reason === "doctor_unavailable"
        ? "डॉक्टर की अनुपलब्धता के कारण"
        : reason === "slot_full"
          ? "स्लॉट भर जाने के कारण"
          : "अपरिहार्य कारणों से";
    waText = `नमस्ते ${appointment.contactName} जी, ${hospitalName} में ${dateLabel} का अपॉइंटमेंट ${reasonHi} रद्द करना पड़ा। असुविधा के लिए खेद है।`;
  } else if (action === "visited") {
    waText = `नमस्ते ${appointment.contactName} जी, ${hospitalName} आने के लिए धन्यवाद। स्थिति लिंक: ${statusUrl}`;
  } else {
    waText = `नमस्ते ${appointment.contactName} जी, ${hospitalName} में ${dateLabel} ${slotLabel} बजे का अपॉइंटमेंट छूट गया है। नया समय लेने के लिए देखें: ${statusUrl}`;
  }

  const waUrl = digits.length === 10 ? `https://wa.me/91${digits}?text=${encodeURIComponent(waText)}` : "";
  return { waText, waUrl };
}
