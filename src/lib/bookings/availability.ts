import type { CategoryBookingSpec } from "@/config/categories/types";
import type { PilotFeatureFlags } from "@/lib/features";
import type { ShopBooking, ShopBookingKind, ShopBookingMode } from "@/lib/types";

export interface ScheduleSession {
  start: string; // HH:mm
  end: string; // HH:mm
}

export interface BookableResourceSchedule {
  id?: string;
  name?: string;
  bookingEnabled?: boolean;
  weekdays?: number[]; // 0 (Sun) - 6 (Sat)
  sessions?: ScheduleSession[];
  slotMinutes?: 10 | 15 | 20 | 30 | 45 | 60;
  maxPerSlot?: number;
  bookingWindowDays?: number;
  sameDayCutoffMinutes?: number;
  leaveDates?: string[]; // YYYY-MM-DD
  updatedAt?: string;
}

export interface WindowDefinition {
  label: string;
  start: string; // HH:mm
  end: string; // HH:mm
}

export interface WindowScheduleConfig {
  windows?: WindowDefinition[];
  maxJobsPerWindow?: number;
  workDays?: number[]; // 0-6
  holidays?: string[]; // YYYY-MM-DD
  bookingWindowDays?: number;
  sameDayCutoffMinutes?: number;
}

export interface AvailabilitySlot {
  start: string; // HH:mm
  period: "morning" | "afternoon" | "evening";
  remaining: number;
  full: boolean;
}

export interface AvailabilityWindow {
  label: string;
  start: string;
  end: string;
  remaining: number;
  full: boolean;
}

export type DayAvailabilityStatus = "available" | "full" | "leave" | "closed";

export interface DayAvailability {
  date: string; // YYYY-MM-DD
  weekday: number;
  status: DayAvailabilityStatus;
  slots: AvailabilitySlot[];
  windows: AvailabilityWindow[];
}

const IST_TIMEZONE = "Asia/Kolkata";

/**
 * Converts a UTC Date to Asia/Kolkata local date string (YYYY-MM-DD),
 * minutes since midnight, and weekday (0=Sun..6=Sat).
 */
