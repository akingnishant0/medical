import { NextRequest, NextResponse } from "next/server";
import { findShopBySlugOrId, listShopBookingsRepo, listShopDocumentsRepo } from "@/lib/repo";
import { getCategoryConfig, resolveCategoryId } from "@/config/categories";
import { getFeatureFlags } from "@/lib/features";
import {
  canBook,
  computeSlotAvailability,
  computeWindowAvailability,
  resolveEffectiveBookingSpec,
} from "@/lib/bookings/availability";
import { findBookableResource, getWindowScheduleFromProfile } from "@/lib/bookings/helpers";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const resourceId = req.nextUrl.searchParams.get("resourceId");
  const fromDate = req.nextUrl.searchParams.get("from") || undefined;

  const shop = await findShopBySlugOrId(slug);
  if (!shop || shop.status === "deleted") {
    return NextResponse.json({ error: "दुकान नहीं मिली।" }, { status: 404 });
  }

  const categoryId = shop.categoryId || resolveCategoryId(shop.category, shop.name);
  const cfg = getCategoryConfig(categoryId, shop.name);
  const spec = resolveEffectiveBookingSpec(categoryId, cfg.bookingSpec, shop.profile);
  const flags = getFeatureFlags();
  const docs = await listShopDocumentsRepo(shop.id);
  const verifiedDocTypes = docs.filter((d) => Boolean(d.verifiedAt)).map((d) => d.docType);

  const resource = findBookableResource(shop.profile, resourceId);
  const gate = canBook({
    shop: { ...shop, categoryId },
    spec,
    resource,
    flags,
    verifiedDocTypes,
  });

  if (!gate.allowed || !spec) {
    return NextResponse.json(
      { error: gate.reasonHi || "बुकिंग उपलब्ध नहीं है।", allowed: false, days: [] },
      { status: 403 }
    );
  }

  const existingBookings = await listShopBookingsRepo(shop.id);
  const days =
    spec.mode === "slot"
      ? computeSlotAvailability({
          schedule: resource || {},
          existingBookings,
          resourceId: resource?.id,
          fromDate,
        })
      : spec.mode === "window"
        ? computeWindowAvailability({
            schedule: getWindowScheduleFromProfile(shop.profile),
            existingBookings,
            resourceId: resource?.id,
            fromDate,
          })
        : [];

  return NextResponse.json({
    allowed: true,
    kind: spec.kind,
    mode: spec.mode,
    resourceId: resource?.id || null,
    days,
  });
}
