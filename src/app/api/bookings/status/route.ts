import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createShopReviewRepo,
  findBookingByTokenRepo,
  findReviewByBookingIdRepo,
  findShopById,
  updateBookingStatusRepo,
} from "@/lib/repo";
import { findBlockedWords, resolveCategoryId } from "@/config/categories";
import { getNowInIST, parseTimeToMinutes } from "@/lib/bookings/availability";
import { maskPhoneDisplay } from "@/lib/bookings/helpers";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim();
  if (!token) {
    return NextResponse.json({ error: "टोकन आवश्यक है।" }, { status: 400 });
  }

  const booking = await findBookingByTokenRepo(token);
  if (!booking) {
    return NextResponse.json({ error: "बुकिंग नहीं मिली।" }, { status: 404 });
  }

  const [shop, existingReview] = await Promise.all([
    findShopById(booking.shopId),
    findReviewByBookingIdRepo(booking.id),
  ]);

  const nowIst = getNowInIST();
  const isBeforeStart =
    !booking.bookingDate ||
    booking.bookingDate > nowIst.dateStr ||
    (booking.bookingDate === nowIst.dateStr &&
      (!booking.slotStart || parseTimeToMinutes(booking.slotStart) > nowIst.minutesSinceMidnight));

  const canCancel =
    ["requested", "confirmed", "rescheduled"].includes(booking.status) && isBeforeStart;

  return NextResponse.json({
    booking: {
      id: booking.id,
      kind: booking.kind,
      mode: booking.mode,
      shopName: shop?.name || "दुकान",
      shopSlug: shop?.slug || shop?.id || "",
      shopPhone: shop?.phone || "",
      resourceName: booking.resourceNameSnapshot,
      bookingDate: booking.bookingDate,
      slotStart: booking.slotStart,
      windowLabel: booking.windowLabel,
      items: booking.items,
      status: booking.status,
      proposedDate: booking.proposedDate,
      proposedSlot: booking.proposedSlot,
      proposedWindow: booking.proposedWindow,
      shopNote: booking.shopNote,
      maskedPhone: maskPhoneDisplay(booking.contactPhone),
      canCancel,
      canReview: booking.status === "completed" && !existingReview,
      hasReview: Boolean(existingReview),
    },
  });
}

const statusActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cancel"),
    token: z.string().min(10),
  }),
  z.object({
    action: z.literal("review"),
    token: z.string().min(10),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(200).optional(),
  }),
]);

const PHONE_OR_LINK_RE = /(https?:\/\/|www\.|\b\d{10}\b|\+91\d{10})/i;

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  const parsed = statusActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "अमान्य जानकारी।" }, { status: 400 });
  }

  const booking = await findBookingByTokenRepo(parsed.data.token);
  if (!booking) {
    return NextResponse.json({ error: "बुकिंग नहीं मिली।" }, { status: 404 });
  }

  if (parsed.data.action === "cancel") {
    if (!["requested", "confirmed", "rescheduled"].includes(booking.status)) {
      return NextResponse.json({ error: "यह बुकिंग रद्द नहीं की जा सकती।" }, { status: 400 });
    }
    const updated = await updateBookingStatusRepo(booking.id, { status: "cancelled_by_customer" });
    return NextResponse.json({ ok: true, status: updated?.status || "cancelled_by_customer" });
  }

  // Review action
  if (booking.status !== "completed") {
    return NextResponse.json({ error: "केवल पूरी हुई बुकिंग पर ही रिव्यू लिखा जा सकता है।" }, { status: 403 });
  }
  const existing = await findReviewByBookingIdRepo(booking.id);
  if (existing) {
    return NextResponse.json({ error: "इस बुकिंग का रिव्यू पहले ही दिया जा चुका है।" }, { status: 409 });
  }

  const comment = parsed.data.comment || "";
  if (comment && PHONE_OR_LINK_RE.test(comment)) {
    return NextResponse.json({ error: "रिव्यू में फ़ोन नंबर या लिंक लिखना मना है।" }, { status: 400 });
  }

  const shop = await findShopById(booking.shopId);
  const categoryId = shop ? shop.categoryId || resolveCategoryId(shop.category, shop.name) : "other";
  const blocked = findBlockedWords(categoryId, comment);
  if (blocked.length > 0) {
    return NextResponse.json({ error: `इन शब्दों का उपयोग मना है: ${blocked.join(", ")}` }, { status: 400 });
  }

  const review = await createShopReviewRepo({
    bookingId: booking.id,
    shopId: booking.shopId,
    rating: parsed.data.rating,
    comment: comment || null,
  });

  return NextResponse.json({ ok: true, review }, { status: 201 });
}
