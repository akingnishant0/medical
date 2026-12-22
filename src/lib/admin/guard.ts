import { NextResponse, type NextRequest } from "next/server";
import { verifySessionToken, type SessionPayload } from "@/lib/security";
import { recordAdminAuditLogRepo } from "@/lib/repo/admin";
import { adminCan, toControlRole, type AdminCapability, type ControlRole } from "./roles";

export interface AdminControlSession {
  session: SessionPayload;
  role: ControlRole;
}

/**
 * Reads the admin session cookie and checks the capability.
 * Returns the session, or a ready 401/403 response.
 */
export function requireAdminCapability(
  req: NextRequest,
  cap: AdminCapability
): AdminControlSession | NextResponse {
  let session: SessionPayload | null = null;
  try {
    session = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!session) return NextResponse.json({ error: "एडमिन लॉगिन ज़रूरी है।" }, { status: 401 });
  const role = toControlRole(session.role);
  if (!role) return NextResponse.json({ error: "इस खाते को कंट्रोल पैनल की अनुमति नहीं है।" }, { status: 403 });
  if (!adminCan(session.role, cap)) {
    return NextResponse.json(
      { error: "यह बदलाव सिर्फ़ मालिक (owner) कर सकते हैं।" },
      { status: 403 }
    );
  }
  return { session, role };
}

export function isGuardResponse(v: AdminControlSession | NextResponse): v is NextResponse {
  return v instanceof NextResponse;
}

/** Every admin change goes through here: who, what, old value, new value, when. */
export async function recordAdminChange(params: {
  admin: AdminControlSession;
  action: string;
  targetType: string;
  targetId: string;
  oldValue: unknown;
  newValue: unknown;
  reason?: string | null;
}) {
  return recordAdminAuditLogRepo({
    adminId: params.admin.session.userId,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    meta: {
      adminName: params.admin.session.name,
      role: params.admin.role,
      old: params.oldValue ?? null,
      new: params.newValue ?? null,
      reason: params.reason ?? null,
    },
  });
}
