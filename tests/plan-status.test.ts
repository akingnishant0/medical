import test from "node:test";
import assert from "node:assert/strict";
import { planStatusInfo } from "../src/lib/plan-status";

test("plan status shows plain Hindi labels instead of raw codes", () => {
  assert.equal(planStatusInfo("active").tone, "live");
  assert.equal(planStatusInfo("verified_awaiting_payment").tone, "action");
  assert.equal(planStatusInfo("rejected").tone, "rejected");
  assert.equal(planStatusInfo(undefined).labelHi, "जाँच बाकी");
  assert.doesNotMatch(planStatusInfo("pending_verification").labelHi, /_/);
});