export function getNowInIST(nowUtc: Date = new Date()): {
  dateStr: string;
  minutesSinceMidnight: number;
  weekday: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(nowUtc);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const dateStr = `${year}-${month}-${day}`;
  const weekday = new Date(`${dateStr}T12:00:00Z`).getUTCDay();

  return {
    dateStr,
    minutesSinceMidnight: hour * 60 + minute,
    weekday,
  };
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function formatMinutesToHHMM(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function getSlotPeriod(mins: number): "morning" | "afternoon" | "evening" {
  if (mins < 12 * 60) return "morning";
  if (mins < 17 * 60) return "afternoon";
  return "evening";
}

export function computeSlotAvailability(params: {
  schedule: BookableResourceSchedule;
  existingBookings: Array<Pick<ShopBooking, "bookingDate" | "slotStart" | "status" | "resourceId">>;
  resourceId?: string;
  fromDate?: string;
  nowUtc?: Date;
}): DayAvailability[] {
  const nowIst = getNowInIST(params.nowUtc);
  const startDate = params.fromDate && params.fromDate >= nowIst.dateStr ? params.fromDate : nowIst.dateStr;
  const windowDays = Math.min(14, Math.max(1, Number(params.schedule.bookingWindowDays ?? 7)));
  const slotMinutes = ([10, 15, 20, 30, 45, 60].includes(Number(params.schedule.slotMinutes))
    ? Number(params.schedule.slotMinutes)
    : 15) as 10 | 15 | 20 | 30 | 45 | 60;
  const maxPerSlot = Math.min(10, Math.max(1, Number(params.schedule.maxPerSlot ?? 1)));
  const cutoffMinutes = Math.max(0, Number(params.schedule.sameDayCutoffMinutes ?? 30));
  const weekdays = new Set(params.schedule.weekdays ?? [1, 2, 3, 4, 5, 6]);
  const leaveSet = new Set(params.schedule.leaveDates ?? []);
  const sessions = (params.schedule.sessions?.length
    ? params.schedule.sessions
    : [{ start: "10:00", end: "14:00" }]
  ).slice(0, 3);

  const activeCounts = new Map<string, number>();
  for (const b of params.existingBookings) {
    if (!["requested", "confirmed", "rescheduled"].includes(b.status)) continue;
    if (params.resourceId && b.resourceId !== params.resourceId) continue;
    if (!b.bookingDate || !b.slotStart) continue;
    const key = `${b.bookingDate}|${b.slotStart.slice(0, 5)}`;
    activeCounts.set(key, (activeCounts.get(key) || 0) + 1);
  }

  const days: DayAvailability[] = [];
  for (let offset = 0; offset < windowDays; offset++) {
    const date = addDaysToDateStr(startDate, offset);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();

    if (leaveSet.has(date)) {
      days.push({ date, weekday, status: "leave", slots: [], windows: [] });
      continue;
    }
    if (!weekdays.has(weekday)) {
      days.push({ date, weekday, status: "closed", slots: [], windows: [] });
      continue;
    }

    const isToday = date === nowIst.dateStr;
    const slots: AvailabilitySlot[] = [];

    for (const sess of sessions) {
      const sMin = parseTimeToMinutes(sess.start);
      const eMin = parseTimeToMinutes(sess.end);
      for (let t = sMin; t + slotMinutes <= eMin; t += slotMinutes) {
        if (isToday && t <= nowIst.minutesSinceMidnight + cutoffMinutes) {
          continue;
        }
        const hhmm = formatMinutesToHHMM(t);
        const used = activeCounts.get(`${date}|${hhmm}`) || 0;
        const remaining = Math.max(0, maxPerSlot - used);
        slots.push({
          start: hhmm,
          period: getSlotPeriod(t),
          remaining,
          full: remaining === 0,
        });
      }
    }

    const hasAvailable = slots.some((s) => !s.full);
    days.push({
      date,
      weekday,
      status: slots.length === 0 ? "closed" : hasAvailable ? "available" : "full",
      slots,
      windows: [],
    });
  }

  return days;
}

export function computeWindowAvailability(params: {
  schedule: WindowScheduleConfig;
  existingBookings: Array<Pick<ShopBooking, "bookingDate" | "windowLabel" | "status" | "resourceId">>;
  resourceId?: string;
  fromDate?: string;
  nowUtc?: Date;
}): DayAvailability[] {
  const nowIst = getNowInIST(params.nowUtc);
  const startDate = params.fromDate && params.fromDate >= nowIst.dateStr ? params.fromDate : nowIst.dateStr;
  const windowDays = Math.min(14, Math.max(1, Number(params.schedule.bookingWindowDays ?? 7)));
  const maxJobs = Math.min(20, Math.max(1, Number(params.schedule.maxJobsPerWindow ?? 3)));
  const cutoffMinutes = Math.max(0, Number(params.schedule.sameDayCutoffMinutes ?? 30));
  const workDays = new Set(params.schedule.workDays ?? [0, 1, 2, 3, 4, 5, 6]);
  const holidays = new Set(params.schedule.holidays ?? []);
  const windowsDef = params.schedule.windows?.length
    ? params.schedule.windows
    : [
        { label: "सुबह 9–12", start: "09:00", end: "12:00" },
        { label: "दोपहर 12–4", start: "12:00", end: "16:00" },
        { label: "शाम 4–7", start: "16:00", end: "19:00" },
      ];

  const activeCounts = new Map<string, number>();
  for (const b of params.existingBookings) {
    if (!["requested", "confirmed", "rescheduled"].includes(b.status)) continue;
    if (params.resourceId && b.resourceId !== params.resourceId) continue;
    if (!b.bookingDate || !b.windowLabel) continue;
    const key = `${b.bookingDate}|${b.windowLabel}`;
    activeCounts.set(key, (activeCounts.get(key) || 0) + 1);
  }

  const days: DayAvailability[] = [];
  for (let offset = 0; offset < windowDays; offset++) {
    const date = addDaysToDateStr(startDate, offset);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();

    if (holidays.has(date)) {
      days.push({ date, weekday, status: "leave", slots: [], windows: [] });
      continue;
    }
    if (!workDays.has(weekday)) {
      days.push({ date, weekday, status: "closed", slots: [], windows: [] });
      continue;
    }

    const isToday = date === nowIst.dateStr;
    const windows: AvailabilityWindow[] = [];

    for (const w of windowsDef) {
      const endMin = parseTimeToMinutes(w.end);
      if (isToday && endMin <= nowIst.minutesSinceMidnight + cutoffMinutes) {
        continue;
      }
      const used = activeCounts.get(`${date}|${w.label}`) || 0;
      const remaining = Math.max(0, maxJobs - used);
      windows.push({
        label: w.label,
        start: w.start,
        end: w.end,
        remaining,
        full: remaining === 0,
      });
    }

    const hasAvailable = windows.some((w) => !w.full);
    days.push({
      date,
      weekday,
      status: windows.length === 0 ? "closed" : hasAvailable ? "available" : "full",
      slots: [],
      windows,
    });
  }

  return days;
}

export function resolveEffectiveBookingSpec(
  categoryId: string,
  baseSpec: CategoryBookingSpec | undefined,
  profile: Record<string, unknown> | undefined
): CategoryBookingSpec | undefined {
  if (!baseSpec) return undefined;
  if (categoryId === "health" && profile?.facilityType === "lab") {
    return {
      kind: "sample_collection" as ShopBookingKind,
      mode: "window" as ShopBookingMode,
      resourceLabelHi: null,
      needsLocality: true,
      showItems: true,
      flag: "FEATURE_SERVICE_BOOKING",
      extraGates: ["lab_reg_verified"],
      dashboardLabelHi: "सैंपल बुकिंग",
    };
  }
  return baseSpec;
}

export function canBook(params: {
  shop: {
    status: string;
    planStatus?: string | null;
    categoryId?: string;
    profile?: Record<string, unknown> | null;
  };
  spec?: CategoryBookingSpec;
  resource?: BookableResourceSchedule | null;
  flags: Partial<PilotFeatureFlags>;
  verifiedDocTypes?: string[];
}): { allowed: boolean; reasonHi?: string } {
  const { shop, spec, resource, flags, verifiedDocTypes = [] } = params;
  if (!spec) {
    return { allowed: false, reasonHi: "इस श्रेणी के लिए बुकिंग उपलब्ध नहीं है।" };
  }

  if (spec.kind === "appointment" && shop.categoryId === "health") {
    if (!flags.FEATURE_HEALTH_APPOINTMENTS || !flags.FEATURE_DOCTOR_DIRECTORY) {
      return { allowed: false, reasonHi: "ऑनलाइन अपॉइंटमेंट अभी चालू नहीं है।" };
    }
  } else if (spec.flag && !flags[spec.flag]) {
    return { allowed: false, reasonHi: "ऑनलाइन बुकिंग अभी चालू नहीं है।" };
  }

  if (shop.status !== "active" || shop.planStatus !== "active") {
    return { allowed: false, reasonHi: "दुकान अभी सक्रिय नहीं है।" };
  }

  if (!shop.profile?.bookingEnabled) {
    return { allowed: false, reasonHi: "दुकान ने अभी ऑनलाइन बुकिंग चालू नहीं की है।" };
  }

  if (shop.profile?.bookingPausedToday) {
    return { allowed: false, reasonHi: "आज के लिए बुकिंग बंद है।" };
  }

  if (spec.resourceLabelHi) {
    if (!resource || !resource.bookingEnabled) {
      return { allowed: false, reasonHi: `${spec.resourceLabelHi} के लिए बुकिंग चालू नहीं है।` };
    }
  }

  const verifiedSet = new Set(verifiedDocTypes);
  if (spec.extraGates?.includes("establishment_verified")) {
    if (!verifiedSet.has("establishment_reg") && !verifiedSet.has("cmo_registration")) {
      return { allowed: false, reasonHi: "अस्पताल पंजीकरण का एडमिन सत्यापन बाकी है।" };
    }
  }
  if (spec.extraGates?.includes("lab_reg_verified")) {
    if (!verifiedSet.has("lab_reg") && !verifiedSet.has("establishment_reg")) {
      return { allowed: false, reasonHi: "लैब पंजीकरण का एडमिन सत्यापन बाकी है।" };
    }
  }

  return { allowed: true };
}
