import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, sanitizeText } from "@/lib/security";
import { getAuthenticatedBuyerSession } from "@/lib/session";
import {
  listBuyerPackingListsRepo,
  listShops,
  findShopById,
  findBuyerById,
  createPackingListRepo,
} from "@/lib/repo";

const createListSchema = z.object({
  shopId: z.string().min(1).max(80),
  rawList: z.string().min(2).max(2000),
  items: z
    .array(
      z.object({
        label: z.string().min(1).max(120),
        quantity: z.number().nullable().optional(),
        unit: z.string().max(30).nullable().optional(),
      })
    )
    .max(60)
    .optional(),
  fulfillment: z.enum(["pickup", "delivery"]).default("pickup"),
  eta: z.string().max(80).optional(),
  note: z.string().max(400).optional(),
});

export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedBuyerSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "लिस्ट देखने के लिए ग्राहक लॉगिन ज़रूरी है।" }, { status: 401 });
  }

  const [orders, shops] = await Promise.all([
    listBuyerPackingListsRepo(auth.buyer.id),
    listShops(true),
  ]);

  const lists = orders.map((o) => {
    const shop = shops.find((s) => s.id === o.shopId);
    return {
      ...o,
      shopName: shop?.name || o.shopId,
      shopArea: shop?.area || "",
      shopPhone: shop?.phone || "",
    };
  });

  return NextResponse.json({ lists });
}

export async function POST(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedBuyerSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json(
      { error: "लिस्ट दुकानदार को भेजने के लिए कृपया पहले ग्राहक लॉगिन करें।", needsLogin: true },
      { status: 401 }
    );
  }
  const session = { ...auth.session, buyerId: auth.buyer.id };

  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`listorder:${session.buyerId}:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "बहुत ज़्यादा अनुरोध — कृपया थोड़ी देर बाद कोशिश करें।" },
      { status: 429 }
    );
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

  const parsed = createListSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "कृपया सही दुकान और शॉपिंग लिस्ट भेजें।" }, { status: 400 });
  }

  const shop = await findShopById(parsed.data.shopId);
  if (!shop || shop.status === "deleted") {
    return NextResponse.json({ error: "चुनी हुई दुकान नहीं मिली।" }, { status: 404 });
  }

  const buyer = await findBuyerById(session.buyerId);
  const fallbackItems = parsed.data.rawList
    .split(/[\n,;]+/)
    .map((x) => sanitizeText(x, 120))
    .filter(Boolean)
    .slice(0, 60)
    .map((label) => ({ label, quantity: null, unit: null }));

  const order = await createPackingListRepo({
    buyerId: session.buyerId,
    buyerName: sanitizeText(buyer?.name || session.name || "ग्राहक", 80),
    buyerPhone: buyer?.phone || session.email,
    shopId: shop.id,
    rawList: sanitizeText(parsed.data.rawList, 2000),
    items:
      parsed.data.items && parsed.data.items.length > 0
        ? parsed.data.items.map((i) => ({
            label: sanitizeText(i.label, 120),
            quantity: i.quantity ?? null,
            unit: i.unit ? sanitizeText(i.unit, 30) : null,
          }))
        : fallbackItems,
    fulfillment: parsed.data.fulfillment,
    eta: sanitizeText(parsed.data.eta || "30 मिनट में", 80),
    note: sanitizeText(parsed.data.note || "", 400),
  });

  return NextResponse.json(
    {
      ok: true,
      order: {
        ...order,
        shopName: shop.name,
        shopArea: shop.area,
      },
      messageHi: `आपकी लिस्ट ${shop.name} को भेज दी गई है। दुकानदार पैकिंग शुरू करेंगे।`,
      messageEn: `Your list has been sent to ${shop.name} for advance packing.`,
    },
    { status: 201 }
  );
}
