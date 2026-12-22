import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedShopSession } from "@/lib/session";
import { listShopAppointmentsRepo } from "@/lib/repo";
import { getNowInIST } from "@/lib/bookings/availability";

export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  }

  const view = req.nextUrl.searchParams.get("view") || "new";
  const all = await listShopAppointmentsRepo(auth.shop.id);
  const today = getNowInIST().dateStr;

  const filtered = all.filter((a) => {
    if (view === "new") return a.status === "requested";
    if (view === "today") return a.apptDate === today && ["requested", "confirmed", "rescheduled"].includes(a.status);
    if (view === "upcoming") return a.apptDate > today && ["requested", "confirmed", "rescheduled"].includes(a.status);
    if (view === "past") {
      return (
        ["visited", "no_show", "cancelled_by_hospital", "cancelled_by_patient"].includes(a.status) ||
        a.apptDate < today
      );
    }
    return true;
  });

  const newCount = all.filter((a) => a.status === "requested").length;
  const todayCount = all.filter((a) => a.apptDate === today && ["requested", "confirmed", "rescheduled"].includes(a.status)).length;

  return NextResponse.json({ appointments: filtered, newCount, todayCount });
}
