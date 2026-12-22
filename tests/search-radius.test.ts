import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { resetStoreForTests, createSeedState, getStore } from "../src/lib/store";
import { GET as shopsGet } from "../src/app/api/shops/route";
import { POST as searchPost } from "../src/app/api/search/route";
import { countByCategory, formatRadiusHi, parseRadiusKm, withinRadius } from "../src/lib/search-radius";
import { parseValidCoords, resolveAreaOrPincode } from "../src/lib/geo";
import { resolveLocationByQuery, resolveNearestAreaFromCoords, shopsQuery } from "../src/lib/location";

type ShopsResp = {
  area: { slug: string; pincode: string; labelEn: string };
  shops: Array<{ distanceKm: number }>;
  radius: { km: number | null; applied: boolean; total: number; outside: number; byCategory: Array<{ label: string; count: number }> };
};

async function shops(qs: string): Promise<ShopsResp> {
  const res = await shopsGet(new NextRequest(`http://localhost:3000/api/shops?${qs}`));
  return (await res.json()) as ShopsResp;
}

describe("Search radius (कितने किलोमीटर में खोजें)", () => {
  beforeEach(() => {
    resetStoreForTests(createSeedState());
  });

  it("accepts any distance from 1 km up, with no small top limit", () => {
    assert.equal(parseRadiusKm("300"), 300);
    assert.equal(parseRadiusKm(500), 500);
    assert.equal(parseRadiusKm("0.4"), 1);
    assert.equal(parseRadiusKm("all"), null);
    assert.equal(parseRadiusKm(""), null);
    assert.equal(parseRadiusKm("abc"), null);
    assert.equal(parseRadiusKm(-5), null);
    assert.equal(formatRadiusHi(25), "25 km");
    assert.equal(formatRadiusHi(null), "सभी दूरी");
    assert.equal(withinRadius(4.9, 5), true);
    assert.equal(withinRadius(5.1, 5), false);
    assert.equal(withinRadius(999, null), true);
  });

  it("counts results per category", () => {
    const c = countByCategory([
      { category: "Medical" },
      { category: "Kirana" },
      { category: "Medical" },
      { category: "थोक विक्रेता • Oil", isWholesaler: true },
    ]);
    assert.deepEqual(c[0], { label: "Medical", count: 2 });
    assert.ok(c.some((x) => x.label === "थोक विक्रेता" && x.count === 1));
  });

  it("/api/shops filters by radius around the buyer and reports the count", async () => {
    const first = getStore().shops.find((s) => s.location && s.status === "active")!;
    const { lat, lng } = first.location;
    const all = await shops(`lat=${lat}&lng=${lng}&radiusKm=all`);
    const big = await shops(`lat=${lat}&lng=${lng}&radiusKm=500`);
    const tiny = await shops(`lat=${lat}&lng=${lng}&radiusKm=1`);
    assert.equal(all.radius.applied, false);
    assert.equal(big.radius.km, 500);
    assert.ok(tiny.shops.length <= big.shops.length);
    assert.ok(tiny.shops.every((s) => s.distanceKm <= 1));
    assert.equal(tiny.radius.total, tiny.shops.length);
    assert.equal(tiny.radius.outside, all.shops.length - tiny.shops.length);

    // Far away (another state): nothing within 1 km, everything counted as outside.
    const far = await shops(`lat=10.0&lng=76.3&radiusKm=1`);
    assert.equal(far.shops.length, 0);
    assert.equal(far.radius.outside, all.shops.length);
  });

  it("does not hide shops when the buyer's place is unknown", async () => {
    const none = await shops(`radiusKm=1`);
    const all = await shops(``);
    assert.equal(none.radius.applied, false);
    assert.equal(none.shops.length, all.shops.length);
  });

  it("uses UP-first default (never Delhi 110024) when /api/shops has no location params", async () => {
    const res = await shops(``);
    assert.notEqual(res.area.pincode, "110024");
    assert.equal(res.area.slug, "lucknow");
    assert.equal(res.area.pincode, "226001");
    assert.equal(res.radius.applied, false);
  });

  it("rejects zero, empty, NaN, and out-of-range GPS coordinates and falls back safely", async () => {
    assert.equal(parseValidCoords(0, 0), null);
    assert.equal(parseValidCoords("", ""), null);
    assert.equal(parseValidCoords("   ", "80.9"), null);
    assert.equal(parseValidCoords(91, 80), null);
    assert.equal(parseValidCoords(26.8, 181), null);
    assert.equal(parseValidCoords(Number.NaN, 80), null);
    assert.deepEqual(parseValidCoords("26.85", "80.95"), { lat: 26.85, lng: 80.95 });

    // Invalid/zero coords without fallback area -> radius not applied, no shops hidden
    const all = await shops(``);
    const zero = await shops(`lat=0&lng=0&radiusKm=1`);
    assert.equal(zero.radius.applied, false);
    assert.equal(zero.shops.length, all.shops.length);

    const impossible = await shops(`lat=999&lng=-500&radiusKm=1`);
    assert.equal(impossible.radius.applied, false);
    assert.equal(impossible.shops.length, all.shops.length);

    // Invalid coords WITH valid pincode -> falls back to pincode
    const pinFallback = await shops(`lat=0&lng=0&pincode=226010&radiusKm=25`);
    assert.equal(pinFallback.area.pincode, "226010");
    assert.equal(pinFallback.radius.applied, true);

    // Client helpers ignore invalid coords and preserve fallback order
    assert.equal(resolveNearestAreaFromCoords(0, 0), null);
    assert.equal(resolveNearestAreaFromCoords(120, 80), null);
    const qs = shopsQuery({ label: "लखनऊ", district: "Lucknow", pincode: "226001", lat: 0, lng: 0 }, 25);
    assert.equal(qs.includes("lat="), false);
    assert.equal(qs.includes("pincode=226001"), true);
  });

  it("prioritizes exact PIN -> locality/district matching", () => {
    const byPin = resolveAreaOrPincode("226010");
    assert.equal(byPin.slug, "gomti-nagar");
    const byCity = resolveAreaOrPincode("Varanasi");
    assert.equal(byCity.slug, "varanasi");
    const clientPin = resolveLocationByQuery("226001");
    assert.equal(clientPin?.pincode, "226001");
    assert.equal(clientPin?.district, "Lucknow");
  });

  it("POST /api/search rejects (0, 0) coords and uses UP-first default when areaQuery is omitted", async () => {
    const res = await searchPost(
      new NextRequest("http://localhost:3000/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawList: "आटा 5 किलो", lat: 0, lng: 0, radiusKm: 1 }),
      })
    );
    assert.equal(res.status, 200);
    const data = (await res.json()) as { areaLabel?: string };
    assert.notEqual(data.areaLabel, "Lajpat Nagar, Delhi");
  });

  it("supports Pan-India cities, PINs, and GPS coordinates", () => {
    const mumbai = resolveAreaOrPincode("400001");
    assert.equal(mumbai.slug, "mumbai");
    const jaipur = resolveLocationByQuery("302001");
    assert.equal(jaipur?.district, "Jaipur");
    assert.equal(jaipur?.pincode, "302001");
    const nearMumbai = resolveNearestAreaFromCoords(19.076, 72.8777);
    assert.equal(nearMumbai?.district, "Mumbai");
    assert.equal(nearMumbai?.pincode, "400001");
  });
});
