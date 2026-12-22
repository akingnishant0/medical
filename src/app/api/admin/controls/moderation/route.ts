import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminCapability, isGuardResponse, recordAdminChange } from "@/lib/admin/guard";
import { countBookingsByDayAndCategory } from "@/lib/admin/stats";
import {
  listAllShopDocumentsRepo,
  listBookingCountRowsRepo,
  listRecentBookingsForAdminRepo,
  listReviewsForModerationRepo,
  listShops,
  setReviewHiddenRepo,
} from "@/lib/repo";

export async function GET(req: NextRequest) {
  const admin = requireAdminCapability(req, "view");
  if (isGuardResponse(admin)) return admin;

  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const [shops, reviews, docs, bookingRows, recent] = await Promise.all([
    listShops(),
    listReviewsForModerationRepo(100),
    listAllShopDocumentsRepo(),
    listBookingCountRowsRepo(since),
    listRecentBookingsForAdminRepo(30),
  ]);
  const name = new Map(shops.map((s) => [s.id, s.name]));
  const cat = new Map(shops.map((s) => [s.id, s.categoryId || "other"]));

  return NextResponse.json({
    reviews: reviews.map((r) => ({
      id: r.id,
      shopId: r.shopId,
      shopName: name.get(r.shopId) || r.shopId,
      rating: r.rating,
      comment: r.comment || null,
      hidden: r.hidden,
      createdAt: r.createdAt,
    })),
    documentsPending: docs.filter((d) => !d.verifiedAt).length,
    unclaimedListings: shops.filter((s) => s.status === "unclaimed").length,
    bookingsByDay: countBookingsByDayAndCategory(bookingRows, cat),
    recentBookings: recent.map((b) => ({ ...b, shopName: name.get(b.shopId) || b.shopId })),
    // Queues that need code not on main yet (listed in the PR):
    todo: {
      workPhotoApprovals: "TODO: काम की फ़ोटो अपलोड अभी कोड में नहीं है",
      listingClaims: "TODO: अनक्लेम्ड लिस्टिंग का क्लेम फ़्लो अभी कोड में नहीं है",
    },
  });
}

const bodySchema = z.object({
  action: z.enum(["hide_review", "unhide_review"]),
  reviewId: z.string().min(1),
  reason: z.string().trim().min(3).max(300),
});

export async function POST(req: NextRequest) {
  const admin = requireAdminCapability(req, "moderate");
  if (isGuardResponse(admin)) return admin;
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध। कारण लिखना ज़रूरी है।" }, { status: 400 });
  }
  const res = await setReviewHiddenRepo(body.reviewId, body.action === "hide_review");
  if (!res) return NextResponse.json({ error: "रिव्यू नहीं मिला।" }, { status: 404 });
  await recordAdminChange({
    admin,
    action: body.action,
    targetType: "shop_review",
    targetId: body.reviewId,
    oldValue: { hidden: res.before },
    newValue: { hidden: res.after, shopId: res.shopId },
    reason: body.reason,
  });
  return NextResponse.json({ ok: true, hidden: res.after });
}
