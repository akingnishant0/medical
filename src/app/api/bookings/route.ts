import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  countPhoneBookingsForRateLimitRepo,
  createShopBookingWithCapacityLockRepo,
  findShopById,
  listShopBookingsRepo,
  listShopDocumentsRepo,
} from "@/lib/repo";
import { checkRateLimit, normalizePhone } from "@/lib/security";
import { getCategoryConfig, resolveCategoryId } from "@/config/categories";
import { getFeatureFlags } from "@/lib/features";
import {
  canBook,
  computeSlotAvailability,
  computeWindowAvailability,
  getNowInIST,
  resolveEffectiveBookingSpec,
} from "@/lib/bookings/availability";
import { findBookableResource, getWindowScheduleFromProfile } from "@/lib/bookings/helpers";

const createBookingSchema = z.object({
  shopId: z.string().min(1),
  resourceId: z.string().optional().nullable(),
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1).max(100),
        price: z.number().nonnegative().nullable().optional(),
      })
    )
    .max(10)
    .optional()
    .default([]),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  slotStart: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  windowLabel: z.string().max(60).optional().nullable(),
  contactName: z.string().trim().min(2).max(80),
  contactPhone: z.string().trim().min(10).max(20),
  bookedFor: z.enum(["self", "family"]).optional().nullable(),
  locality: z.string().trim().max(80).optional().nullable(),
  landmark: z.string().trim().max(120).optional().nullable(),
  consent: z.boolean(),
  consentVersion: z.string().min(1).max(40).default("v1-2026-12"),
  website: z.string().optional().default(""),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  const parsed = createBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "कृपया सभी ज़रूरी जानकारी सही ढंग से भरें।" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  // Honeypot check
  if (d.website && d.website.trim().length > 0) {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  if (!d.consent) {
    return NextResponse.json({ error: "आगे बढ़ने के लिए सहमति देना ज़रूरी है।" }, { status: 400 });
  }

  const ip = (req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown")
    .split(",")[0]
    .trim();
  if (!checkRateLimit(`booking:ip:${ip}`, 10, 60 * 60 * 1000).allowed) {
    return NextResponse.json(
      { error: "बहुत अधिक बुकिंग प्रयास किए गए हैं। कृपया एक घंटे बाद प्रयास करें।" },
      { status: 429 }
    );
  }

  const shop = await findShopById(d.shopId);
  if (!shop || shop.status === "deleted") {
    return NextResponse.json({ error: "दुकान नहीं मिली।" }, { status: 404 });
  }

  const categoryId = shop.categoryId || resolveCategoryId(shop.category, shop.name);
  const cfg = getCategoryConfig(categoryId, shop.name);
  const spec = resolveEffectiveBookingSpec(categoryId, cfg.bookingSpec, shop.profile);
  const flags = getFeatureFlags();
  const docs = await listShopDocumentsRepo(shop.id);
  const verifiedDocTypes = docs.filter((doc) => Boolean(doc.verifiedAt)).map((doc) => doc.docType);
  const resource = findBookableResource(shop.profile, d.resourceId);

  const gate = canBook({
    shop: { ...shop, categoryId },
    spec,
    resource,
    flags,
    verifiedDocTypes,
  });

  if (!gate.allowed || !spec) {
    return NextResponse.json(
      { error: gate.reasonHi || "ऑनलाइन बुकिंग अभी उपलब्ध नहीं है।" },
      { status: 403 }
    );
  }

  if (spec.needsLocality && (!d.locality || d.locality.trim().length < 2)) {
    return NextResponse.json({ error: "कृपया अपना मोहल्ला / क्षेत्र लिखें।" }, { status: 400 });
  }

  const phone = normalizePhone(d.contactPhone);
  const nowIst = getNowInIST();
  const counts = await countPhoneBookingsForRateLimitRepo(shop.id, phone, nowIst.dateStr);
  if (counts.activeForShop >= 3) {
    return NextResponse.json(
      { error: "इस नंबर से पहले से 3 सक्रिय बुकिंग हैं। कृपया पुरानी बुकिंग पूरी होने दें।" },
      { status: 429 }
    );
  }
  if (counts.todayTotal >= 6) {
    return NextResponse.json(
      { error: "आज के लिए इस नंबर की बुकिंग सीमा पूरी हो गई है।" },
      { status: 429 }
    );
  }

  let maxCapacity = 1;
  if (spec.mode === "slot") {
    if (!d.bookingDate || !d.slotStart) {
      return NextResponse.json({ error: "कृपया तारीख़ और समय स्लॉट चुनें।" }, { status: 400 });
    }
    const existing = await listShopBookingsRepo(shop.id);
    const days = computeSlotAvailability({
      schedule: resource || {},
      existingBookings: existing,
      resourceId: resource?.id,
      fromDate: d.bookingDate,
    });
    const day = days.find((x) => x.date === d.bookingDate);
    const slot = day?.slots.find((s) => s.start === d.slotStart);
    if (!day || day.status === "leave" || day.status === "closed" || !slot || slot.full) {
      return NextResponse.json(
        { error: "यह समय अभी भर गया, दूसरा समय चुनें", code: "SLOT_FULL" },
        { status: 409 }
      );
    }
    maxCapacity = Math.min(10, Math.max(1, Number(resource?.maxPerSlot ?? 1)));
  } else if (spec.mode === "window") {
    if (!d.bookingDate || !d.windowLabel) {
      return NextResponse.json({ error: "कृपया तारीख़ और समय विंडो चुनें।" }, { status: 400 });
    }
    const winCfg = getWindowScheduleFromProfile(shop.profile);
    const existing = await listShopBookingsRepo(shop.id);
    const days = computeWindowAvailability({
      schedule: winCfg,
      existingBookings: existing,
      resourceId: resource?.id,
      fromDate: d.bookingDate,
    });
    const day = days.find((x) => x.date === d.bookingDate);
    const win = day?.windows.find((w) => w.label === d.windowLabel);
    if (!day || day.status === "leave" || day.status === "closed" || !win || win.full) {
      return NextResponse.json(
        { error: "यह समय अभी भर गया, दूसरा समय चुनें", code: "SLOT_FULL" },
        { status: 409 }
      );
    }
    maxCapacity = Math.min(20, Math.max(1, Number(winCfg.maxJobsPerWindow ?? 3)));
  }

  const created = await createShopBookingWithCapacityLockRepo({
    shopId: shop.id,
    kind: spec.kind,
    mode: spec.mode,
    resourceId: resource?.id || null,
    resourceNameSnapshot: resource?.name || null,
    items: d.items,
    bookingDate: d.bookingDate || null,
    slotStart: d.slotStart || null,
    windowLabel: d.windowLabel || null,
    contactName: d.contactName,
    contactPhone: phone,
    bookedFor: d.bookedFor || null,
    locality: d.locality || null,
    landmark: d.landmark || null,
    consentVersion: d.consentVersion,
    maxCapacity,
  });

  if (!created.ok) {
    return NextResponse.json(
      { error: "यह समय अभी भर गया, दूसरा समय चुनें", code: "SLOT_FULL" },
      { status: 409 }
    );
  }

  return NextResponse.json(
    {
      id: created.booking.id,
      status: created.booking.status,
      statusUrl: `/b/${created.rawToken}`,
    },
    { status: 201 }
  );
}
