import { NextRequest, NextResponse } from "next/server";
import { findShopById } from "@/lib/repo";
import { isSessionValidForPasswordChange, verifySessionToken } from "@/lib/security";

export async function GET(req: NextRequest) {
  const token = req.cookies.get("dy_shop_session")?.value;
  try {
    const session = verifySessionToken(token);
    if (!session || session.role !== "shopkeeper" || !session.shopId) {
      return NextResponse.json({ authenticated: false });
    }
    const shop = await findShopById(session.shopId);
    if (!shop || shop.status === "deleted" || !isSessionValidForPasswordChange(session, shop.passwordChangedAt)) {
      return NextResponse.json({ authenticated: false });
    }
    return NextResponse.json({
      authenticated: true,
      mustChangePassword: Boolean(shop.mustChangePassword),
      shop: { id: shop.id, name: shop.name, ownerName: shop.ownerName },
    });
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
}

// Login happens only at /vendor. The old shared SHOPKEEPER_PIN login is removed:
// one PIN for every shop was not safe, and it showed a confusing second login form.
export async function POST() {
  return NextResponse.json(
    { error: "दुकानदार लॉगिन अब /vendor पेज से होता है।", loginUrl: "/vendor" },
    { status: 410 }
  );
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete("dy_shop_session");
  return res;
}
