import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createSessionToken,
  isSessionValidForPasswordChange,
  sanitizeText,
  verifySessionToken,
} from "@/lib/security";
import { findBuyerById, updateBuyerName } from "@/lib/repo";

function getBuyerSession(req: NextRequest) {
  const session = verifySessionToken(req.cookies.get("dy_buyer_session")?.value);
  if (!session || session.role !== "buyer" || !session.buyerId) return null;
  return session;
}

export async function GET(req: NextRequest) {
  let session;
  try {
    session = getBuyerSession(req);
  } catch {
    return NextResponse.json({ authenticated: false, error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!session || !session.buyerId) return NextResponse.json({ authenticated: false });

  const buyer = await findBuyerById(session.buyerId);
  if (!buyer || !isSessionValidForPasswordChange(session, buyer.passwordChangedAt)) {
    return NextResponse.json({ authenticated: false });
  }

  return NextResponse.json({
    authenticated: true,
    mustChangePassword: Boolean(buyer.mustChangePassword),
    buyer: {
      id: buyer.id,
      name: buyer.name || session.name || "ग्राहक",
      phone: buyer.phone || session.email,
      consentAt: buyer.consentAt,
    },
  });
}

const patchSchema = z.object({
  name: z.string().min(2).max(80),
});

export async function PATCH(req: NextRequest) {
  let session;
  try {
    session = getBuyerSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!session || !session.buyerId) return NextResponse.json({ error: "ग्राहक लॉगिन ज़रूरी है।" }, { status: 401 });

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "सही नाम डालें (कम से कम 2 अक्षर)।" }, { status: 400 });
  }

  const existingBuyer = await findBuyerById(session.buyerId);
  if (!existingBuyer || !isSessionValidForPasswordChange(session, existingBuyer.passwordChangedAt)) {
    return NextResponse.json({ error: "सत्र समाप्त हो गया है, कृपया फिर से लॉगिन करें।" }, { status: 401 });
  }

  const buyer = await updateBuyerName(session.buyerId, sanitizeText(parsed.data.name, 80));
  if (!buyer) return NextResponse.json({ error: "Buyer not found" }, { status: 404 });

  const token = createSessionToken({
    userId: buyer.id,
    email: buyer.phone || session.email,
    name: buyer.name || "ग्राहक",
    role: "buyer",
    buyerId: buyer.id,
  });

  const res = NextResponse.json({ ok: true, name: buyer.name });
  res.cookies.set("dy_buyer_session", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set("dy_buyer_session", "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
