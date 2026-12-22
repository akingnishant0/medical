import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { resetStoreForTests, createSeedState, getStore } from "../src/lib/store";
import { createSessionToken } from "../src/lib/security";
import { adminCan, toControlRole } from "../src/lib/admin/roles";
import { flagWarnings, listFlagsForAdmin } from "../src/lib/admin/flags";
import { maskPhone, countLeadsByCategoryAndStage } from "../src/lib/admin/stats";
import { CATEGORY_LIST, CATEGORY_REGISTRY, getCategoryConfig } from "../src/config/categories";
import { getPlansForCategory } from "../src/config/plans";
import {
  canShopSetModule,
  hubModuleIdsForCategory,
  resolveModuleState,
  MODULE_FEATURE_FLAGS,
} from "../src/lib/modules/state";
import { invalidatePlanOverrideCache, getPlans } from "../src/lib/plans/overrides";
import { submitShopPlanUtr, verifyShopPlanUtr, extendShopPlanByAdmin } from "../src/lib/plans/service";
import { GET as plansGet, POST as plansPost } from "../src/app/api/admin/controls/plans/route";
import { POST as modulesPost } from "../src/app/api/admin/controls/modules/route";
import { POST as integrationsPost, GET as integrationsGet } from "../src/app/api/admin/controls/integrations/route";
import { GET as flagsGet, POST as flagsPost } from "../src/app/api/admin/controls/flags/route";
import { GET as leadsGet } from "../src/app/api/admin/controls/leads/route";
import { POST as moderationPost, GET as moderationGet } from "../src/app/api/admin/controls/moderation/route";
import { POST as paymentsPost } from "../src/app/api/admin/controls/payments/route";
import { GET as shopModulesGet, POST as shopModulesPost } from "../src/app/api/shop/modules/route";
import { listAdminAuditLogsRepo } from "../src/lib/repo/admin";

const ownerCookie = () =>
  `dy_admin_session=${createSessionToken({ userId: "adm_owner", email: "o@x.in", name: "Owner", role: "admin" })}`;
const reviewerCookie = () =>
  `dy_admin_session=${createSessionToken({ userId: "adm_rev", email: "r@x.in", name: "Reviewer", role: "ops" })}`;
const shopCookie = (shopId: string) =>
  `dy_shop_session=${createSessionToken({ userId: shopId, email: "s@x.in", name: "Shop", role: "shopkeeper", shopId })}`;

