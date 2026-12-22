import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedShopSession } from "@/lib/session";
import { getFeatureFlags } from "@/lib/features";
import {
  createShopApiKeyRepo,
  listShopApiKeysRepo,
  revokeShopApiKeyRepo,
} from "@/lib/repo/shop-api";
import type { ApiKeyScope } from "@/lib/types";

const ALLOWED_SCOPES = new Set<ApiKeyScope>([
  "leads:write",
  "leads:read",
  "bookings:read",
  "menu:read",
  "stock:read",
  "stock:write",
  "billing:read",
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

  const keys = (await listShopApiKeysRepo(auth.shop.id)).map((k) => ({
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    scopes: k.scopes,
    createdAt: k.createdAt,
    lastUsedAt: k.lastUsedAt,
    revokedAt: k.revokedAt,
  }));
  return NextResponse.json({ keys });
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

  let body: { name?: string; scopes?: string[] };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  const scopes = (Array.isArray(body.scopes) ? body.scopes : ["leads:read"]).filter((s): s is ApiKeyScope =>
    ALLOWED_SCOPES.has(s as ApiKeyScope)
  );
  if (scopes.length === 0) {
    return NextResponse.json({ error: "कम से कम एक मान्य स्कोप चुनें।" }, { status: 400 });
  }

  const { record, rawKey } = await createShopApiKeyRepo({
    shopId: auth.shop.id,
    name: String(body.name || "API Key"),
    scopes,
    createdBy: auth.shop.ownerName,
  });

  return NextResponse.json(
    {
      ok: true,
      rawKey, // Shown ONCE at creation
      key: {
        id: record.id,
        name: record.name,
        prefix: record.prefix,
        scopes: record.scopes,
        createdAt: record.createdAt,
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
  const revoked = await revokeShopApiKeyRepo({ shopId: auth.shop.id, keyId: id });
  if (!revoked) return NextResponse.json({ error: "API की नहीं मिली।" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
