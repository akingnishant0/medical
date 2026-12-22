import { NextRequest, NextResponse } from "next/server";
import { findWholesalerByIdRepo } from "@/lib/repo";
import { isSessionValidForPasswordChange, verifySessionToken } from "@/lib/security";

export async function GET(req: NextRequest) {
  const token = req.cookies.get("dy_wholesaler_session")?.value;
  try {
    const session = verifySessionToken(token);
    if (!session || session.role !== "wholesaler" || !session.wholesalerId) {
      return NextResponse.json({ authenticated: false });
    }
    const ws = await findWholesalerByIdRepo(session.wholesalerId);
    if (!ws || !isSessionValidForPasswordChange(session, ws.passwordChangedAt)) {
      return NextResponse.json({ authenticated: false });
    }
    return NextResponse.json({
      authenticated: true,
      mustChangePassword: Boolean(ws.mustChangePassword),
      wholesaler: { id: ws.id, name: ws.name, area: ws.area, phone: ws.phone },
    });
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
}

// Login happens only at /vendor (mobile + OTP, or email + password). The old shared
// WHOLESALER_PIN login is removed: one PIN for every wholesaler was not safe.
export async function POST() {
  return NextResponse.json(
    { error: "होलसेलर लॉगिन अब /vendor पेज से होता है।", loginUrl: "/vendor" },
    { status: 410 }
  );
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set("dy_wholesaler_session", "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
