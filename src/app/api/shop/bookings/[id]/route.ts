import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedShopSession } from "@/lib/session";
import { findBookingByIdForShopRepo, updateBookingStatusRepo } from "@/lib/repo";
import { buildBookingWhatsappAction } from "@/lib/bookings/helpers";
import { resolveCategoryId } from "@/config/categories";

const patchSchema = z.object({
  action: z.enum(["confirm", "reschedule", "cancel", "complete", "no_show"]),
  reason: z.enum(["unavailable", "full", "other"]).optional(),
  proposedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  proposedSlot: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  proposedWindow: z.string().max(60).optional(),
  note: z.string().trim().max(120).optional(),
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
  const booking = await findBookingByIdForShopRepo(auth.shop.id, id);
  if (!booking) {
    return NextResponse.json({ error: "बुकिंग नहीं मिली।" }, { status: 404 });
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
  const statusMap = {
    confirm: "confirmed",
    reschedule: "rescheduled",
    cancel: "cancelled_by_shop",
    complete: "completed",
    no_show: "no_show",
  } as const;

  const updated = await updateBookingStatusRepo(booking.id, {
    status: statusMap[d.action],
    proposedDate: d.action === "reschedule" ? d.proposedDate || null : undefined,
    proposedSlot: d.action === "reschedule" ? d.proposedSlot || null : undefined,
    proposedWindow: d.action === "reschedule" ? d.proposedWindow || null : undefined,
    shopNote: d.note || (d.reason ? `कारण: ${d.reason}` : undefined),
  });

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  const shopSlug = auth.shop.slug || auth.shop.id;
  const statusUrl = `${baseUrl}/s/${shopSlug}`;
  const categoryId = auth.shop.categoryId || resolveCategoryId(auth.shop.category, auth.shop.name);
  const { waText, waUrl } = buildBookingWhatsappAction({
    shop: { name: auth.shop.name, slug: shopSlug, categoryId },
    booking: updated || booking,
    action: d.action,
    statusUrl,
  });

  return NextResponse.json({
    ok: true,
    booking: updated,
    waText,
    waUrl,
  });
}
