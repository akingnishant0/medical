import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  countPhoneAppointmentsForRateLimitRepo,
  createAppointmentWithLockRepo,
  findShopById,
  getBookedSlotCountsForDoctorRepo,
  listShopDocumentsRepo,
} from "@/lib/repo";
import { checkRateLimit, normalizePhone } from "@/lib/security";
import { resolveCategoryId } from "@/config/categories";
import { getFeatureFlags } from "@/lib/features";
import { getNowInIST } from "@/lib/bookings/availability";
import {
  canBookAppointments,
  getAvailableSlots,
  type DoctorScheduleProfile,
} from "@/lib/appointments/slots";

const apptSchema = z.object({
  shopId: z.string().min(1),
  doctorId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: z.string().regex(/^\d{2}:\d{2}$/),
  contactName: z.string().trim().min(2).max(80),
  contactPhone: z.string().trim().min(10).max(20),
  bookedFor: z.enum(["self", "family"]).default("self"),
  consent: z.boolean(),
  consentVersion: z.string().min(1).max(40).default("appt-v1-2026-12"),
  website: z.string().optional().default(""),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  const parsed = apptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "कृपया नाम, सही मोबाइल नंबर, तारीख़ और समय भरें।" }, { status: 400 });
  }

  const d = parsed.data;
  if (d.website && d.website.trim().length > 0) {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }
  if (!d.consent) {
    return NextResponse.json({ error: "अपॉइंटमेंट भेजने के लिए सहमति देना ज़रूरी है।" }, { status: 400 });
  }

  const ip = (req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown")
    .split(",")[0]
    .trim();
  if (!checkRateLimit(`appt:ip:${ip}`, 10, 60 * 60 * 1000).allowed) {
    return NextResponse.json(
      { error: "बहुत अधिक प्रयास किए गए हैं। कृपया एक घंटे बाद प्रयास करें।" },
      { status: 429 }
    );
  }

  const shop = await findShopById(d.shopId);
  if (!shop || shop.status === "deleted") {
    return NextResponse.json({ error: "अस्पताल नहीं मिला।" }, { status: 404 });
  }

  const categoryId = shop.categoryId || resolveCategoryId(shop.category, shop.name);
  const flags = getFeatureFlags();
  const docs = await listShopDocumentsRepo(shop.id);
  const verifiedDocTypes = docs.filter((doc) => Boolean(doc.verifiedAt)).map((doc) => doc.docType);
  const doctors = Array.isArray(shop.profile?.doctors)
    ? (shop.profile.doctors as Array<DoctorScheduleProfile & { speciality?: string }>)
    : [];
  const doctor = doctors.find((doc) => doc.id === d.doctorId) || null;

  const gate = canBookAppointments({
    shop: { ...shop, categoryId },
    doctor,
    flags,
    verifiedDocTypes,
  });
  if (!gate.allowed || !doctor) {
    return NextResponse.json({ error: gate.reasonHi || "ऑनलाइन अपॉइंटमेंट बंद हैं।" }, { status: 403 });
  }

  const phone = normalizePhone(d.contactPhone);
  const nowIst = getNowInIST();
  const counts = await countPhoneAppointmentsForRateLimitRepo(shop.id, phone, nowIst.dateStr);
  if (counts.activeForShop >= 3) {
    return NextResponse.json(
      { error: "इस नंबर से पहले से 3 सक्रिय अपॉइंटमेंट अनुरोध हैं।" },
      { status: 429 }
    );
  }
  if (counts.todayTotal >= 6) {
    return NextResponse.json(
      { error: "आज के लिए इस नंबर की अपॉइंटमेंट सीमा पूरी हो गई है।" },
      { status: 429 }
    );
  }

  const bookedCounts = await getBookedSlotCountsForDoctorRepo(shop.id, d.doctorId);
  const days = getAvailableSlots({
    doctor,
    fromDate: d.date,
    days: 1,
    bookedCounts,
  });
  const day = days[0];
  const slotObj = day?.slots.find((s) => s.start === d.slot);
  if (!day || day.date !== d.date || day.status !== "available" || !slotObj || slotObj.full) {
    return NextResponse.json(
      { error: "यह समय अभी भर गया, दूसरा समय चुनें", code: "SLOT_FULL" },
      { status: 409 }
    );
  }

  const slotMinutes = ([10, 15, 20, 30].includes(Number(doctor.slotMinutes))
    ? Number(doctor.slotMinutes)
    : 15);
  const maxPerSlot = Math.min(10, Math.max(1, Number(doctor.maxPerSlot ?? 2)));

  const created = await createAppointmentWithLockRepo({
    shopId: shop.id,
    doctorId: d.doctorId,
    doctorNameSnapshot: doctor.name || "डॉक्टर",
    department: doctor.speciality || null,
    apptDate: d.date,
    slotStart: d.slot,
    slotMinutes,
    contactName: d.contactName,
    contactPhone: phone,
    bookedFor: d.bookedFor,
    consentVersion: d.consentVersion,
    maxPerSlot,
  });

  if (!created.ok) {
    return NextResponse.json(
      { error: "यह समय अभी भर गया, दूसरा समय चुनें", code: "SLOT_FULL" },
      { status: 409 }
    );
  }

  return NextResponse.json(
    {
      id: created.appointment.id,
      status: created.appointment.status,
      statusUrl: `/a/${created.rawToken}`,
    },
    { status: 201 }
  );
}
