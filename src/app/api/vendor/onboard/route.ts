import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createSessionToken,
  hashPassword,
  normalizePhone,
  verifySessionToken,
} from "@/lib/security";
import { resolveAreaOrPincode } from "@/lib/geo";
import { getCategory } from "@/lib/categories";
import { createShop, findShopByPhone, findShopBySlugOrId, createWholesalerRepo, findWholesalerByPhoneRepo } from "@/lib/repo";
import { SHOP_THEME_IDS } from "@/lib/shop-themes";
import { getBusinessProfile } from "@/config/business-profiles";
import { findBlockedWords, getCategoryConfig } from "@/config/categories";

const onboardShopSchema = z.object({
  role: z.literal("shopkeeper"),
  phone: z.string().min(10),
  email: z.string().email().optional(),
  password: z.string().min(8).optional(),
  name: z.string().min(2),
  ownerName: z.string().min(2),
  category: z.string().min(2),
  address: z.string().min(3),
  area: z.string().default(""),
  pincode: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  openingHours: z.string().default("09:00-21:00"),
  homeDelivery: z.boolean().default(false),
  deliveryRadiusKm: z.number().nonnegative().default(0),
  morningCheckinTime: z.string().regex(/^\d{2}:\d{2}$/).default("10:00"),
  pharmacyType: z.enum(["retail", "hospital"]).nullable().optional(),
  sellsFood: z.boolean().optional(),
  uiTheme: z.enum(SHOP_THEME_IDS).optional(),
  profile: z.record(z.string(), z.unknown()).optional(),
});

const onboardWsSchema = z.object({
  role: z.literal("wholesaler"),
  phone: z.string().min(10),
  email: z.string().email().optional(),
  password: z.string().min(8).optional(),
  name: z.string().min(2),
  area: z.string().min(2),
  // The signup form sends the picked category as `category` and the GPS pin as lat/lng.
  category: z.string().max(80).optional(),
  categories: z.array(z.string()).optional(),
  address: z.string().max(240).optional(),
  pincode: z.string().max(10).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  minOrder: z.number().nonnegative().default(1000),
  delivers: z.boolean().default(true),
});

function readPendingAuth(req: NextRequest): { email: string; passwordHash: string } | null {
  try {
    const token = req.cookies.get("dy_vendor_pending")?.value;
    const payload = verifySessionToken(token);
    if (!payload) return null;
    const rawRef = payload.shopId || payload.wholesalerId || "";
    if (!rawRef.startsWith("pending:")) return null;
    const idx = rawRef.indexOf(":", "pending:".length);
    if (idx < 0) return null;
    const passwordHash = rawRef.slice(idx + 1);
    return { email: payload.email, passwordHash };
  } catch {
    return null;
  }
}

/**
 * Vendor onboarding endpoint — called after registration + chat-style Q&A.
 * IMPORTANT: No payment is asked at registration!
 * Shop starts in `pending_verification`; ₹99 payment is requested ONLY after admin approves verification.
 */
