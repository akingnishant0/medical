import test from "node:test";
import assert from "node:assert/strict";
import nextConfig from "../next.config";

test("every route sends X-Frame-Options DENY and X-Content-Type-Options nosniff", async () => {
  assert.ok(nextConfig.headers, "next.config.ts must define headers()");
  const rules = await nextConfig.headers!();
  const all = rules.find((r) => r.source === "/:path*");
  assert.ok(all, "a rule for every path is missing");
  const get = (k: string) => all!.headers.find((h) => h.key === k)?.value;
  assert.equal(get("X-Frame-Options"), "DENY");
  assert.equal(get("X-Content-Type-Options"), "nosniff");
});
