import { NextRequest, NextResponse } from "next/server";
import { requireAdminCapability, isGuardResponse } from "@/lib/admin/guard";
import { countLeadsByCategoryAndStage } from "@/lib/admin/stats";
import { listLeadCountRowsRepo, listShops } from "@/lib/repo";

/** Counts per category and stage only. No lead names or phones. */
export async function GET(req: NextRequest) {
  const admin = requireAdminCapability(req, "view");
  if (isGuardResponse(admin)) return admin;
  const [shops, rows] = await Promise.all([listShops(), listLeadCountRowsRepo()]);
  const cat = new Map(shops.map((s) => [s.id, s.categoryId || "other"]));
  return NextResponse.json({ total: rows.length, cells: countLeadsByCategoryAndStage(rows, cat) });
}
