import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { findAppointmentByTokenRepo, updateAppointmentStatusRepo } from "@/lib/repo";
import { getNowInIST, parseTimeToMinutes } from "@/lib/bookings/availability";

const cancelSchema = z.object({
  token: z.string().min(10),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  const parsed = cancelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "अमान्य टोकन।" }, { status: 400 });
  }

  const appt = await findAppointmentByTokenRepo(parsed.data.token);
  if (!appt) {
    return NextResponse.json({ error: "अपॉइंटमेंट नहीं मिला।" }, { status: 404 });
  }

  if (!["requested", "confirmed", "rescheduled"].includes(appt.status)) {
    return NextResponse.json({ error: "यह अपॉइंटमेंट अब रद्द नहीं किया जा सकता।" }, { status: 400 });
  }

  const nowIst = getNowInIST();
  const isBeforeStart =
    appt.apptDate > nowIst.dateStr ||
    (appt.apptDate === nowIst.dateStr && parseTimeToMinutes(appt.slotStart) > nowIst.minutesSinceMidnight);

  if (!isBeforeStart) {
    return NextResponse.json({ error: "समय शुरू होने के बाद अपॉइंटमेंट रद्द नहीं हो सकता।" }, { status: 400 });
  }

  const updated = await updateAppointmentStatusRepo(appt.id, { status: "cancelled_by_patient" });
  return NextResponse.json({ ok: true, status: updated?.status || "cancelled_by_patient" });
}
