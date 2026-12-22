import { NextRequest, NextResponse } from "next/server";
import { findAppointmentByTokenRepo, findShopById } from "@/lib/repo";
import { getNowInIST, parseTimeToMinutes } from "@/lib/bookings/availability";
import { maskPhoneDisplay } from "@/lib/bookings/helpers";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim();
  if (!token) {
    return NextResponse.json({ error: "टोकन आवश्यक है।" }, { status: 400 });
  }

  const appt = await findAppointmentByTokenRepo(token);
  if (!appt) {
    return NextResponse.json({ error: "अपॉइंटमेंट नहीं मिला।" }, { status: 404 });
  }

  const shop = await findShopById(appt.shopId);
  const nowIst = getNowInIST();
  const isBeforeStart =
    appt.apptDate > nowIst.dateStr ||
    (appt.apptDate === nowIst.dateStr && parseTimeToMinutes(appt.slotStart) > nowIst.minutesSinceMidnight);

  const canCancel = ["requested", "confirmed", "rescheduled"].includes(appt.status) && isBeforeStart;

  return NextResponse.json({
    appointment: {
      id: appt.id,
      hospitalName: shop?.name || "अस्पताल",
      hospitalPhone: shop?.phone || "",
      hospitalSlug: shop?.slug || shop?.id || "",
      doctorName: appt.doctorNameSnapshot || "डॉक्टर",
      department: appt.department,
      apptDate: appt.apptDate,
      slotStart: appt.slotStart,
      slotMinutes: appt.slotMinutes,
      bookedFor: appt.bookedFor,
      status: appt.status,
      proposedDate: appt.proposedDate,
      proposedSlot: appt.proposedSlot,
      hospitalNote: appt.hospitalNote,
      maskedPhone: maskPhoneDisplay(appt.contactPhone),
      canCancel,
    },
  });
}
