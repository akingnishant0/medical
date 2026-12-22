import { NextRequest, NextResponse } from "next/server";
import { listAdminAuditLogsRepo } from "@/lib/repo";
import { verifySessionToken } from "@/lib/security";

export async function GET(req: NextRequest) {
  let session;
  try {
    session = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!session || (session.role !== "admin" && session.role !== "ops")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const auditLogs = await listAdminAuditLogsRepo(100);
  return NextResponse.json({ auditLogs });
}
