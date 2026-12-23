import { NextRequest, NextResponse } from "next/server";
import { getDataBackend } from "@/db";
import { findShopById, listCatalogItems, listShopStock } from "@/lib/repo";
import { getStore } from "@/lib/store";
import { isOpenNow } from "@/lib/geo";
import { evaluateShopVisibility } from "@/lib/compliance";
import { formatRelativeTime } from "@/lib/search";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const shop = await findShopById(id);
  const isVisible =
    shop &&
    (evaluateShopVisibility(shop).publiclyVisible ||
      (shop.source === "osm" && shop.status === "unclaimed"));
  if (!shop || shop.status === "deleted" || !isVisible) {
    return NextResponse.json({ error: "Shop not found" }, { status: 404 });
  }

  const [stockRows, catalogItems] = await Promise.all([
    listShopStock(shop.id),
    listCatalogItems(),
  ]);

  const nowMs = Date.now();
  const h48 = 48 * 60 * 60 * 1000;

  // Privacy: never expose bills, sales, exact stock counts, or khata to public
  const availableItems = stockRows
    .filter((st) => st.quantity === null || st.quantity > 0)
    .map((st) => {
      const cat = catalogItems.find((c) => c.id === st.catalogItemId);
      if (!cat) return null;
      const rel = formatRelativeTime(st.updatedAt);
      return {
        catalogItemId: cat.id,
        nameHi: cat.nameHi,
        nameEn: cat.nameEn,
        size: `${cat.sizeValue} ${cat.sizeUnit}`,
        category: cat.category,
        price: st.price,
        mrp: cat.mrp ?? st.price ?? 0,
        maybeAvailable: nowMs - new Date(st.updatedAt).getTime() > h48,
        lastUpdatedHi: rel.hi,
        lastUpdatedEn: rel.en,
      };
    })
    .filter(Boolean);

  const isSupa = getDataBackend() === "supabase";
  const coupons = isSupa
    ? []
    : getStore().coupons.filter(
        (c) => c.active && (c.shopId === shop.id || c.shopId === null)
      );

  const claimed = Boolean(shop.email || shop.passwordHash);

  return NextResponse.json({
    shop: {
      id: shop.id,
      slug: shop.slug || shop.id,
      name: shop.name,
      category: shop.category,
      address: shop.address,
      area: shop.area,
      pincode: shop.pincode,
      phone: claimed ? shop.phone : "",
      location: shop.location,
      openingHours: shop.openingHours,
      openNow: isOpenNow(shop.openingHours),
      homeDelivery: shop.homeDelivery,
      deliveryRadiusKm: shop.deliveryRadiusKm,
      updatedAt: shop.updatedAt,
      claimed,
      verified: claimed && shop.planStatus === "active",
    },
    availableItems,
    coupons,
  });
}
