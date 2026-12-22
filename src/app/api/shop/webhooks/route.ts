import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedShopSession } from "@/lib/session";
import { getFeatureFlags } from "@/lib/features";
import {
  createShopWebhookRepo,
  deleteShopWebhookRepo,
  listShopWebhooksAndDeliveriesRepo,
} from "@/lib/repo/shop-api";
import type { WebhookEventType } from "@/lib/types";

const ALLOWED_EVENTS = new Set<WebhookEventType>([
  "lead.created",
  "booking.created",
  "booking.updated",
  "order.billed",
]);

export async function GET(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_SHOP_API) {
    return NextResponse.json(
      { error: "Shop API फ़ीचर अभी बंद है (FEATURE_SHOP_API=false)।" },
      { status: 403 }
    );
  }
  const auth = await getAuthenticatedShopSession(req).catch(() => null);
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });

  const { webhooks, deliveries } = await listShopWebhooksAndDeliveriesRepo(auth.shop.id);
  return NextResponse.json({ webhooks, deliveries });
}

export async function POST(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_SHOP_API) {
    return NextResponse.json(
      { error: "Shop API फ़ीचर अभी बंद है (FEATURE_SHOP_API=false)।" },
      { status: 403 }
    );
  }
  const auth = await getAuthenticatedShopSession(req).catch(() => null);
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });

  let body: { url?: string; events?: string[] };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  const events = (Array.isArray(body.events) ? body.events : ["lead.created"]).filter(
    (e): e is WebhookEventType => ALLOWED_EVENTS.has(e as WebhookEventType)
  );
  if (events.length === 0) {
    return NextResponse.json({ error: "कम से कम एक इवेंट चुनें।" }, { status: 400 });
  }

  const res = await createShopWebhookRepo({
    shopId: auth.shop.id,
    url: String(body.url || ""),
    events,
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });

  return NextResponse.json(
    {
      ok: true,
      secret: res.secret, // Shown ONCE
      webhook: {
        id: res.record.id,
        url: res.record.url,
        events: res.record.events,
        active: res.record.active,
        createdAt: res.record.createdAt,
      },
    },
    { status: 201 }
  );
}

export async function DELETE(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_SHOP_API) {
    return NextResponse.json(
      { error: "Shop API फ़ीचर अभी बंद है (FEATURE_SHOP_API=false)।" },
      { status: 403 }
    );
  }
  const auth = await getAuthenticatedShopSession(req).catch(() => null);
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id") || "";
  const ok = await deleteShopWebhookRepo({ shopId: auth.shop.id, webhookId: id });
  if (!ok) {
    return NextResponse.json({ error: "वेबहुक नहीं मिला।" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
