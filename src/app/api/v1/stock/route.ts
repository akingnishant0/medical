import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { shopStock } from "@/db/schema";
import { isModuleAdminDisabledRepo } from "@/lib/repo/controls";
import { listCatalogItems, upsertShopStockRepo } from "@/lib/repo";
import { getFeatureFlags } from "@/lib/features";
import { getStore } from "@/lib/store";
import { authenticateShopApiKeyRepo } from "@/lib/repo/shop-api";

export async function GET(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_SHOP_API) {
    return NextResponse.json({ error: "Shop API disabled" }, { status: 403 });
  }
  const auth = await authenticateShopApiKeyRepo(req.headers.get("x-api-key"), "stock:read");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (await isModuleAdminDisabledRepo(auth.record.shopId, "shop_api")) {
    return NextResponse.json({ error: "Shop API disabled by admin for this shop" }, { status: 403 });
  }

  if (getDataBackend() === "json") {
    const stock = (getStore().shopStock || []).filter((s) => s.shopId === auth.record.shopId);
    return NextResponse.json({ stock });
  }

  const stock = await getDb()
    .select()
    .from(shopStock)
    .where(eq(shopStock.shopId, auth.record.shopId));
  return NextResponse.json({ stock });
}

export async function POST(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_SHOP_API) {
    return NextResponse.json({ error: "Shop API disabled" }, { status: 403 });
  }
  const auth = await authenticateShopApiKeyRepo(req.headers.get("x-api-key"), "stock:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (await isModuleAdminDisabledRepo(auth.record.shopId, "shop_api")) {
    return NextResponse.json({ error: "Shop API disabled by admin for this shop" }, { status: 403 });
  }

  let body: {
    items?: Array<{ itemName?: string; barcode?: string; qty?: number; rate?: number }>;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const rows = Array.isArray(body.items) ? body.items.slice(0, 200) : [];
  if (rows.length === 0) {
    return NextResponse.json({ error: "items array required" }, { status: 400 });
  }

  const catalog = await listCatalogItems();
  let synced = 0;
  const unmatched: string[] = [];

  for (const row of rows) {
    const name = String(row.itemName || "").trim().toLowerCase();
    const barcode = String(row.barcode || "").trim();
    const match = catalog.find(
      (c) =>
        (barcode && c.barcode === barcode) ||
        (name &&
          (c.nameHi.toLowerCase() === name ||
            c.nameEn.toLowerCase() === name ||
            c.aliases.some((a) => a.toLowerCase() === name)))
    );
    if (!match) {
      if (row.itemName) unmatched.push(row.itemName);
      continue;
    }
    await upsertShopStockRepo({
      shopId: auth.record.shopId,
      catalogItemId: match.id,
      quantity: typeof row.qty === "number" ? Math.max(0, Math.floor(row.qty)) : null,
      price: typeof row.rate === "number" && row.rate >= 0 ? row.rate : null,
      source: "admin",
    });
    synced += 1;
  }

  return NextResponse.json({ ok: true, synced, unmatched });
}