export async function POST(req: NextRequest) {
  let raw: Record<string, unknown>;
  try {
    raw = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

  const pending = readPendingAuth(req);
  const now = new Date().toISOString();

  if (raw?.role === "wholesaler") {
    const parsed = onboardWsSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "कृपया सभी ज़रूरी जानकारी भरें।" }, { status: 400 });
    }
    const phone = normalizePhone(parsed.data.phone);
    const existingWs = await findWholesalerByPhoneRepo(phone);
    if (existingWs) {
      return NextResponse.json({ error: "यह मोबाइल नंबर पहले से रजिस्टर्ड है।" }, { status: 409 });
    }

    const resolved = resolveAreaOrPincode(parsed.data.pincode || parsed.data.area);
  const rawArea = parsed.data.area.trim();
  const resolvedCity = resolved.labelEn.split(",")[0].trim();
  const effectiveArea =
    !rawArea || (rawArea === "Lucknow" && parsed.data.pincode && parsed.data.pincode !== "226001")
      ? resolvedCity
      : rawArea;
    const hasGps = typeof parsed.data.lat === "number" && typeof parsed.data.lng === "number";
    const wsCategories =
      parsed.data.categories && parsed.data.categories.length > 0
        ? parsed.data.categories
        : parsed.data.category
          ? [parsed.data.category]
          : ["Kirana"];
    const email = (parsed.data.email || pending?.email || "").trim().toLowerCase();
    const passwordHash = parsed.data.password
      ? hashPassword(parsed.data.password)
      : pending?.passwordHash || "";

    let ws;
    try {
      ws = await createWholesalerRepo({
        name: parsed.data.name,
        phone,
        email,
        passwordHash,
        area: effectiveArea,
        // Use the GPS pin the vendor set; the district centre only when there is none.
        location: hasGps ? { lat: parsed.data.lat as number, lng: parsed.data.lng as number } : resolved.point,
        categories: wsCategories,
      });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "23505") {
        return NextResponse.json(
          { error: "यह मोबाइल नंबर या ईमेल पहले से रजिस्टर्ड है (या एडमिन के ट्रैश में है)।" },
          { status: 409 }
        );
      }
      throw err;
    }

    const token = createSessionToken({
      userId: ws.id,
      email: ws.email || ws.phone,
      name: ws.name,
      role: "wholesaler",
      wholesalerId: ws.id,
    });
    const res = NextResponse.json({
      ok: true,
      wholesaler: { id: ws.id, name: ws.name, area: ws.area, phone: ws.phone, email: ws.email },
      messageHi: "होलसेलर रजिस्ट्रेशन सफल!",
    });
    res.cookies.set("dy_wholesaler_session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    res.cookies.set("dy_vendor_pending", "", { path: "/", maxAge: 0 });
    res.cookies.delete("dy_buyer_session");
    return res;
  }

  const parsed = onboardShopSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldLabels: Record<string, string> = {
      phone: "10 अंकों का मोबाइल नंबर",
      name: "दुकान / पंप का नाम",
      ownerName: "मालिक / डीलर का नाम",
      category: "कैटेगरी",
      address: "पूरा पता",
      morningCheckinTime: "सुबह की रिपोर्ट का समय (जैसे 10:00)",
    };
    const missing = parsed.error.issues
      .map((i) => fieldLabels[String(i.path[0] || "")] || String(i.path[0] || ""))
      .filter(Boolean);
    const detail = missing.length > 0 ? ` (${Array.from(new Set(missing)).join(", ")})` : "";
    return NextResponse.json(
      { error: `कृपया सभी ज़रूरी जानकारी भरें${detail}।` },
      { status: 400 }
    );
  }
  const phone = normalizePhone(parsed.data.phone);
  const existing = await findShopByPhone(phone);
  if (existing) {
    return NextResponse.json({ error: "यह मोबाइल नंबर पहले से रजिस्टर्ड है।" }, { status: 409 });
  }

  const resolved = resolveAreaOrPincode(parsed.data.pincode || parsed.data.area);
  const rawArea = parsed.data.area.trim();
  const resolvedCity = resolved.labelEn.split(",")[0].trim();
  const effectiveArea =
    !rawArea || (rawArea === "Lucknow" && parsed.data.pincode && parsed.data.pincode !== "226001")
      ? resolvedCity
      : rawArea;
  const catMeta = getCategory(parsed.data.category.toLowerCase());
  const email = (parsed.data.email || pending?.email || "").trim().toLowerCase() || null;
  const passwordHash = parsed.data.password
    ? hashPassword(parsed.data.password)
    : pending?.passwordHash || null;

  const slugBase = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "shop";

  const catCfg = getCategoryConfig(parsed.data.category, parsed.data.name);
  let validatedProfile: Record<string, unknown> = {};
  if (parsed.data.profile && typeof parsed.data.profile === "object") {
    const blocked = findBlockedWords(catCfg.id, parsed.data.profile);
    if (blocked.length > 0) {
      return NextResponse.json({ error: `इन शब्दों का उपयोग मना है: ${blocked.join(", ")}` }, { status: 400 });
    }
    const pParsed = catCfg.profileSchema.safeParse(parsed.data.profile);
    if (pParsed.success) {
      validatedProfile = pParsed.data as Record<string, unknown>;
    }
  }

  const RESERVED_SLUGS = new Set([
    "a", "account", "admin", "api", "assistant", "b", "category", "coupons",
    "doctors", "privacy", "property", "q", "s", "search", "services",
    "shopkeeper", "shops", "vendor", "w", "wholesaler",
  ]);
  const slugTaken = RESERVED_SLUGS.has(slugBase) || Boolean(await findShopBySlugOrId(slugBase).catch(() => null));
  const finalSlug = slugTaken ? `${slugBase}-${Math.random().toString(36).slice(2, 6)}` : slugBase;

  let shop;
  try {
    shop = await createShop({
      slug: finalSlug,
      shortId: Math.random().toString(36).slice(2, 8),
      name: parsed.data.name,
      ownerName: parsed.data.ownerName,
      phone,
      email,
      passwordHash,
      category: parsed.data.category,
      categoryId: catCfg.id,
      profile: validatedProfile,
      listingGroup: (catMeta?.group || "shopping") as "shopping" | "places",
      address: parsed.data.address,
      area: effectiveArea,
      pincode: parsed.data.pincode || resolved.pincode,
      location: {
        lat: parsed.data.lat ?? resolved.point.lat,
        lng: parsed.data.lng ?? resolved.point.lng,
      },
      openingHours: parsed.data.openingHours,
      homeDelivery: parsed.data.homeDelivery,
      deliveryRadiusKm: parsed.data.deliveryRadiusKm,
      status: "onboarding",
      planStatus: "pending_verification",
      verificationRejectionReason: null,
      paidUntil: null,
      sellsFood: parsed.data.sellsFood ?? false,
      pharmacyType: parsed.data.pharmacyType ?? null,
      onboardingChecklist: {
        created: true,
        consent: true,
        fastMovers: false,
        firstStockUpdate: false,
        qrPrinted: false,
        uiTheme: parsed.data.uiTheme || getBusinessProfile(parsed.data.category).defaultTheme,
      } as { created: boolean; consent: boolean; fastMovers: boolean; firstStockUpdate: boolean; qrPrinted: boolean },
      morningCheckinTime: parsed.data.morningCheckinTime,
      lowStockThreshold: 5,
      consentAt: now,
    });
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "23505") {
      return NextResponse.json(
        { error: "यह मोबाइल नंबर या ईमेल पहले से रजिस्टर्ड है (या एडमिन के ट्रैश में है)।" },
        { status: 409 }
      );
    }
    throw err;
  }

  const token = createSessionToken({
    userId: shop.id,
    email: shop.email || shop.phone,
    name: shop.ownerName,
    role: "shopkeeper",
    shopId: shop.id,
  });

  const res = NextResponse.json({
    ok: true,
    shop: {
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      ownerName: shop.ownerName,
      planStatus: shop.planStatus,
    },
    messageHi: "दुकान रजिस्टर्ड, जाँच के बाद लाइव होगी।",
  });
  res.cookies.set("dy_shop_session", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  res.cookies.set("dy_vendor_pending", "", { path: "/", maxAge: 0 });
  res.cookies.delete("dy_buyer_session");
  return res;
}
