import type { NextRequest } from "next/server";
import { findBuyerById } from "./repo/buyers";
import { findShopById } from "./repo/shops";
import { findWholesalerByIdRepo } from "./repo/wholesale";
import {
  isSessionValidForPasswordChange,
  verifySessionToken,
  type SessionPayload,
} from "./security";
import type { Buyer, Shop, Wholesaler } from "./types";

export interface AuthenticatedShop {
  session: SessionPayload;
  shop: Shop;
}

export interface AuthenticatedBuyer {
  session: SessionPayload;
  buyer: Buyer;
}

export interface AuthenticatedWholesaler {
  session: SessionPayload;
  wholesaler: Wholesaler;
}

export async function getAuthenticatedShopSession(
  req: NextRequest
): Promise<AuthenticatedShop | null> {
  const token = req.cookies.get("dy_shop_session")?.value;
  const session = verifySessionToken(token);
  if (!session || session.role !== "shopkeeper" || !session.shopId) {
    return null;
  }
  const shop = await findShopById(session.shopId);
  if (!shop || shop.status === "deleted") return null;
  if (!isSessionValidForPasswordChange(session, shop.passwordChangedAt)) {
    return null;
  }
  return { session, shop };
}

export async function getAuthenticatedBuyerSession(
  req: NextRequest
): Promise<AuthenticatedBuyer | null> {
  const token = req.cookies.get("dy_buyer_session")?.value;
  const session = verifySessionToken(token);
  const buyerId = session?.buyerId || session?.userId;
  if (!session || session.role !== "buyer" || !buyerId) {
    return null;
  }
  const buyer = await findBuyerById(buyerId);
  if (!buyer) return null;
  if (!isSessionValidForPasswordChange(session, buyer.passwordChangedAt)) {
    return null;
  }
  return { session, buyer };
}

export async function getAuthenticatedWholesalerSession(
  req: NextRequest
): Promise<AuthenticatedWholesaler | null> {
  const token = req.cookies.get("dy_wholesaler_session")?.value;
  const session = verifySessionToken(token);
  if (!session || session.role !== "wholesaler" || !session.wholesalerId) {
    return null;
  }
  const wholesaler = await findWholesalerByIdRepo(session.wholesalerId);
  if (!wholesaler) return null;
  if (!isSessionValidForPasswordChange(session, wholesaler.passwordChangedAt)) {
    return null;
  }
  return { session, wholesaler };
}
