import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { resetStoreForTests } from "../src/lib/store";
import { createSessionToken, isPrivateOrLoopbackHost, requireAdminSession } from "../src/lib/security";
import { GET as overviewGet } from "../src/app/api/admin/overview/route";
import { POST as adminShopsPost } from "../src/app/api/admin/shops/route";
import { POST as adminRatesPost } from "../src/app/api/admin/rates/route";
import { POST as privacyPost } from "../src/app/api/privacy/route";
import { GET as simGet, POST as simPost } from "../src/app/api/whatsapp/simulate/route";
import { GET as shopByIdGet } from "../src/app/api/shops/[id]/route";
import { GET as supportGet, POST as supportPost, PATCH as supportPatch } from "../src/app/api/support/route";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import { buildBreadcrumbSchema, buildOrganizationSchema, buildWebSiteSchema } from "../src/lib/seo/schema";
import { resetAnalyticsDedupe, sanitizeAnalyticsParams, trackEvent } from "../src/lib/analytics";

describe("Security Hardening, Support & SEO", () => {
  beforeEach(() => {
    resetStoreForTests();
  });

  it("blocks non-admin session cookies from admin routes (privilege escalation guard)", async () => {
    const shopCookie = `dy_admin_session=${createSessionToken({
      userId: "shop_medcare",
      email: "shop@example.com",
      name: "Shop",
      role: "shopkeeper",
      shopId: "shop_medcare",
    })}`;
    const buyerCookie = `dy_admin_session=${createSessionToken({
      userId: "buyer_1",
      email: "b@example.com",
      name: "Buyer",
      role: "buyer",
      buyerId: "buyer_1",
    })}`;

    assert.equal(requireAdminSession(undefined), null);
    assert.equal(
      (await overviewGet(new NextRequest("http://localhost/api/admin/overview", { headers: { cookie: shopCookie } }))).status,
      401
    );
    assert.equal(
      (await adminShopsPost(new NextRequest("http://localhost/api/admin/shops", { method: "POST", headers: { cookie: buyerCookie }, body: "{}" }))).status,
      401
    );
    assert.equal(
      (await adminRatesPost(new NextRequest("http://localhost/api/admin/rates", { method: "POST", headers: { cookie: shopCookie }, body: "{}" }))).status,
      401
    );
  });

  it("requires authenticated ownership for DPDP data deletion", async () => {
    const unauth = await privacyPost(
      new NextRequest("http://localhost/api/privacy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", userType: "shopkeeper", identifier: "shop_medcare" }),
      })
    );
    assert.equal(unauth.status, 401);
  });

  it("requires admin session on WhatsApp simulator", async () => {
    assert.equal((await simGet(new NextRequest("http://localhost/api/whatsapp/simulate"))).status, 401);
    assert.equal(
      (await simPost(new NextRequest("http://localhost/api/whatsapp/simulate", { method: "POST", body: "{}" }))).status,
      401
    );
  });

  it("blocks private/loopback hosts for SSRF protection", () => {
    assert.equal(isPrivateOrLoopbackHost("localhost"), true);
    assert.equal(isPrivateOrLoopbackHost("127.0.0.1"), true);
    assert.equal(isPrivateOrLoopbackHost("169.254.169.254"), true);
    assert.equal(isPrivateOrLoopbackHost("10.0.0.1"), true);
    assert.equal(isPrivateOrLoopbackHost("192.168.1.5"), true);
    assert.equal(isPrivateOrLoopbackHost("webhook.medilist.in"), false);
  });

  it("hides non-visible onboarding shops from /api/shops/[id]", async () => {
    const state = resetStoreForTests();
    state.shops.push({
      ...state.shops[0],
      id: "shop_pending_test",
      slug: "pending-test",
      status: "onboarding",
      planStatus: "pending_verification",
    });
    const res = await shopByIdGet(new NextRequest("http://localhost/api/shops/shop_pending_test"), {
      params: Promise.resolve({ id: "shop_pending_test" }),
    });
    assert.equal(res.status, 404);
  });

  it("creates, lists, and resolves support tickets via /api/support", async () => {
    const createRes = await supportPost(
      new NextRequest("http://localhost/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Rajesh Kumar",
          phone: "9897012345",
          role: "Medical Store",
          topic: "Marg ERP",
          message: "Need help connecting Marg ERP stock sync.",
        }),
      })
    );
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { ok: boolean; ticketId: string };
    assert.equal(created.ok, true);

    // Unauthenticated GET blocked
    assert.equal((await supportGet(new NextRequest("http://localhost/api/support"))).status, 401);

    const adminCookie = `dy_admin_session=${createSessionToken({
      userId: "adm_1",
      email: "admin@medilist.in",
      name: "Admin",
      role: "admin",
    })}`;
    const listRes = await supportGet(
      new NextRequest("http://localhost/api/support", { headers: { cookie: adminCookie } })
    );
    assert.equal(listRes.status, 200);
    const list = (await listRes.json()) as { tickets: Array<{ id: string; status: string }> };
    assert.ok(list.tickets.some((t) => t.id === created.ticketId));

    const patchRes = await supportPatch(
      new NextRequest("http://localhost/api/support", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({ id: created.ticketId, status: "completed" }),
      })
    );
    assert.equal(patchRes.status, 200);
  });

  it("generates valid robots.txt, dynamic sitemap, and JSON-LD schemas", async () => {
    const r = robots();
    assert.ok(String(r.sitemap).endsWith("/sitemap.xml"));

    const s = await sitemap();
    assert.ok(s.some((entry) => entry.url.endsWith("/medical-store/lucknow")));
    assert.ok(s.some((entry) => entry.url.endsWith("/hospital/sambhal")));

    const org = buildOrganizationSchema();
    assert.equal(org["@type"], "MedicalOrganization");
    const web = buildWebSiteSchema();
    assert.equal(web["@type"], "WebSite");
    const bc = buildBreadcrumbSchema([{ name: "Home", url: "/" }]);
    assert.equal(bc["@type"], "BreadcrumbList");
  });

  it("enforces analytics consent, deduplicates rapid identical events, and strips PII/medical fields", () => {
    const clean = sanitizeAnalyticsParams({
      category: "medical",
      radius_km: "10",
      result_count: 5,
      // PII & medical fields that must never be forwarded
      phone: "9876543210",
      email: "patient@example.com",
      rawList: "Paracetamol 500mg",
      medicine: "Azithromycin",
      lat: 28.58,
      lng: 78.57,
    } as Record<string, string | number | boolean>);
    assert.deepEqual(clean, { category: "medical", radius_km: "10", result_count: 5 });

    const origWindow = (globalThis as { window?: unknown }).window;
    const calls: unknown[] = [];
    let consented = false;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => (k === "medical_app_consent_at" && consented ? "2026-12-23T00:00:00Z" : null),
      },
      gtag: (...args: unknown[]) => calls.push(args),
    };
    try {
      resetAnalyticsDedupe();
      // Before consent: must NOT fire
      assert.equal(trackEvent("search_performed", { radius_km: "10", result_count: 3 }), false);
      assert.equal(calls.length, 0);

      // After consent: fires once, rapid duplicate is suppressed
      consented = true;
      assert.equal(trackEvent("search_performed", { radius_km: "10", result_count: 3 }), true);
      assert.equal(trackEvent("search_performed", { radius_km: "10", result_count: 3 }), false);
      assert.equal(calls.length, 1);

      // Distinct params still fire
      assert.equal(trackEvent("search_performed", { radius_km: "25", result_count: 7 }), true);
      assert.equal(calls.length, 2);
    } finally {
      if (origWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = origWindow;
      }
    }
  });
});
