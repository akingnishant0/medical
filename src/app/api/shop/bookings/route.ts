import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedShopSession } from "@/lib/session";
import { listShopBookingsRepo } from "@/lib/repo";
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
  const all = await listShopBookingsRepo(auth.shop.id);
  const today = getNowInIST().dateStr;

  const filtered = all.filter((b) => {
    if (view === "new") return b.status === "requested";
    if (view === "today") return b.bookingDate === today && ["requested", "confirmed", "rescheduled"].includes(b.status);
    if (view === "upcoming") return Boolean(b.bookingDate && b.bookingDate > today) && ["requested", "confirmed", "rescheduled"].includes(b.status);
    if (view === "past") {
      return (
        ["completed", "no_show", "cancelled_by_shop", "cancelled_by_customer"].includes(b.status) ||
        Boolean(b.bookingDate && b.bookingDate < today)
      );
    }
    return true;
  });

  const newCount = all.filter((b) => b.status === "requested").length;

  return NextResponse.json({ bookings: filtered, newCount });
}
