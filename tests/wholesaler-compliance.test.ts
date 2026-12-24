import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { resetStoreForTests, createSeedState, getStore } from "../src/lib/store";
import { createSessionToken } from "../src/lib/security";
import { GET as dashGet, POST as dashPost } from "../src/app/api/wholesaler/dashboard/route";
import { GET as queuesGet, POST as queuesPost } from "../src/app/api/admin/queues/route";
import { GET as photoGet } from "../src/app/api/wholesaler/photo/[id]/[kind]/route";
import { setWholesalerCompliancePhotoRepo } from "../src/lib/repo";
import {
  complianceFromRow,
  emptyWholesalerCompliance,
  isWholesalerPubliclyVisible,
  licenceExpired,
  missingComplianceItems,
  normaliseComplianceInput,
  wholesalerDealsInMedicine,
} from "../src/lib/wholesaler-compliance";

const WS = "ws_pharma";
const wsCookie = (id = WS) =>
  `dy_wholesaler_session=${createSessionToken({ userId: id, email: "w@x.in", name: "W", role: "wholesaler", wholesalerId: id })}`;
const adminCookie = () =>
  `dy_admin_session=${createSessionToken({ userId: "adm", email: "a@x.in", name: "A", role: "admin" })}`;

function req(url: string, body?: unknown, cookie = "") {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const photoCtx = (id: string, kind: string) => ({ params: Promise.resolve({ id, kind }) });

const GOOD = {
  action: "save_compliance",
  licenceHolderName: "रमेश शर्मा",
  gstin: "09abcde1234f1z5",
  drugLicense20b: "up-20b-123/2024",
  drugLicense21b: "UP-21B-123/2024",
  drugLicenseValidTill: "2029-03-31",
  pharmacistName: "सुनील",
  pincode: "244302",
};

describe("Wholesaler compliance (licence 20B/21B, GSTIN, photos)", () => {
  beforeEach(() => {
    resetStoreForTests(createSeedState());
    const ws = getStore().wholesalers.find((w) => w.id === WS)!;
    ws.categories = ["Medical / दवा"];
  });

  it("detects medicine wholesalers from their categories", () => {
    assert.equal(wholesalerDealsInMedicine(["Medical / दवा"]), true);
    assert.equal(wholesalerDealsInMedicine(["Pharma distributor"]), true);
    assert.equal(wholesalerDealsInMedicine(["Oil & Ghee", "Atta & Rice"]), false);
  });

  it("validates and normalises the form", () => {
    const ok = normaliseComplianceInput(GOOD, { medicine: true });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.value.gstin, "09ABCDE1234F1Z5");
      assert.equal(ok.value.drugLicense20b, "UP-20B-123/2024");
    }
    const badGst = normaliseComplianceInput({ ...GOOD, gstin: "12345" }, { medicine: true });
    assert.equal(badGst.ok, false);
    const noLicence = normaliseComplianceInput({ ...GOOD, drugLicense21b: "" }, { medicine: true });
    assert.equal(noLicence.ok, false);
    const kirana = normaliseComplianceInput({ licenceHolderName: "राम", gstin: "" }, { medicine: false });
    assert.equal(kirana.ok, true);
  });

  it("maps database rows, including rows from before the migration", () => {
    const before = complianceFromRow({});
    assert.deepEqual(before, emptyWholesalerCompliance());
    const after = complianceFromRow({
      drug_license_20b: "A",
      compliance_status: "verified",
      compliance_verified_at: new Date("2026-12-22T00:00:00Z"),
      drug_license_valid_till: new Date("2025-01-31T00:00:00Z"),
      vendor_photo_url: "k1",
    });
    assert.equal(after.status, "verified");
    assert.equal(after.drugLicenseValidTill, "2025-01-31");
    assert.equal(after.vendorPhotoPath, "k1");
    assert.equal(licenceExpired(after, new Date("2026-12-22")), true);
  });

  it("lists what is still missing", () => {
    const m = missingComplianceItems(emptyWholesalerCompliance(), true);
    assert.ok(m.includes("Form 20B लाइसेंस नंबर"));
    assert.ok(m.includes("विक्रेता की फ़ोटो"));
    assert.ok(!missingComplianceItems(emptyWholesalerCompliance(), false).includes("Form 20B लाइसेंस नंबर"));
  });

  it("save -> admin queue -> verify; never self-verified; edits go back to the queue", async () => {
    const d0 = (await (await dashGet(req("/api/wholesaler/dashboard", undefined, wsCookie()))).json()) as {
      compliance: { status: string; medicine: boolean };
    };
    assert.equal(d0.compliance.status, "not_submitted");
    assert.equal(d0.compliance.medicine, true);

    // Medicine wholesaler without 21B is refused.
    const bad = await dashPost(req("/api/wholesaler/dashboard", { ...GOOD, drugLicense21b: "" }, wsCookie()));
    assert.equal(bad.status, 400);

    // A client cannot sneak in a verified status.
    const save = await dashPost(
      req("/api/wholesaler/dashboard", { ...GOOD, status: "verified", compliance_status: "verified" }, wsCookie())
    );
    assert.equal(save.status, 200);
    assert.equal(getStore().wholesalers.find((w) => w.id === WS)!.compliance!.status, "submitted");

    const q = (await (await queuesGet(req("/api/admin/queues", undefined, adminCookie()))).json()) as {
      wholesalerComplianceQueue: Array<{ id: string; gstin: string }>;
    };
    assert.equal(q.wholesalerComplianceQueue.length, 1);
    assert.equal(q.wholesalerComplianceQueue[0].gstin, "09ABCDE1234F1Z5");

    // Wholesaler cookie cannot use the admin queue.
    const forbidden = await queuesPost(
      req("/api/admin/queues", { action: "review_wholesaler_compliance", wholesalerId: WS, decision: "approve" }, wsCookie())
    );
    assert.equal(forbidden.status, 401);

    const ok = await queuesPost(
      req("/api/admin/queues", { action: "review_wholesaler_compliance", wholesalerId: WS, decision: "approve" }, adminCookie())
    );
    assert.equal(ok.status, 200);
    const c = getStore().wholesalers.find((w) => w.id === WS)!.compliance!;
    assert.equal(c.status, "verified");
    assert.ok(c.verifiedAt);

    // Re-saving details sends it back for review.
    await dashPost(req("/api/wholesaler/dashboard", { ...GOOD, drugLicense20b: "UP-20B-999" }, wsCookie()));
    assert.equal(getStore().wholesalers.find((w) => w.id === WS)!.compliance!.status, "submitted");

    // Reject with a reason.
    await queuesPost(
      req(
        "/api/admin/queues",
        { action: "review_wholesaler_compliance", wholesalerId: WS, decision: "reject", reason: "फ़ोटो धुंधली" },
        adminCookie()
      )
    );
    const r = getStore().wholesalers.find((w) => w.id === WS)!.compliance!;
    assert.equal(r.status, "rejected");
    assert.equal(r.rejectionReason, "फ़ोटो धुंधली");
  });

  it("photos are private until verified", async () => {
    await dashPost(req("/api/wholesaler/dashboard", GOOD, wsCookie()));
    await setWholesalerCompliancePhotoRepo(WS, "vendor", "missing-test-key.jpg");
    // Public before verification: 403. Owner: allowed past the gate (file missing -> 404).
    assert.equal((await photoGet(req(`/api/wholesaler/photo/${WS}/vendor`), photoCtx(WS, "vendor"))).status, 403);
    assert.equal(
      (await photoGet(req(`/api/wholesaler/photo/${WS}/vendor`, undefined, wsCookie()), photoCtx(WS, "vendor"))).status,
      404
    );
    assert.equal(
      (await photoGet(req(`/api/wholesaler/photo/${WS}/vendor`, undefined, wsCookie("ws_jain")), photoCtx(WS, "vendor")))
        .status,
      403
    );
    assert.equal((await photoGet(req(`/api/wholesaler/photo/${WS}/other`), photoCtx(WS, "other"))).status, 404);
  });

  it("hides unverified or deleted wholesalers from public listing", () => {
    assert.equal(isWholesalerPubliclyVisible({ compliance: { status: "not_submitted" } }), false);
    assert.equal(isWholesalerPubliclyVisible({ compliance: { status: "submitted" } }), false);
    assert.equal(isWholesalerPubliclyVisible({ compliance: { status: "rejected" } }), false);
    assert.equal(isWholesalerPubliclyVisible({ compliance: { status: "verified" }, deletedAt: "2026-12-24T00:00:00Z" }), false);
    assert.equal(isWholesalerPubliclyVisible({ compliance: { status: "verified" }, deletedAt: null }), true);
  });
});
