import { NextRequest, NextResponse } from "next/server";
import { findBuyerById, findShopById, findWholesalerByIdRepo } from "@/lib/repo";
import { isSessionValidForPasswordChange, verifySessionToken } from "@/lib/security";

export async function GET(req: NextRequest) {
  const path = req.nextUrl.searchParams.get("path") || "";

  try {
    const adminTok = req.cookies.get("dy_admin_session")?.value;
    const adminSess = verifySessionToken(adminTok);
    const isAdminSess =
      adminSess &&
      adminSess.role !== "shopkeeper" &&
      adminSess.role !== "wholesaler" &&
      adminSess.role !== "buyer";

    if (path.startsWith("/admin") && isAdminSess) {
      return NextResponse.json({
        role: "admin",
        name: adminSess.name || "Admin",
        shopSlug: null,
      });
    }

    const shopTok = req.cookies.get("dy_shop_session")?.value;
    const shopSess = verifySessionToken(shopTok);
    if (shopSess && shopSess.role === "shopkeeper" && shopSess.shopId) {
      const shop = await findShopById(shopSess.shopId).catch(() => null);
      if (shop && isSessionValidForPasswordChange(shopSess, shop.passwordChangedAt)) {
        return NextResponse.json({
          role: "shopkeeper",
          name: shop.name || shopSess.name || "दुकानदार",
          shopSlug: shop.slug || shopSess.shopId,
        });
      }
    }

    const wsTok = req.cookies.get("dy_wholesaler_session")?.value;
    const wsSess = verifySessionToken(wsTok);
    if (wsSess && wsSess.role === "wholesaler" && wsSess.wholesalerId) {
      const ws = await findWholesalerByIdRepo(wsSess.wholesalerId).catch(() => null);
      if (ws && isSessionValidForPasswordChange(wsSess, ws.passwordChangedAt)) {
        return NextResponse.json({
          role: "wholesaler",
          name: ws.name || wsSess.name || "होलसेलर",
          shopSlug: null,
          userId: ws.id,
        });
      }
    }

    const buyerTok = req.cookies.get("dy_buyer_session")?.value;
    const buyerSess = verifySessionToken(buyerTok);
    if (buyerSess && buyerSess.role === "buyer" && buyerSess.buyerId) {
      const buyer = await findBuyerById(buyerSess.buyerId).catch(() => null);
      if (buyer && isSessionValidForPasswordChange(buyerSess, buyer.passwordChangedAt)) {
        return NextResponse.json({
          role: "buyer",
          name: buyer.name || buyerSess.name || "ग्राहक",
          shopSlug: null,
        });
      }
    }

    if (isAdminSess) {
      return NextResponse.json({
        role: "admin",
        name: adminSess.name || "Admin",
        shopSlug: null,
      });
    }
  } catch {
    // Fail safe to unauthenticated display if secret is missing
  }

  return NextResponse.json({ role: null, name: null, shopSlug: null });
}
