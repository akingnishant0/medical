import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getStore, resetStoreForTests } from "../src/lib/store";
import {
  checkRateLimitDistributed,
  createSessionToken,
  isPrivateOrLoopbackHost,
  requireAdminSession,
  resetRateLimitBucketsForTests,
} from "../src/lib/security";
import {
  deleteBuyerDataDpdpRepo,
  deleteShopkeeperDataDpdpRepo,
  deleteWholesalerDataDpdpRepo,
  redactDeletionIdentifier,
} from "../src/lib/repo";
import {
  buildCityMetadata,
  isApprovedSeoCity,
  matchesSeoVertical,
} from "../src/components/seo/CityLandingPage";
import { GET as overviewGet } from "../src/app/api/admin/overview/route";
import { POST as adminShopsPost } from "../src/app/api/admin/shops/route";
import { POST as adminRatesPost } from "../src/app/api/admin/rates/route";
import { POST as privacyPost } from "../src/app/api/privacy/route";
import { GET as simGet, POST as simPost } from "../src/app/api/whatsapp/simulate/route";
import { GET as shopByIdGet } from "../src/app/api/shops/[id]/route";
import { GET as supportGet, POST as supportPost, PATCH as supportPatch } from "../src/app/api/support/route";
import { POST as buyerAuthPost } from "../src/app/api/buyer/auth/route";
import { POST as vendorAuthPost } from "../src/app/api/vendor/auth/route";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import { buildBreadcrumbSchema, buildOrganizationSchema, buildWebSiteSchema } from "../src/lib/seo/schema";
import { getPublicDocumentsForShop } from "../src/lib/documents";
import { isValidDomainName, normalizeDomain } from "../src/lib/domains/vercel";
import {
  resetAnalyticsDedupe,
  revokeAnalyticsConsent,
  sanitizeAnalyticsParams,
  trackEvent,
} from "../src/lib/analytics";
import {
  PHARMACY_GUIDES,
  UP_FSDA_CORE_REQUIREMENTS,
  UP_FSDA_FAQS,
} from "../src/data/pharmacy-guides";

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
    const store = getStore();
    store.shops[0] = {
      ...store.shops[0],
      area: "Sambhal",
      address: "Main Road, Sambhal",
      category: "Medical Store",
      categoryId: "medical",
      status: "active",
      planStatus: "active",
    };

    const r = robots();
    assert.ok(String(r.sitemap).endsWith("/sitemap.xml"));

    const s = await sitemap();
    assert.ok(s.some((entry) => entry.url.endsWith("/medical-store/sambhal")));
    assert.ok(s.some((entry) => entry.url.endsWith("/fsda-order")));
    assert.ok(s.some((entry) => entry.url.endsWith("/guides/pvpi-adr-reporting-helpline")));
    assert.ok(!s.some((entry) => entry.url.endsWith("/ambulance/jaipur")));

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
        removeItem: (k: string) => {
          if (k === "medical_app_consent_at") consented = false;
        },
      },
      dispatchEvent: () => true,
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

      // Revoking consent clears storage, updates gtag consent, and stops future tracking
      revokeAnalyticsConsent();
      assert.equal(trackEvent("search_performed", { radius_km: "50", result_count: 2 }), false);
      assert.ok(
        calls.some(
          (c) =>
            Array.isArray(c) &&
            c[0] === "consent" &&
            c[1] === "update" &&
            (c[2] as { analytics_storage?: string })?.analytics_storage === "denied"
        )
      );
    } finally {
      if (origWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = origWindow;
      }
    }
  });

  it("persists redacted DPDP deletion records for buyer, shopkeeper, and wholesaler without retaining PII", async () => {
    const store = getStore();
    const targetShop = store.shops[0];
    const targetWs = store.wholesalers[0];
    const buyerPhone = "919876500111";
    store.buyers.push({
      id: "buyer_dpdp_1",
      phone: buyerPhone,
      consentAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });

    const buyerRes = await deleteBuyerDataDpdpRepo(buyerPhone);
    assert.equal(buyerRes.deleted, true);
    assert.ok(!getStore().buyers.some((b) => b.phone === buyerPhone));

    const shopRes = await deleteShopkeeperDataDpdpRepo(targetShop.id);
    assert.equal(shopRes.deleted, true);
    assert.equal(getStore().shops.find((s) => s.id === targetShop.id)?.status, "deleted");

    const wsRes = await deleteWholesalerDataDpdpRepo(targetWs.id);
    assert.equal(wsRes.deleted, true);
    assert.equal(getStore().wholesalers.find((w) => w.id === targetWs.id)?.consentAt, null);

    // Audit records must never store raw phone/ID
    const lastAudit = getStore().deletionRequests[getStore().deletionRequests.length - 1];
    assert.equal(lastAudit.identifier, redactDeletionIdentifier(targetWs.id));
    assert.ok(lastAudit.identifier.startsWith("redacted:"));
  });

  it("supports distributed Upstash Redis rate limiting with atomic concurrency and fail-safe memory fallback", async () => {
    resetRateLimitBucketsForTests();
    const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
    const prevTok = process.env.UPSTASH_REDIS_REST_TOKEN;
    const origFetch = globalThis.fetch;

    let redisCounter = 0;
    process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock_token";

    try {
      globalThis.fetch = (async () => {
        redisCounter += 1;
        return new Response(JSON.stringify({ result: [redisCounter, 5000] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }) as typeof fetch;

      const results = await Promise.all([
        checkRateLimitDistributed("concurrent:test", 2, 5000),
        checkRateLimitDistributed("concurrent:test", 2, 5000),
        checkRateLimitDistributed("concurrent:test", 2, 5000),
      ]);
      assert.equal(results.filter((r) => r.allowed).length, 2);
      assert.equal(results.filter((r) => !r.allowed).length, 1);
      assert.ok(results.every((r) => r.backend === "redis"));

      // Simulate Redis outage -> fail-safe fallback to memory
      globalThis.fetch = (async () => {
        throw new Error("Redis connection refused");
      }) as typeof fetch;
      const fallback = await checkRateLimitDistributed("fallback:test", 2, 5000);
      assert.equal(fallback.allowed, true);
      assert.equal(fallback.backend, "memory");
    } finally {
      globalThis.fetch = origFetch;
      if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
      if (prevTok === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = prevTok;
    }
  });

  it("separates hospital, clinic, and doctor SEO verticals and prevents indexing unapproved or empty city pages", async () => {
    const store = getStore();
    const baseShop = { ...store.shops[0], category: "Healthcare", categoryId: "health" };

    const medStore = { ...baseShop, name: "Gupta Medical Store", category: "Medical Store", categoryId: "medical", profile: {} };
    const hosp = { ...baseShop, name: "City Care Hospital", profile: { facilityType: "hospital" } };
    const clin = { ...baseShop, name: "Arogya Clinic & Lab", profile: { facilityType: "clinic" } };
    const doc = {
      ...baseShop,
      name: "Dr. Verma Physician",
      profile: { facilityType: "doctor", doctors: [{ name: "Dr. Verma" }] },
    };

    assert.equal(matchesSeoVertical(medStore, "medical-store"), true);
    assert.equal(matchesSeoVertical(medStore, "hospital"), false);
    assert.equal(matchesSeoVertical(hosp, "medical-store"), false);
    assert.equal(matchesSeoVertical(hosp, "hospital"), true);
    assert.equal(matchesSeoVertical(hosp, "clinic"), false);
    assert.equal(matchesSeoVertical(clin, "clinic"), true);
    assert.equal(matchesSeoVertical(clin, "hospital"), false);
    assert.equal(matchesSeoVertical(doc, "doctor"), true);
    assert.equal(matchesSeoVertical(doc, "hospital"), false);

    assert.equal(isApprovedSeoCity("lucknow"), true);
    assert.equal(isApprovedSeoCity("random-spam-city"), false);

    const spamMeta = await buildCityMetadata("hospital", "random-spam-city");
    assert.equal((spamMeta.robots as { index?: boolean })?.index, false);

    const emptyMeta = await buildCityMetadata("ambulance", "jaipur");
    assert.equal((emptyMeta.robots as { index?: boolean })?.index, false);
  });

  it("enforces trusted remote image hostname allowlist (no ** wildcard) in next.config.ts", () => {
    const cfg = fs.readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");
    assert.ok(!cfg.includes('"**"'));
    assert.ok(cfg.includes("*.supabase.co"));
  });

  it("blocks cross-account DPDP deletion and fails closed (500) if Supabase DB persistence fails", async () => {
    const buyerACookie = `dy_buyer_session=${createSessionToken({
      userId: "buyer_A",
      buyerId: "buyer_A",
      email: "919800000001@buyer.dy",
      name: "Buyer A",
      role: "buyer",
    })}`;

    // Buyer A cannot delete Buyer B
    const crossBuyer = await privacyPost(
      new NextRequest("http://localhost/api/privacy", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: buyerACookie },
        body: JSON.stringify({ action: "delete", userType: "buyer", identifier: "buyer_B" }),
      })
    );
    assert.equal(crossBuyer.status, 401);

    // Unauthenticated caller cannot delete shopkeeper or wholesaler
    const unauthShop = await privacyPost(
      new NextRequest("http://localhost/api/privacy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", userType: "shopkeeper", identifier: "shop_medcare" }),
      })
    );
    assert.equal(unauthShop.status, 401);

    // When DATA_BACKEND=supabase fails to connect/commit, /api/privacy must return 500 (never false ok: true)
    const prevBackend = process.env.DATA_BACKEND;
    process.env.DATA_BACKEND = "supabase";
    try {
      const failRes = await privacyPost(
        new NextRequest("http://localhost/api/privacy", {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie: buyerACookie },
          body: JSON.stringify({ action: "delete", userType: "buyer", identifier: "buyer_A" }),
        })
      );
      assert.equal(failRes.status, 500);
    } finally {
      if (prevBackend === undefined) delete process.env.DATA_BACKEND;
      else process.env.DATA_BACKEND = prevBackend;
    }
  });

  it("exposes complete bilingual UP FSDA compliance info, PvPI helpline, and 8 unique pharmacy owner guides", () => {
    assert.equal(UP_FSDA_CORE_REQUIREMENTS.length, 5);
    assert.equal(UP_FSDA_FAQS.length, 6);
    assert.equal(PHARMACY_GUIDES.length, 8);
    const slugs = new Set(PHARMACY_GUIDES.map((g) => g.slug));
    assert.equal(slugs.size, 8);
    assert.ok(UP_FSDA_FAQS.some((f) => f.aEn.includes("1800-180-3024")));
  });

  it("enforces single-use, role-bound, anti-enumeration email password reset tokens", async () => {
    // 1. Unknown email still returns neutral 200 (no enumeration)
    const unknownRes = await buyerAuthPost(
      new NextRequest("http://localhost/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_email_request", email: "nobody@example.com" }),
      })
    );
    assert.equal(unknownRes.status, 200);
    const unknownData = (await unknownRes.json()) as { ok: boolean; devPreviewUrl?: string };
    assert.equal(unknownData.ok, true);
    assert.equal(unknownData.devPreviewUrl, undefined);

    // 2. Register a buyer and request email reset
    await buyerAuthPost(
      new NextRequest("http://localhost/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register",
          name: "Test Patient",
          phone: "9897012340",
          email: "resetpatient@example.com",
          password: "OldPassword123",
        }),
      })
    );

    const reqRes = await buyerAuthPost(
      new NextRequest("http://localhost/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_email_request", email: "resetpatient@example.com" }),
      })
    );
    assert.equal(reqRes.status, 200);
    const reqData = (await reqRes.json()) as { ok: boolean; devPreviewUrl?: string };
    assert.ok(reqData.devPreviewUrl);
    const token = new URL(reqData.devPreviewUrl!).searchParams.get("token");
    assert.ok(token);

    // 3. Buyer token cannot be used against vendor auth endpoint
    const wrongRoleRes = await vendorAuthPost(
      new NextRequest("http://localhost/api/vendor/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_email_confirm", token, newPassword: "NewPassword123" }),
      })
    );
    assert.equal(wrongRoleRes.status, 400);

    // 4. First confirm succeeds
    const okConfirm = await buyerAuthPost(
      new NextRequest("http://localhost/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_email_confirm", token, newPassword: "NewPassword123" }),
      })
    );
    assert.equal(okConfirm.status, 200);

    // 5. Replaying the same token fails (strictly single-use)
    const replayRes = await buyerAuthPost(
      new NextRequest("http://localhost/api/buyer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_email_confirm", token, newPassword: "AnotherPassword123" }),
      })
    );
    assert.equal(replayRes.status, 400);
  });

  it("blocks unverified public document metadata and reserved custom domains", () => {
    const docs = getPublicDocumentsForShop([
      {
        id: "doc_unverified",
        shopId: "shop_1",
        docType: "drug_license",
        title: "Form 20",
        docNumber: "UP-123",
        issuingAuthority: "UP FSDA",
        issuedOn: "2025-01-01",
        validTill: "2028-01-01",
        filePath: "shop_1/dl.pdf",
        mimeType: "application/pdf",
        isPublic: true,
        verifiedAt: null,
        verifiedBy: null,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "doc_verified",
        shopId: "shop_1",
        docType: "drug_license",
        title: "Form 21",
        docNumber: "UP-456",
        issuingAuthority: "UP FSDA",
        issuedOn: "2025-01-01",
        validTill: "2028-01-01",
        filePath: "shop_1/dl21.pdf",
        mimeType: "application/pdf",
        isPublic: true,
        verifiedAt: "2026-01-02T00:00:00Z",
        verifiedBy: "admin",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-02T00:00:00Z",
      },
    ]);
    assert.equal(docs.length, 2);
    assert.equal(docs[0].id, "doc_unverified");
    assert.equal(docs[0].fileUrl, null);
    assert.equal(docs[0].verified, false);
    assert.equal(docs[1].id, "doc_verified");
    assert.ok(docs[1].fileUrl);
    assert.equal(docs[1].verified, true);

    assert.equal(normalizeDomain("https://www.ExampleShop.in/"), "exampleshop.in");
    assert.equal(isValidDomainName("medilist.in"), false);
    assert.equal(isValidDomainName("fake.medilist.in"), false);
    assert.equal(isValidDomainName("app.vercel.app"), false);
    assert.equal(isValidDomainName("exampleshop.in"), true);
  });
});
