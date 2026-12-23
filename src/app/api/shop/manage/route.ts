import { NextRequest, NextResponse } from "next/server";
import { catalogForShop } from "@/lib/catalog/shop-fit";
import { z } from "zod";
import { getDataBackend } from "@/db";
import { SHOP_THEME_IDS, normalizeTemplateId } from "@/lib/shop-themes";
import type { ShopServiceProfile } from "@/config/business-profiles";
import { findBlockedWords, getCategoryConfig, resolveCategoryId } from "@/config/categories";
import { getFeatureFlags } from "@/lib/features";
import {
  findShopById,
  listCatalogItems,
  listShopDocumentsRepo,
  listShopStock,
  listWholesalersRepo,
  updateShop,
  upsertShopStockRepo,
} from "@/lib/repo";
import {
  getStore,
  saveStore,
  makeId,
  upsertShopStock,
  buildShopStockBriefing,
  getFreshWholesaleRates,
  ensureShopSlug,
  getPermanentQrUrl,
  buildComplianceReminders,
} from "@/lib/store";
import { getAuthenticatedShopSession } from "@/lib/session";
import { haversineKm } from "@/lib/geo";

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

  const shop = auth.shop;

  const [shopStockRows, allCatalogItems, shopDocs, wholesalersList] = await Promise.all([
    listShopStock(shop.id),
    listCatalogItems(),
    listShopDocumentsRepo(shop.id),
    listWholesalersRepo(),
  ]);
  // Only this shop category's catalog (medical sees medicines, kirana sees groceries).
  const catalogItems = catalogForShop(
    shop.categoryId || shop.category,
    allCatalogItems,
    shopStockRows.map((s) => s.catalogItemId)
  );

  const rawState = getStore();
  const state =
    getDataBackend() === "supabase"
      ? {
          ...rawState,
          shops: [shop],
          shopStock: shopStockRows,
          catalogItems,
          shopDocuments: shopDocs,
        }
      : rawState;

  const briefing = buildShopStockBriefing(state, shop);
  const stock = shopStockRows.map((s) => {
    const cat = catalogItems.find((c) => c.id === s.catalogItemId);
    return {
      ...s,
      nameHi: cat?.nameHi || s.catalogItemId,
      nameEn: cat?.nameEn || s.catalogItemId,
      brand: cat?.brand || "",
      sizeLabel: cat ? `${cat.sizeValue} ${cat.sizeUnit}` : "",
      mrp: cat?.mrp ?? null,
      imageUrl: cat?.imageUrl ?? null,
      imageSource: cat?.imageSource ?? null,
      imageLicense: cat?.imageLicense ?? null,
    };
  });

  const orders = state.wholesaleOrders
    .filter((o) => o.shopId === shop.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((o) => ({
      ...o,
      wholesalerName: state.wholesalers.find((w) => w.id === o.wholesalerId)?.name || o.wholesalerId,
    }));

  const freshRates = getFreshWholesaleRates(state);
  const wholesalers = wholesalersList
    .map((w) => ({
      id: w.id,
      name: w.name,
      phone: w.phone,
      area: w.area,
      categories: w.categories,
      minOrder: w.minOrder,
      delivers: w.delivers,
      distanceKm:
        shop.location && w.location
          ? Number(haversineKm(shop.location, w.location).toFixed(1))
          : 0,
      freshRates: freshRates
        .filter((r) => r.wholesalerId === w.id)
        .map((r) => ({
          id: r.id,
          itemName: state.catalogItems.find((c) => c.id === r.catalogItemId)?.nameHi || r.catalogItemId,
          packSize: r.packSize,
          rate: r.rate,
          validOn: r.validOn,
        })),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const catalog = catalogItems.map((c) => ({
    id: c.id,
    barcode: c.barcode,
    brand: c.brand,
    nameHi: c.nameHi,
    nameEn: c.nameEn,
    category: c.category,
    sizeValue: c.sizeValue,
    sizeUnit: c.sizeUnit,
    mrp: c.mrp,
    imageUrl: c.imageUrl,
    imageSource: c.imageSource ?? null,
    imageLicense: c.imageLicense ?? null,
  }));

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  const slug = ensureShopSlug(state, shop);
  const complianceReminders = buildComplianceReminders(state, shop);

  return NextResponse.json(
    {
      shop: {
        id: shop.id,
        slug,
        name: shop.name,
        ownerName: shop.ownerName,
        phone: shop.phone,
        address: shop.address,
        area: shop.area,
        pincode: shop.pincode ?? null,
        location: shop.location,
        category: shop.category,
        // The dashboard header and its next-step banner read these; without them every
        // shop, even a live one, showed "verification pending".
        status: shop.status,
        planStatus: shop.planStatus || (shop.status === "active" ? "active" : "pending_verification"),
        verificationRejectionReason: shop.verificationRejectionReason || null,
        paidUntil: shop.paidUntil || null,
        morningCheckinTime: shop.morningCheckinTime,
        lowStockThreshold: shop.lowStockThreshold ?? 5,
        permanentQrUrl: getPermanentQrUrl(shop.id, baseUrl),
        publicShopUrl: `/s/${slug}`,
        customDomain: shop.customDomain || null,
        domainStatus: shop.domainStatus || "none",
        qrOnboardingShown: Boolean(shop.qrOnboardingShown),
        uiTheme: normalizeTemplateId(
          (shop.onboardingChecklist as unknown as { uiTheme?: string })?.uiTheme,
          shop.category
        ),
        categoryId: shop.categoryId || resolveCategoryId(shop.category, shop.name),
        profile: shop.profile || {},
        liveStatus: shop.liveStatus || {},
        liveStatusUpdatedAt: shop.liveStatusUpdatedAt || null,
        openingHours: shop.openingHours,
        homeDelivery: shop.homeDelivery,
        deliveryRadiusKm: shop.deliveryRadiusKm,
        serviceProfile:
          ((shop.profile as { serviceProfile?: ShopServiceProfile } | undefined)?.serviceProfile ||
            (shop.onboardingChecklist as unknown as { serviceProfile?: ShopServiceProfile })?.serviceProfile ||
            null),
      },
      featureFlags: getFeatureFlags(),
      briefing,
      complianceReminders,
      stock,
      orders,
      wholesalers,
      catalog,
    },
    { headers: { "Content-Type": "application/json; charset=utf-8" } }
  );
}

const settingsSchema = z.object({
  action: z.literal("update_settings"),
  openingTime: z.string().regex(/^\d{2}:\d{2}$/),
  lowStockThreshold: z.number().int().min(1).max(100),
});

const uiThemeSchema = z.object({
  action: z.literal("update_ui_theme"),
  uiTheme: z.enum(SHOP_THEME_IDS),
});

const serviceProfileSchema = z.object({
  action: z.literal("update_service_profile"),
  visitingFee: z.number().nonnegative().nullable().optional(),
  experienceYears: z.string().max(40).default(""),
  serviceAreas: z.string().max(240).default(""),
  specialization: z.string().max(160).default(""),
  servicesList: z
    .array(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(120),
        rate: z.string().max(60),
        note: z.string().max(120).optional(),
      })
    )
    .max(50)
    .default([]),
});

const upsertStockSchema = z.object({
  action: z.literal("upsert_stock"),
  catalogItemId: z.string(),
  quantity: z.number().int().min(0).nullable(),
  price: z.number().nonnegative().nullable().optional(),
});

const updateLocationSchema = z.object({
  action: z.literal("update_location"),
  address: z.string().min(3).max(240),
  area: z.string().min(2).max(100),
  pincode: z.string().max(10).nullable().optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const addCustomItemSchema = z.object({
  action: z.literal("add_custom_item"),
  nameHi: z.string().min(1).max(120),
  nameEn: z.string().max(120).optional(),
  brand: z.string().max(80).optional(),
  category: z.string().min(1).max(60).default("General"),
  sizeValue: z.number().positive().default(1),
  sizeUnit: z.enum(["g", "kg", "ml", "l", "pcs"]).default("pcs"),
  mrp: z.number().nonnegative().nullable().optional(),
  barcode: z.string().nullable().optional(),
  quantity: z.number().int().min(0).nullable().default(null),
  price: z.number().nonnegative().nullable().optional(),
});

export async function POST(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  }

  const rawText = new TextDecoder("utf-8").decode(await req.arrayBuffer());
  const body = JSON.parse(rawText) as Record<string, unknown>;
  const shop = auth.shop;

  if (body.action === "update_category_profile") {
    const cfg = getCategoryConfig(shop.categoryId || shop.category, shop.name);
    const incoming = (body.profile && typeof body.profile === "object" ? body.profile : {}) as Record<string, unknown>;
    const mergedProfile = { ...(shop.profile || {}), ...incoming };
    const parsed = cfg.profileSchema.safeParse(mergedProfile);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "प्रोफ़ाइल डेटा मान्य नहीं है।", issues: parsed.error.issues },
        { status: 400 }
      );
    }
    const blocked = findBlockedWords(cfg.id, incoming);
    if (blocked.length > 0) {
      return NextResponse.json(
        { error: `इन शब्दों का उपयोग मना है: ${blocked.join(", ")}` },
        { status: 400 }
      );
    }
    const nowIso = new Date().toISOString();
    const stampResources = (key: string) => {
      const existingList = (Array.isArray(shop.profile?.[key]) ? shop.profile[key] : []) as Array<
        Record<string, unknown>
      >;
      const nextList = (Array.isArray(parsed.data[key]) ? parsed.data[key] : []) as Array<Record<string, unknown>>;
      if (!nextList.length) return undefined;
      return nextList.map((item, idx) => {
        const prev = existingList.find((e) => (item.id && e.id === item.id) || (item.name && e.name === item.name));
        return {
          ...prev,
          ...item,
          id: (typeof item.id === "string" && item.id) || (typeof prev?.id === "string" && prev.id) || `${key}_${Date.now().toString(36)}_${idx}`,
          updatedAt: nowIso,
        };
      });
    };

    const nextProfile: Record<string, unknown> = {
      ...mergedProfile,
      ...parsed.data,
    };
    for (const rKey of ["doctors", "stylists", "trainers", "tables"]) {
      if (Array.isArray(nextProfile[rKey])) {
        nextProfile[rKey] = stampResources(rKey) ?? nextProfile[rKey];
      }
    }
    const patch: Partial<typeof shop> = {
      profile: nextProfile,
      categoryId: cfg.id,
    };
    if (typeof body.openingHours === "string" && body.openingHours.trim()) {
      patch.openingHours = body.openingHours.trim().slice(0, 80);
    }
    if (typeof body.homeDelivery === "boolean") {
      patch.homeDelivery = body.homeDelivery;
    }
    const updated = await updateShop(shop.id, patch);
    return NextResponse.json({
      ok: true,
      profile: updated?.profile || nextProfile,
      openingHours: updated?.openingHours || shop.openingHours,
    });
  }

  if (body.action === "update_service_profile") {
    const parsed = serviceProfileSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid service profile" }, { status: 400 });
    const serviceProfile: ShopServiceProfile = {
      visitingFee: parsed.data.visitingFee ?? null,
      experienceYears: parsed.data.experienceYears.trim(),
      serviceAreas: parsed.data.serviceAreas.trim(),
      specialization: parsed.data.specialization.trim(),
      servicesList: parsed.data.servicesList,
    };
    const blocked = findBlockedWords(shop.categoryId || shop.category, serviceProfile);
    if (blocked.length > 0) {
      return NextResponse.json(
        { error: `इन शब्दों का उपयोग मना है: ${blocked.join(", ")}` },
        { status: 400 }
      );
    }
    const nextChecklist = {
      ...(shop.onboardingChecklist || {}),
      serviceProfile,
    } as typeof shop.onboardingChecklist;
    const nextProfile = {
      ...(shop.profile || {}),
      serviceProfile,
    };
    await updateShop(shop.id, { onboardingChecklist: nextChecklist, profile: nextProfile });
    return NextResponse.json({ ok: true, serviceProfile });
  }

  if (body.action === "update_ui_theme") {
    const parsed = uiThemeSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid UI theme" }, { status: 400 });
    const nextChecklist = {
      ...(shop.onboardingChecklist || {}),
      uiTheme: parsed.data.uiTheme,
    } as typeof shop.onboardingChecklist;
    await updateShop(shop.id, { onboardingChecklist: nextChecklist });
    return NextResponse.json({ ok: true, uiTheme: parsed.data.uiTheme });
  }

  if (body.action === "update_settings") {
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid settings" }, { status: 400 });
    const updated =
      (await updateShop(shop.id, {
        morningCheckinTime: parsed.data.openingTime,
        lowStockThreshold: parsed.data.lowStockThreshold,
      })) || shop;
    const [shopStockRows, catalogItems] = await Promise.all([
      listShopStock(shop.id),
      listCatalogItems(),
    ]);
    const state = {
      ...getStore(),
      shops: [updated],
      shopStock: shopStockRows,
      catalogItems,
    };
    return NextResponse.json({
      ok: true,
      shop: {
        morningCheckinTime: updated.morningCheckinTime,
        lowStockThreshold: updated.lowStockThreshold,
      },
      briefing: buildShopStockBriefing(state, updated),
    });
  }

  if (body.action === "upsert_stock") {
    const parsed = upsertStockSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid stock input" }, { status: 400 });
    const stock = await upsertShopStockRepo({
      shopId: shop.id,
      catalogItemId: parsed.data.catalogItemId,
      quantity: parsed.data.quantity,
      source: "admin",
      price: parsed.data.price,
    });
    return NextResponse.json({ ok: true, stock });
  }

  if (body.action === "update_location") {
    const parsed = updateLocationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "कृपया सही पता, इलाका और मैप पिन डालें।" }, { status: 400 });
    }
    const updated = await updateShop(shop.id, {
      address: parsed.data.address.trim(),
      area: parsed.data.area.trim(),
      pincode: parsed.data.pincode?.trim() || null,
      location: { lat: parsed.data.lat, lng: parsed.data.lng },
    });
    return NextResponse.json({ ok: true, shop: updated });
  }

  const state = getStore();

  if (body.action === "add_custom_item") {
    const parsed = addCustomItemSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid item input" }, { status: 400 });
    const now = new Date().toISOString();
    const item = {
      id: makeId("cat"),
      barcode: parsed.data.barcode || null,
      brand: parsed.data.brand || "",
      nameHi: parsed.data.nameHi.trim(),
      nameEn: (parsed.data.nameEn || parsed.data.nameHi).trim(),
      category: parsed.data.category,
      sizeValue: parsed.data.sizeValue,
      sizeUnit: parsed.data.sizeUnit,
      mrp: parsed.data.mrp ?? null,
      imageUrl: null,
      imageSource: null,
      imageLicense: null,
      isLoose: !parsed.data.barcode,
      aliases: Array.from(
        new Set([
          parsed.data.nameHi.trim().toLowerCase(),
          (parsed.data.nameEn || parsed.data.nameHi).trim().toLowerCase(),
        ])
      ),
      createdAt: now,
      updatedAt: now,
    };
    state.catalogItems.push(item);
    const stock = upsertShopStock(
      state,
      shop.id,
      item.id,
      parsed.data.quantity,
      "admin",
      parsed.data.price
    );
    shop.updatedAt = now;
    saveStore(state);
    return NextResponse.json({ ok: true, item, stock });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
