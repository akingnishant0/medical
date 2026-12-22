import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken } from "@/lib/security";
import { recordAdminAuditLogRepo } from "@/lib/repo";
import { listAllShopPlansForAdminRepo, verifyShopPlanUtrRepo } from "@/lib/repo/plans";
import { CATEGORY_LIST } from "@/config/categories";
import { getPlans } from "@/lib/plans/overrides";

function requireAdmin(req: NextRequest) {
  const session = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
  if (!session || (session.role !== "admin" && session.role !== "ops")) return null;
  return session;
}

export async function GET(req: NextRequest) {
  const session = requireAdmin(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const catalog = await Promise.all(
    CATEGORY_LIST.map(async (c) => ({
      categoryId: c.id,
      labelHi: c.labelHi,
      plans: await getPlans(c.id, { includeInactive: true }),
    }))
  );

  const queue = await listAllShopPlansForAdminRepo();

  return NextResponse.json({ catalog, queue });
}

export async function POST(req: NextRequest) {
  const session = requireAdmin(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: { planRecordId?: string; decision?: "approve" | "reject" };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  const res = await verifyShopPlanUtrRepo({
    planRecordId: String(body.planRecordId || ""),
    decision: body.decision === "reject" ? "reject" : "approve",
    adminId: session.userId,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }

  await recordAdminAuditLogRepo({
    adminId: session.userId,
    action: body.decision === "reject" ? "utr_reject" : "utr_approve",
    targetType: "shop_plan",
    targetId: res.record.id,
    meta: { shopId: res.record.shopId, planId: res.record.planId, utr: res.record.utr },
  });

  return NextResponse.json({ ok: true, record: res.record });
}
