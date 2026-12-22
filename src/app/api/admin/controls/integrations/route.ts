import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminCapability, isGuardResponse, recordAdminChange } from "@/lib/admin/guard";
import { INTEGRATION_MODULES } from "@/lib/modules/state";
import { findShopById, listIntegrationStatsRepo, listShopModuleStatesRepo, listShops, setShopModuleStateRepo } from "@/lib/repo";

/** Per shop integration status. Never returns API keys, key hashes or WhatsApp tokens. */
export async function GET(req: NextRequest) {
  const admin = requireAdminCapability(req, "view");
  if (isGuardResponse(admin)) return admin;

  const [shops, states, stats] = await Promise.all([listShops(), listShopModuleStatesRepo(), listIntegrationStatsRepo()]);
  const statByShop = new Map(stats.map((s) => [s.shopId, s]));
  const rows = shops
    .filter((s) => s.status !== "deleted")
    .map((s) => {
      const st = statByShop.get(s.id);
      const off = (id: string) => states.some((x) => x.shopId === s.id && x.moduleId === id && x.setBy === "admin" && !x.enabled);
      return {
        shopId: s.id,
        shopName: s.name,
        categoryId: s.categoryId || "other",
        whatsappStatus: st?.whatsappStatus || ("not_connected" as const),
        whatsappLastInboundAt: st?.whatsappLastInboundAt || null,
        activeApiKeys: st?.activeApiKeys || 0,
        webhookFailures: st?.webhookFailures || 0,
        apiDisabledByAdmin: off("shop_api"),
        whatsappDisabledByAdmin: off("whatsapp_api"),
      };
    })
    .filter((r) => r.whatsappStatus !== "not_connected" || r.activeApiKeys > 0 || r.apiDisabledByAdmin || r.whatsappDisabledByAdmin);

  return NextResponse.json({ rows });
}

const bodySchema = z.object({
  shopId: z.string().min(1),
  integration: z.enum(INTEGRATION_MODULES),
  enabled: z.boolean(),
  reason: z.string().trim().min(3).max(300),
});

export async function POST(req: NextRequest) {
  const admin = requireAdminCapability(req, "change_integrations");
  if (isGuardResponse(admin)) return admin;
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध। कारण लिखना ज़रूरी है।" }, { status: 400 });
  }
  const shop = await findShopById(body.shopId);
  if (!shop) return NextResponse.json({ error: "दुकान नहीं मिली।" }, { status: 404 });
  const before = (await listShopModuleStatesRepo(shop.id)).find((s) => s.moduleId === body.integration) || null;
  const rec = await setShopModuleStateRepo({
    shopId: shop.id,
    moduleId: body.integration,
    enabled: body.enabled,
    setBy: "admin",
    reason: body.reason,
    changedBy: admin.session.userId,
    changedAt: new Date().toISOString(),
  });
  await recordAdminChange({
    admin,
    action: body.enabled ? "integration_admin_on" : "integration_admin_off",
    targetType: "shop_integration",
    targetId: `${shop.id}:${body.integration}`,
    oldValue: before ? { enabled: before.enabled, setBy: before.setBy } : null,
    newValue: { enabled: rec.enabled, setBy: rec.setBy },
    reason: body.reason,
  });
  return NextResponse.json({ ok: true });
}
