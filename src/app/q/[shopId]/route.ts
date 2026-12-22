import { NextRequest, NextResponse } from "next/server";
import { getShopRedirectTarget } from "@/lib/store";
import { findShopBySlugOrId } from "@/lib/repo";
import type { DatabaseState } from "@/lib/types";

/**
 * Permanent QR redirect endpoint (/q/<shopId>).
 * Printed QRs always point here so changing a shop's custom domain or slug
 * never breaks previously printed posters.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ shopId: string }> }
) {
  const { shopId } = await context.params;
  // Read through the repo (Supabase on live). The JSON file store has no live shops,
  // which sent every printed QR to /shops.
  const shop = await findShopBySlugOrId(shopId).catch(() => null);
  if (!shop || shop.status === "deleted") {
    return NextResponse.redirect(new URL("/shops", req.url), 302);
  }
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  const target = getShopRedirectTarget({ shops: [shop] } as unknown as DatabaseState, shop, baseUrl);
  return NextResponse.redirect(target, 307);
}