function req(url: string, cookie: string, body?: unknown) {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("Admin controls: roles", () => {
  it("maps owner/reviewer and blocks reviewer from prices, plans, modules and integrations", () => {
    assert.equal(toControlRole("admin"), "owner");
    assert.equal(toControlRole("ops"), "reviewer");
    assert.equal(toControlRole("field_agent"), null);
    for (const cap of ["change_prices", "change_plans", "change_modules", "change_integrations", "extend_or_suspend_plan"] as const) {
      assert.equal(adminCan("reviewer", cap), false, cap);
      assert.equal(adminCan("owner", cap), true, cap);
    }
    for (const cap of ["verify_payments", "verify_documents", "moderate", "view"] as const) {
      assert.equal(adminCan("reviewer", cap), true, cap);
    }
  });

  it("reviewer gets 403 on price, module and integration changes", async () => {
    resetStoreForTests(createSeedState());
    const shopId = getStore().shops[0].id;
    const p = await plansPost(
      req("/api/admin/controls/plans", reviewerCookie(), {
        categoryId: "medical", planId: "standard", monthlyInr: 149, yearlyInr: 1490, active: true, modules: null, confirm: true,
      })
    );
    assert.equal(p.status, 403);
    const m = await modulesPost(req("/api/admin/controls/modules", reviewerCookie(), { shopId, moduleId: "billing", enabled: false, reason: "test" }));
    assert.equal(m.status, 403);
    const i = await integrationsPost(req("/api/admin/controls/integrations", reviewerCookie(), { shopId, integration: "shop_api", enabled: false, reason: "test" }));
    assert.equal(i.status, 403);
    const pay = await paymentsPost(req("/api/admin/controls/payments", reviewerCookie(), { action: "extend", shopId, days: 30, reason: "test" }));
    assert.equal(pay.status, 403);
  });
});

describe("Admin controls: plan overrides", () => {
  beforeEach(() => {
    resetStoreForTests(createSeedState());
    invalidatePlanOverrideCache();
  });

  it("defaults: clinic 199/349/549, every other category one ₹99 plan with its own modules", () => {
    assert.deepEqual(getPlansForCategory("health").map((p) => p.monthlyInr), [199, 349, 549]);
    for (const c of CATEGORY_LIST) {
      if (c.id === "health") continue;
      const [plan] = getPlansForCategory(c.id);
      assert.equal(plan.monthlyInr, 99);
      assert.deepEqual(plan.modules, c.dashboard.modules);
    }
  });

  it("override needs confirm, writes an audit row, changes the vendor price but not a period already paid", async () => {
    const state = getStore();
    const shop = state.shops.find((s) => (s.categoryId || "other") === "medical") || state.shops[0];
    const cat = shop.categoryId || "other";
    // A shop pays ₹99 before the change.
    const sub = submitShopPlanUtr(state, { shopId: shop.id, categoryId: cat, planId: "standard", period: "monthly", utr: "111122223333" });
    assert.ok(sub.ok);
    const paid = verifyShopPlanUtr(state, { planRecordId: sub.ok ? sub.record.id : "", decision: "approve", adminId: "adm" });
    assert.ok(paid.ok);

    const noConfirm = await plansPost(
      req("/api/admin/controls/plans", ownerCookie(), { categoryId: cat, planId: "standard", monthlyInr: 149, yearlyInr: 1490, active: true, modules: null })
    );
    assert.equal(noConfirm.status, 400);

    const ok = await plansPost(
      req("/api/admin/controls/plans", ownerCookie(), {
        categoryId: cat, planId: "standard", monthlyInr: 149, yearlyInr: 1490, active: true, modules: null, confirm: true,
      })
    );
    assert.equal(ok.status, 200);

    const vendorPlans = await getPlans(cat);
    assert.equal(vendorPlans[0].monthlyInr, 149);
    // Already-paid period keeps its amount.
    assert.equal(getStore().shopPlans!.find((p) => p.id === (sub.ok ? sub.record.id : ""))!.amountInr, 99);
    // New submissions use the new price.
    const sub2 = submitShopPlanUtr(getStore(), { shopId: shop.id, categoryId: cat, planId: "standard", period: "monthly", utr: "999988887777", plans: vendorPlans });
    assert.ok(sub2.ok && sub2.record.amountInr === 149);

    const logs = await listAdminAuditLogsRepo(50);
    const row = logs.find((l) => l.action === "plan_override_set");
    assert.ok(row);
    assert.equal((row!.meta.old as { monthlyInr: number }).monthlyInr, 99);
    assert.equal((row!.meta.new as { monthlyInr: number }).monthlyInr, 149);

    const g = await plansGet(req("/api/admin/controls/plans", reviewerCookie()));
    assert.equal(g.status, 200);
  });

  it("an active plan cannot have no price", async () => {
    const r = await plansPost(
      req("/api/admin/controls/plans", ownerCookie(), {
        categoryId: "health", planId: "clinic_basic", monthlyInr: null, yearlyInr: null, active: true, modules: null, confirm: true,
      })
    );
    assert.equal(r.status, 400);
  });

  it("admin extend keeps the paid amount and moves only the end date", () => {
    const state = getStore();
    const shop = state.shops[0];
    const sub = submitShopPlanUtr(state, { shopId: shop.id, categoryId: shop.categoryId || "other", planId: getPlansForCategory(shop.categoryId || "other")[0]?.id || "standard", period: "monthly", utr: "123412341234" });
    if (!sub.ok) return; // category without an active plan
    verifyShopPlanUtr(state, { planRecordId: sub.record.id, decision: "approve", adminId: "a" });
    const before = sub.record.paidUntil!;
    const ext = extendShopPlanByAdmin(state, { shopId: shop.id, days: 10, adminId: "a", reason: "दुकान बंद रही" });
    assert.ok(ext.ok);
    assert.equal(ext.ok && ext.record.amountInr, sub.record.amountInr);
    assert.ok(ext.ok && new Date(ext.record.paidUntil!).getTime() > new Date(before).getTime());
  });
});

describe("Admin controls: modules and hub", () => {
  beforeEach(() => resetStoreForTests(createSeedState()));

  it("each category's hub lists exactly its own modules (plus shared leads/API/WhatsApp)", () => {
    for (const c of CATEGORY_LIST) {
      const ids = hubModuleIdsForCategory(c);
      const own = new Set<string>(c.dashboard.modules);
      for (const id of ids) {
        assert.ok(own.has(id) || ["leads", "shop_api", "whatsapp_api"].includes(id), `${c.id}: ${id}`);
      }
      for (const id of c.dashboard.modules) if (id !== "module_hub") assert.ok(ids.includes(id), `${c.id} missing ${id}`);
      assert.ok(!ids.includes("module_hub"));
    }
  });

  it("MODULE_FEATURE_FLAGS matches the module registry", async () => {
    const { MODULE_REGISTRY } = await import("../src/modules/index");
    for (const [id, def] of Object.entries(MODULE_REGISTRY)) {
      assert.equal(MODULE_FEATURE_FLAGS[id as keyof typeof MODULE_FEATURE_FLAGS] || undefined, def.featureFlag, id);
    }
  });

  it("a module switched off by an admin cannot be switched on by the shop", async () => {
    const shop = getStore().shops.find((s) => s.status !== "deleted")!;
    const cfg = getCategoryConfig(shop.categoryId || shop.category, shop.name);
    const target = hubModuleIdsForCategory(cfg).find((m) => !["aaj", "profile", "timings", "documents", "qr_page", "plan", "settings"].includes(m))!;

    const off = await modulesPost(req("/api/admin/controls/modules", ownerCookie(), { shopId: shop.id, moduleId: target, enabled: false, reason: "शिकायत" }));
    assert.equal(off.status, 200);

    const tryOn = await shopModulesPost(req("/api/shop/modules", shopCookie(shop.id), { moduleId: target, enabled: true }));
    assert.equal(tryOn.status, 403);

    const hub = await shopModulesGet(req("/api/shop/modules", shopCookie(shop.id)));
    const data = (await hub.json()) as { modules: Array<{ moduleId: string; status: string; reason: string }> };
    const row = data.modules.find((m) => m.moduleId === target)!;
    assert.equal(row.status, "off");
    assert.equal(row.reason, "admin");

    const logs = await listAdminAuditLogsRepo(20);
    assert.ok(logs.some((l) => l.action === "module_admin_off" && (l.meta as { reason?: string }).reason === "शिकायत"));
  });

  it("shop can switch its own non-core module off and on; core modules cannot be switched off", async () => {
    const shop = getStore().shops.find((s) => s.status !== "deleted")!;
    const cfg = getCategoryConfig(shop.categoryId || shop.category, shop.name);
    assert.equal(canShopSetModule({ moduleId: "aaj", category: cfg, states: [] }).ok, false);
    assert.equal(canShopSetModule({ moduleId: "fleet", category: CATEGORY_REGISTRY.medical, states: [] }).ok, false);
    const target = hubModuleIdsForCategory(cfg).find((m) => !["aaj", "profile", "timings", "documents", "qr_page", "plan", "settings"].includes(m))!;
    const r1 = await shopModulesPost(req("/api/shop/modules", shopCookie(shop.id), { moduleId: target, enabled: false }));
    assert.equal(r1.status, 200);
    const r2 = await shopModulesPost(req("/api/shop/modules", shopCookie(shop.id), { moduleId: target, enabled: true }));
    assert.equal(r2.status, 200);
  });

  it("resolves locked by plan and off by flag", () => {
    const health = CATEGORY_REGISTRY.health;
    const locked = resolveModuleState({
      moduleId: "opd_doctors",
      category: health,
      flags: { FEATURE_PAID_PLANS: true },
      shop: { categoryId: "health", planStatus: "pending_verification" },
      states: [],
    });
    assert.equal(locked.status, "locked");
    assert.equal(locked.reason, "plan");
    const flagOff = resolveModuleState({
      moduleId: "shop_api",
      category: health,
      flags: {},
      shop: { categoryId: "health" },
      states: [],
    });
    assert.equal(flagOff.status, "off");
    assert.equal(flagOff.reason, "flag");
  });
});

describe("Admin controls: flags, privacy, moderation, integrations", () => {
  beforeEach(() => resetStoreForTests(createSeedState()));

  it("flags are read-only in admin and warn on bad combinations", async () => {
    const res = await flagsGet(req("/api/admin/controls/flags", reviewerCookie()));
    const d = (await res.json()) as { readOnly: boolean; noteHi: string };
    assert.equal(d.readOnly, true);
    assert.equal(d.noteHi, "Vercel में बदलें");
    assert.equal((await flagsPost()).status, 405);
    assert.ok(flagWarnings({ FEATURE_HEALTH_APPOINTMENTS: true, FEATURE_DOCTOR_DIRECTORY: false }).length >= 1);
    assert.equal(flagWarnings({}).length, 0);
    assert.ok(listFlagsForAdmin().every((f) => typeof f.enabled === "boolean"));
    // No admin control route writes a FEATURE_ env var.
    const dir = path.join(process.cwd(), "src/app/api/admin/controls");
    for (const f of fs.readdirSync(dir)) {
      const src = fs.readFileSync(path.join(dir, f, "route.ts"), "utf8");
      assert.ok(!/process\.env\.FEATURE_\w+\s*=/.test(src), f);
    }
  });

  it("admin pages never show lead phones, API keys or WhatsApp tokens", async () => {
    const state = getStore();
    const shop = state.shops[0];
    state.shopInquiries = [
      ...(state.shopInquiries || []),
      { id: "inq_x", shopId: shop.id, kind: "callback", contactName: "रमेश", contactPhone: "9876543210", status: "new", stage: "new", source: "page", createdAt: new Date().toISOString() } as never,
    ];
    state.shopApiKeys = [{ id: "k1", shopId: shop.id, name: "pos", prefix: "dy_live_ab", keyHash: "HASHSECRET", scopes: [], createdAt: new Date().toISOString(), lastUsedAt: null, revokedAt: null } as never];
    state.shopWhatsappConfigs = [{ shopId: shop.id, phoneNumberId: "pn", wabaId: "wb", tokenEnc: "TOKENSECRET", status: "connected", connectedAt: new Date().toISOString() }];
    state.shopBookings = [
      ...(state.shopBookings || []),
      { id: "bk1", shopId: shop.id, kind: "service", mode: "slot", contactName: "सीता", contactPhone: "9123456789", status: "requested", createdAt: new Date().toISOString() } as never,
    ];
    const leads = await (await leadsGet(req("/api/admin/controls/leads", ownerCookie()))).text();
    assert.ok(!leads.includes("9876543210") && !leads.includes("रमेश"));
    const integ = await (await integrationsGet(req("/api/admin/controls/integrations", ownerCookie()))).text();
    assert.ok(!integ.includes("HASHSECRET") && !integ.includes("TOKENSECRET") && !integ.includes("dy_live_ab"));
    assert.ok(integ.includes('"activeApiKeys":1'));
    const mod = await (await moderationGet(req("/api/admin/controls/moderation", ownerCookie()))).text();
    assert.ok(!mod.includes("9123456789") && !mod.includes("सीता"));
    assert.equal(maskPhone("9876543210"), "98******10");
    assert.deepEqual(countLeadsByCategoryAndStage([{ shopId: "a", stage: "new" }], new Map([["a", "medical"]])), [
      { categoryId: "medical", stage: "new", count: 1 },
    ]);
  });

  it("reviewer can hide a review with a reason; every change writes an audit row", async () => {
    const state = getStore();
    const shop = state.shops[0];
    state.shopReviews = [{ id: "rev1", bookingId: "bk", shopId: shop.id, rating: 1, comment: "गाली", hidden: false, createdAt: new Date().toISOString() }];
    const noReason = await moderationPost(req("/api/admin/controls/moderation", reviewerCookie(), { action: "hide_review", reviewId: "rev1" }));
    assert.equal(noReason.status, 400);
    const ok = await moderationPost(req("/api/admin/controls/moderation", reviewerCookie(), { action: "hide_review", reviewId: "rev1", reason: "गलत भाषा" }));
    assert.equal(ok.status, 200);
    assert.equal(getStore().shopReviews![0].hidden, true);
    const logs = await listAdminAuditLogsRepo(10);
    const row = logs.find((l) => l.action === "hide_review")!;
    assert.deepEqual(row.meta.old, { hidden: false });
    assert.equal((row.meta.new as { hidden: boolean }).hidden, true);
    assert.equal(row.meta.role, "reviewer");
  });

  it("owner can disable a shop's API; audit row written", async () => {
    const shop = getStore().shops[0];
    const r = await integrationsPost(req("/api/admin/controls/integrations", ownerCookie(), { shopId: shop.id, integration: "shop_api", enabled: false, reason: "दुरुपयोग" }));
    assert.equal(r.status, 200);
    const { isModuleAdminDisabledRepo } = await import("../src/lib/repo/controls");
    assert.equal(await isModuleAdminDisabledRepo(shop.id, "shop_api"), true);
    const logs = await listAdminAuditLogsRepo(10);
    assert.ok(logs.some((l) => l.action === "integration_admin_off"));
  });
});
