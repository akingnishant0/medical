import { NextRequest, NextResponse } from "next/server";
import { isModuleAdminDisabledRepo } from "@/lib/repo/controls";
import { getFeatureFlags } from "@/lib/features";
import { listShopBookingsRepo } from "@/lib/repo/bookings";
import { authenticateShopApiKeyRepo } from "@/lib/repo/shop-api";

export async function GET(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_SHOP_API) {
    return NextResponse.json({ error: "Shop API disabled" }, { status: 403 });
  }
  const auth = await authenticateShopApiKeyRepo(req.headers.get("x-api-key"), "bookings:read");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (await isModuleAdminDisabledRepo(auth.record.shopId, "shop_api")) {
    return NextResponse.json({ error: "Shop API disabled by admin for this shop" }, { status: 403 });
  }

  const bookings = await listShopBookingsRepo(auth.record.shopId);
  return NextResponse.json({ bookings });
}
