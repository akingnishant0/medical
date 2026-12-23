import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore, saveStore, makeId } from "@/lib/store";
import { createShop, findShopById, findShopBySlugOrId, findShopByPhone, updateShop } from "@/lib/repo";
import { getDataBackend } from "@/db";
import { resolveCategoryId } from "@/config/categories";
import { requireAdminSession, normalizePhone } from "@/lib/security";
import { resolveAreaOrPincode } from "@/lib/geo";
import { sendWhatsappMessage } from "@/lib/whatsapp/client";

const createShopSchema = z.object({
  name: z.string().min(2),
  ownerName: z.string().min(2),
  phone: z.string().min(10).max(16),
  category: z.string().default("Kirana"),
  address: z.string().min(3),
  area: z.string().min(2),
  pincode: z.string().optional(),
  openingHours: z.string().default("08:00-22:00"),
  homeDelivery: z.boolean().default(false),
  deliveryRadiusKm: z.number().nonnegative().default(0),
});

export async function POST(req: NextRequest) {
  const session = requireAdminSession(req.cookies.get("dy_admin_session")?.value);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: Record<string, any>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const isSupa = getDataBackend() === "supabase";
  const state = isSupa ? null : getStore();

  // Log field agent stock accuracy check
  if (body?.action === "field_check") {
    if (state) {
      state.fieldStockChecks.push({
        id: makeId("fsc"),
        shopId: body.shopId,
        catalogItemId: body.catalogItemId,
        wasCorrect: Boolean(body.wasCorrect),
        checkedBy: session.name,
        checkedAt: new Date().toISOString(),
      });
      saveStore(state);
    }
    return NextResponse.json({ ok: true });
  }

  // Update shop categoryId
  if (body?.action === "update_category" && typeof body.shopId === "string" && typeof body.categoryId === "string") {
    const resolvedId = resolveCategoryId(body.categoryId);
    const updated = await updateShop(body.shopId, { categoryId: resolvedId });
    if (!updated) return NextResponse.json({ error: "Shop not found" }, { status: 404 });
    return NextResponse.json({ ok: true, shop: updated });
  }

  // Update onboarding checklist toggle
  if (body?.action === "toggle_checklist" && typeof body.shopId === "string" && typeof body.key === "string") {
    const shop = await findShopById(body.shopId);
    if (!shop) return NextResponse.json({ error: "Shop not found" }, { status: 404 });
    const key = body.key as keyof typeof shop.onboardingChecklist;
    if (!(key in shop.onboardingChecklist)) return NextResponse.json({ ok: true, shop });
    const updated = await updateShop(shop.id, {
      onboardingChecklist: { ...shop.onboardingChecklist, [key]: !shop.onboardingChecklist[key] },
    });
    return NextResponse.json({ ok: true, shop: updated || shop });
  }

  const parsed = createShopSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid shop data", details: parsed.error.flatten() }, { status: 400 });
  }

  const phone = normalizePhone(parsed.data.phone);
  if (await findShopByPhone(phone)) {
    return NextResponse.json({ error: "यह मोबाइल नंबर पहले से रजिस्टर्ड है।" }, { status: 409 });
  }
  const resolved = resolveAreaOrPincode(parsed.data.pincode || parsed.data.area);
  const now = new Date().toISOString();
  const slugBase =
    parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "shop";
  const slugTaken = Boolean(await findShopBySlugOrId(slugBase).catch(() => null));
  // Saved through the repo (Supabase on live). Before, admin-added shops went only to
  // the JSON file store and vanished from the lists on the next load.
  const shop = await createShop({
    slug: slugTaken ? `${slugBase}-${Math.random().toString(36).slice(2, 6)}` : slugBase,
    shortId: Math.random().toString(36).slice(2, 8),
    name: parsed.data.name,
    ownerName: parsed.data.ownerName,
    phone,
    email: null,
    passwordHash: null,
    category: parsed.data.category,
    categoryId: resolveCategoryId(parsed.data.category, parsed.data.name),
    address: parsed.data.address,
    area: parsed.data.area,
    pincode: parsed.data.pincode || resolved.pincode,
    location: resolved.point,
    openingHours: parsed.data.openingHours,
    homeDelivery: parsed.data.homeDelivery,
    deliveryRadiusKm: parsed.data.deliveryRadiusKm,
    status: "onboarding",
    planStatus: "pending_verification",
    verificationRejectionReason: null,
    paidUntil: null,
    onboardingChecklist: {
      created: true,
      consent: false,
      fastMovers: false,
      firstStockUpdate: false,
      qrPrinted: false,
    },
    morningCheckinTime: state?.assistantConfig.defaultCheckinTime || "09:00",
    lowStockThreshold: 5,
    consentAt: null,
  } as Parameters<typeof createShop>[0]);

  if (!isSupa && state) {
    state.conversationStates.push({
      phone: shop.phone,
      role: "shopkeeper",
      entityId: shop.id,
      step: "awaiting_consent",
      pendingPayload: null,
      updatedAt: now,
    });
    saveStore(state);
  }

  const welcome = `नमस्ते ${shop.ownerName} जी! मैं MediList का सहायक हूँ। क्या आप सहमति देते हैं कि हम WhatsApp से आपका स्टॉक अपडेट लेकर पास के ग्राहकों को उपलब्धता दिखा सकें? ('हाँ' लिखकर सहमति दें।)`;
  await sendWhatsappMessage({ to: shop.phone, body: welcome });

  return NextResponse.json({ ok: true, shop, welcomeSent: true });
}
