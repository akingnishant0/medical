import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCategoryConfig, type ModuleId } from "@/config/categories";
import { requireAdminCapability, isGuardResponse, recordAdminChange } from "@/lib/admin/guard";
import { resolveShopModules } from "@/lib/modules/resolve";
import { hubModuleIdsForCategory } from "@/lib/modules/state";
import { findShopById, listShopModuleStatesRepo, setShopModuleStateRepo } from "@/lib/repo";

export async function GET(req: NextRequest) {
  const admin = requireAdminCapability(req, "view");
  if (isGuardResponse(admin)) return admin;
  const shopId = new URL(req.url).searchParams.get("shopId") || "";
  const shop = await findShopById(shopId);
  if (!shop) return NextResponse.json({ error: "दुकान नहीं मिली।" }, { status: 404 });
  const resolved = await resolveShopModules(shop);
  return NextResponse.json({ shopId: shop.id, shopName: shop.name, ...resolved });
}

const bodySchema = z.object({
  shopId: z.string().min(1),
  moduleId: z.string().min(1),
  /** false = admin switches it off (abuse or complaint); true = lifts the admin switch-off. */
  enabled: z.boolean(),
  reason: z.string().trim().min(3).max(300),
});

export async function POST(req: NextRequest) {
  const admin = requireAdminCapability(req, "change_modules");
  if (isGuardResponse(admin)) return admin;

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध। कारण लिखना ज़रूरी है।" }, { status: 400 });
  }
  const shop = await findShopById(body.shopId);
  if (!shop) return NextResponse.json({ error: "दुकान नहीं मिली।" }, { status: 404 });
  const category = getCategoryConfig(shop.categoryId || shop.category, shop.name);
  if (!hubModuleIdsForCategory(category).includes(body.moduleId as ModuleId)) {
    return NextResponse.json({ error: "यह मॉड्यूल इस दुकान की कैटेगरी में नहीं है।" }, { status: 400 });
  }

  const before = (await listShopModuleStatesRepo(shop.id)).find((s) => s.moduleId === body.moduleId) || null;
  const rec = await setShopModuleStateRepo({
    shopId: shop.id,
    moduleId: body.moduleId,
    enabled: body.enabled,
    setBy: "admin",
    reason: body.reason,
    changedBy: admin.session.userId,
    changedAt: new Date().toISOString(),
  });
  await recordAdminChange({
    admin,
    action: body.enabled ? "module_admin_on" : "module_admin_off",
    targetType: "shop_module",
    targetId: `${shop.id}:${body.moduleId}`,
    oldValue: before ? { enabled: before.enabled, setBy: before.setBy } : null,
    newValue: { enabled: rec.enabled, setBy: rec.setBy },
    reason: body.reason,
  });
  return NextResponse.json({ ok: true, state: rec });
}
