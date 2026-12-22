import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  findBuyerByEmail,
  findShopByEmail,
  findWholesalerByEmailRepo,
  listAdminAuditLogsRepo,
  recordAdminAuditLogRepo,
  setBuyerPasswordByIdRepo,
  setShopPasswordAndEmail,
  setWholesalerPasswordRepo,
} from "@/lib/repo";
import { hashPassword, verifySessionToken } from "@/lib/security";

const resetSchema = z.object({
  targetType: z.enum(["shopkeeper", "wholesaler", "buyer"]),
  email: z.string().email().max(120),
  tempPassword: z.string().min(8).max(100).optional(),
});

function requireStrictAdmin(req: NextRequest) {
  const session = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
  if (!session) return { status: 401 as const, session: null };
  if (session.role !== "admin") return { status: 403 as const, session: null };
  return { status: 200 as const, session };
}

export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = requireStrictAdmin(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth.session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: auth.status });
  }
  const auditLogs = await listAdminAuditLogsRepo(100);
  return NextResponse.json({ auditLogs });
}

export async function POST(req: NextRequest) {
  let auth;
  try {
    auth = requireStrictAdmin(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth.session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: auth.status });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = resetSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "सही खाता प्रकार, ईमेल आईडी और कम से कम 8 अक्षर का अस्थायी पासवर्ड डालें।" },
      { status: 400 }
    );
  }

  const normEmail = parsed.data.email.trim().toLowerCase();
  const tempPassword =
    parsed.data.tempPassword?.trim() || crypto.randomBytes(8).toString("base64url").slice(0, 10);
  const newHash = hashPassword(tempPassword);

  let targetId: string | null = null;
  if (parsed.data.targetType === "shopkeeper") {
    const shop = await findShopByEmail(normEmail);
    if (shop) {
      targetId = shop.id;
      await setShopPasswordAndEmail({
        shopId: shop.id,
        passwordHash: newHash,
        mustChangePassword: true,
      });
    }
  } else if (parsed.data.targetType === "wholesaler") {
    const ws = await findWholesalerByEmailRepo(normEmail);
    if (ws) {
      targetId = ws.id;
      await setWholesalerPasswordRepo(ws.id, newHash, true);
    }
  } else {
    const buyer = await findBuyerByEmail(normEmail);
    if (buyer) {
      targetId = buyer.id;
      await setBuyerPasswordByIdRepo(buyer.id, newHash, true);
    }
  }

  if (!targetId) {
    return NextResponse.json({ error: "यह ईमेल आईडी सिस्टम में नहीं मिली।" }, { status: 404 });
  }

  const entry = await recordAdminAuditLogRepo({
    adminId: auth.session.userId,
    action: "password_reset",
    targetType: parsed.data.targetType,
    targetId,
    meta: {
      adminEmail: auth.session.email,
      adminName: auth.session.name,
      targetEmail: normEmail,
      mustChangePassword: true,
    },
  });

  if (process.env.NODE_ENV !== "test") {
    console.info("[ADMIN_PASSWORD_RESET_AUDIT]", JSON.stringify(entry));
  }

  return NextResponse.json({
    ok: true,
    tempPassword,
    mustChangePassword: true,
    auditEntry: entry,
    messageHi: "अस्थायी पासवर्ड सेट हो गया। अगली लॉगिन पर उपयोगकर्ता को नया पासवर्ड बनाना होगा।",
  });
}
