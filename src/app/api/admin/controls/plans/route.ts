import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { CATEGORY_LIST, CATEGORY_REGISTRY, type CategoryId, type ModuleId } from "@/config/categories";
import { getPlansForCategory } from "@/config/plans";
import { requireAdminCapability, isGuardResponse, recordAdminChange } from "@/lib/admin/guard";
import { hubModuleIdsForCategory } from "@/lib/modules/state";
import { getPlanOverrides, invalidatePlanOverrideCache } from "@/lib/plans/overrides";
import { upsertPlanOverrideRepo } from "@/lib/repo";
import type { PlanOverrideRecord } from "@/lib/types";

export async function GET(req: NextRequest) {
  const admin = requireAdminCapability(req, "view");
  if (isGuardResponse(admin)) return admin;
  const overrides = await getPlanOverrides(0);
  return NextResponse.json({
    customerChargeInr: 0,
    catalog: CATEGORY_LIST.map((c) => ({
      categoryId: c.id,
      labelHi: c.labelHi,
      emoji: c.emoji,
      availableModules: hubModuleIdsForCategory(c),
      plans: getPlansForCategory(c.id, { includeInactive: true }).map((def) => {
        const eff = getPlansForCategory(c.id, { includeInactive: true, overrides }).find((p) => p.id === def.id)!;
        const ov = overrides.find((o) => o.categoryId === c.id && o.planId === def.id) || null;
        return { default: def, effective: eff, override: ov };
      }),
    })),
  });
}

const overrideSchema = z.object({
  categoryId: z.string().min(1),
  planId: z.string().min(1),
  monthlyInr: z.number().int().min(0).max(100000).nullable(),
  yearlyInr: z.number().int().min(0).max(1000000).nullable(),
  active: z.boolean(),
  modules: z.array(z.string()).max(60).nullable(),
  /** The UI shows old -> new and sends confirm: true only after the owner agrees. */
  confirm: z.literal(true),
});

export async function POST(req: NextRequest) {
  const admin = requireAdminCapability(req, "change_prices");
  if (isGuardResponse(admin)) return admin;

  let body: z.infer<typeof overrideSchema>;
  try {
    body = overrideSchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      { error: "अमान्य अनुरोध। पुष्टि (confirm) ज़रूरी है।" },
      { status: 400 }
    );
  }

  const cfg = CATEGORY_REGISTRY[body.categoryId as CategoryId];
  if (!cfg) return NextResponse.json({ error: "कैटेगरी नहीं मिली।" }, { status: 400 });
  const defaults = getPlansForCategory(cfg.id, { includeInactive: true });
  const def = defaults.find((p) => p.id === body.planId);
  if (!def) return NextResponse.json({ error: "प्लान नहीं मिला।" }, { status: 400 });

  if (body.active && body.monthlyInr === null) {
    return NextResponse.json(
      { error: "बिना दाम के प्लान चालू नहीं हो सकता। पहले मासिक दाम डालें।" },
      { status: 400 }
    );
  }
  const allowed = new Set<ModuleId>(hubModuleIdsForCategory(cfg));
  if (body.modules && body.modules.some((m) => !allowed.has(m as ModuleId))) {
    return NextResponse.json({ error: "कुछ मॉड्यूल इस कैटेगरी के नहीं हैं।" }, { status: 400 });
  }

  const overrides = await getPlanOverrides(0);
  const before = getPlansForCategory(cfg.id, { includeInactive: true, overrides }).find((p) => p.id === def.id)!;

  const rec: PlanOverrideRecord = {
    categoryId: cfg.id,
    planId: def.id,
    monthlyInr: body.monthlyInr,
    yearlyInr: body.yearlyInr,
    active: body.active,
    modules: body.modules,
    updatedBy: admin.session.userId,
    updatedAt: new Date().toISOString(),
  };
  await upsertPlanOverrideRepo(rec);
  invalidatePlanOverrideCache();

  await recordAdminChange({
    admin,
    action: "plan_override_set",
    targetType: "plan",
    targetId: `${cfg.id}:${def.id}`,
    oldValue: { monthlyInr: before.monthlyInr, yearlyInr: before.yearlyInr, active: before.active, modules: before.modules },
    newValue: { monthlyInr: rec.monthlyInr, yearlyInr: rec.yearlyInr, active: rec.active, modules: rec.modules ?? def.modules },
  });

  return NextResponse.json({
    ok: true,
    override: rec,
    noteHi: "नया दाम सिर्फ़ आगे के भुगतान पर लागू होगा; जो अवधि पहले से भरी है वह वैसी ही रहेगी।",
  });
}
