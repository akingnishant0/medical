import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedShopSession } from "@/lib/session";
import {
  findAppointmentByIdForShopRepo,
  getBookedSlotCountsForDoctorRepo,
  updateAppointmentStatusRepo,
} from "@/lib/repo";
import {
  buildAppointmentWhatsappAction,
  getAvailableSlots,
  type DoctorScheduleProfile,
} from "@/lib/appointments/slots";

const patchSchema = z.object({
  action: z.enum(["confirm", "reschedule", "cancel", "visited", "no_show"]),
  proposedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  proposedSlot: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  reason: z.enum(["doctor_unavailable", "slot_full", "other"]).optional(),
  hospitalNote: z.string().trim().max(120).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  }

  const { id } = await context.params;
  const appt = await findAppointmentByIdForShopRepo(auth.shop.id, id);
  if (!appt) {
    return NextResponse.json({ error: "अपॉइंटमेंट नहीं मिला।" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "अमान्य कार्रवाई।" }, { status: 400 });
  }

  const d = parsed.data;
  if (d.action === "reschedule") {
    if (!d.proposedDate || !d.proposedSlot) {
      return NextResponse.json({ error: "कृपया नया दिन और समय चुनें।" }, { status: 400 });
    }
    const doctors = Array.isArray(auth.shop.profile?.doctors)
      ? (auth.shop.profile.doctors as DoctorScheduleProfile[])
      : [];
    const doctor = doctors.find((doc) => doc.id === appt.doctorId);
    if (doctor) {
      const bookedCounts = await getBookedSlotCountsForDoctorRepo(auth.shop.id, appt.doctorId);
      const days = getAvailableSlots({
        doctor,
        fromDate: d.proposedDate,
        days: 1,
        bookedCounts,
      });
      const slotObj = days[0]?.slots.find((s) => s.start === d.proposedSlot);
      if (!days[0] || days[0].date !== d.proposedDate || !slotObj || slotObj.full) {
        return NextResponse.json({ error: "चुना गया नया समय उपलब्ध नहीं है।" }, { status: 409 });
      }
    }
  }

  const statusMap = {
    confirm: "confirmed",
    reschedule: "rescheduled",
    cancel: "cancelled_by_hospital",
    visited: "visited",
    no_show: "no_show",
  } as const;

  const updated = await updateAppointmentStatusRepo(appt.id, {
    status: statusMap[d.action],
    proposedDate: d.action === "reschedule" ? d.proposedDate || null : undefined,
    proposedSlot: d.action === "reschedule" ? d.proposedSlot || null : undefined,
    hospitalNote: d.hospitalNote,
  });

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  const slug = auth.shop.slug || auth.shop.id;
  const statusUrl = `${baseUrl}/s/${slug}`;
  const { waText, waUrl } = buildAppointmentWhatsappAction({
    hospitalName: auth.shop.name,
    appointment: updated || appt,
    action: d.action,
    reason: d.reason,
    statusUrl,
  });

  return NextResponse.json({
    ok: true,
    appointment: updated,
    waText,
    waUrl,
  });
}
