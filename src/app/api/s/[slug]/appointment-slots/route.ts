import { NextRequest, NextResponse } from "next/server";
import {
  findShopBySlugOrId,
  getBookedSlotCountsForDoctorRepo,
  listShopDocumentsRepo,
} from "@/lib/repo";
import { resolveCategoryId } from "@/config/categories";
import { getFeatureFlags } from "@/lib/features";
import {
  canBookAppointments,
  getAvailableSlots,
  type DoctorScheduleProfile,
} from "@/lib/appointments/slots";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const doctorId = req.nextUrl.searchParams.get("doctorId")?.trim();
  const fromDate = req.nextUrl.searchParams.get("from") || undefined;

  const shop = await findShopBySlugOrId(slug);
  if (!shop || shop.status === "deleted") {
    return NextResponse.json({ error: "अस्पताल नहीं मिला।" }, { status: 404 });
  }

  const categoryId = shop.categoryId || resolveCategoryId(shop.category, shop.name);
  const flags = getFeatureFlags();
  const docs = await listShopDocumentsRepo(shop.id);
  const verifiedDocTypes = docs.filter((d) => Boolean(d.verifiedAt)).map((d) => d.docType);

  const doctors = Array.isArray(shop.profile?.doctors)
    ? (shop.profile.doctors as DoctorScheduleProfile[])
    : [];
  const doctor = doctorId ? doctors.find((d) => d.id === doctorId) || null : doctors.find((d) => d.bookingEnabled) || null;

  const gate = canBookAppointments({
    shop: { ...shop, categoryId },
    doctor,
    flags,
    verifiedDocTypes,
  });

  if (!gate.allowed || !doctor) {
    return NextResponse.json({ error: gate.reasonHi || "अपॉइंटमेंट उपलब्ध नहीं हैं।" }, { status: 404 });
  }

  const bookedCounts = await getBookedSlotCountsForDoctorRepo(shop.id, doctor.id || "");
  const days = getAvailableSlots({
    doctor,
    fromDate,
    bookedCounts,
  });

  return NextResponse.json({
    doctorId: doctor.id,
    doctorName: doctor.name,
    days,
  });
}
