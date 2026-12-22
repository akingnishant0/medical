import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCategoryConfig, type ModuleId } from "@/config/categories";
import { getAuthenticatedShopSession } from "@/lib/session";
import { resolveShopModules } from "@/lib/modules/resolve";
import { canShopSetModule } from "@/lib/modules/state";
import { listShopModuleStatesRepo, setShopModuleStateRepo } from "@/lib/repo";

/** The shop's 'मॉड्यूल और सेटिंग' hub: its own category's modules and their status. */
export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  return NextResponse.json(await resolveShopModules(auth.shop));
}

const bodySchema = z.object({ moduleId: z.string().min(1), enabled: z.boolean() });

export async function POST(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }
  const category = getCategoryConfig(auth.shop.categoryId || auth.shop.category, auth.shop.name);
  const states = await listShopModuleStatesRepo(auth.shop.id);
  const check = canShopSetModule({ moduleId: body.moduleId as ModuleId, category, states });
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });

  await setShopModuleStateRepo({
    shopId: auth.shop.id,
    moduleId: body.moduleId,
    enabled: body.enabled,
    setBy: "shop",
    reason: null,
    changedBy: auth.session.userId,
    changedAt: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true, ...(await resolveShopModules(auth.shop)) });
}
