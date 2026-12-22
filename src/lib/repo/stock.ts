import { eq, and } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { shopStock } from "@/db/schema";
import { getStore, saveStore, upsertShopStock } from "@/lib/store";
import type { ShopStock } from "@/lib/types";

export async function listShopStock(shopId?: string): Promise<ShopStock[]> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const rows = shopId
      ? await db.select().from(shopStock).where(eq(shopStock.shopId, shopId))
      : await db.select().from(shopStock);
    return rows.map((r) => ({
      id: r.id,
      shopId: r.shopId,
      catalogItemId: r.catalogItemId,
      quantity: r.quantity,
      price: r.price !== null ? Number(r.price) : null,
      updatedAt: r.updatedAt.toISOString(),
      source: r.source as ShopStock["source"],
    }));
  }
  const all = getStore().shopStock;
  return shopId ? all.filter((s) => s.shopId === shopId) : all;
}

export async function upsertShopStockRepo(params: {
  shopId: string;
  catalogItemId: string;
  quantity: number | null;
  price?: number | null;
  source?: ShopStock["source"];
}): Promise<ShopStock> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const existing = await db
      .select()
      .from(shopStock)
      .where(
        and(
          eq(shopStock.shopId, params.shopId),
          eq(shopStock.catalogItemId, params.catalogItemId)
        )
      )
      .limit(1);

    if (existing[0]) {
      const [updated] = await db
        .update(shopStock)
        .set({
          quantity: params.quantity,
          price: params.price !== undefined ? (params.price !== null ? String(params.price) : null) : existing[0].price,
          source: params.source || existing[0].source,
          updatedAt: new Date(),
        })
        .where(eq(shopStock.id, existing[0].id))
        .returning();
      return {
        id: updated.id,
        shopId: updated.shopId,
        catalogItemId: updated.catalogItemId,
        quantity: updated.quantity,
        price: updated.price !== null ? Number(updated.price) : null,
        updatedAt: updated.updatedAt.toISOString(),
        source: updated.source as ShopStock["source"],
      };
    }

    const [inserted] = await db
      .insert(shopStock)
      .values({
        shopId: params.shopId,
        catalogItemId: params.catalogItemId,
        quantity: params.quantity,
        price: params.price !== undefined && params.price !== null ? String(params.price) : null,
        source: params.source || "voice",
      })
      .returning();
    return {
      id: inserted.id,
      shopId: inserted.shopId,
      catalogItemId: inserted.catalogItemId,
      quantity: inserted.quantity,
      price: inserted.price !== null ? Number(inserted.price) : null,
      updatedAt: inserted.updatedAt.toISOString(),
      source: inserted.source as ShopStock["source"],
    };
  }

  const state = getStore();
  const row = upsertShopStock(
    state,
    params.shopId,
    params.catalogItemId,
    params.quantity,
    params.source || "voice",
    params.price
  );
  saveStore(state);
  return row;
}
