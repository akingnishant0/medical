import test from "node:test";
import assert from "node:assert/strict";
import {
  SHOP_THEMES,
  SHOP_THEME_IDS,
  getTemplatesForCategory,
  normalizeTemplateId,
  getShopTheme,
} from "../src/lib/shop-themes";

test("there are exactly 15 templates and each has its own hero layout", () => {
  assert.equal(SHOP_THEMES.length, 15);
  assert.deepEqual(SHOP_THEMES.map((t) => t.id), [...SHOP_THEME_IDS]);
  assert.equal(new Set(SHOP_THEMES.map((t) => t.hero)).size, 15);
  assert.equal(new Set(SHOP_THEMES.map((t) => t.catalog)).size, 10);
  assert.equal(new Set(SHOP_THEMES.map((t) => t.fontHeading)).size >= 3, true);
});

test("every category gets all 15 templates with its best fit first", () => {
  for (const cat of ["Medical", "medical", "health", "ambulance", "wholesaler", "other", null]) {
    const list = getTemplatesForCategory(cat);
    assert.equal(list.length, 15);
    assert.equal(new Set(list.map((t) => t.id)).size, 15);
  }
  assert.equal(getTemplatesForCategory("medical")[0].id, "care");
  assert.equal(getTemplatesForCategory("health")[0].id, "clinic");
  assert.equal(getTemplatesForCategory("ambulance")[0].id, "night");
  assert.equal(getTemplatesForCategory("wholesaler")[0].id, "trust");
});

test("old Dukaan Yaar theme ids still open a valid template", () => {
  assert.equal(normalizeTemplateId("medical", "medical"), "care");
  assert.equal(normalizeTemplateId("ocean", "medical"), "clinic");
  assert.equal(normalizeTemplateId("modern", "medical"), "trust");
  assert.equal(normalizeTemplateId("dark", "medical"), "night");
  assert.equal(normalizeTemplateId("kirana", "medical"), "minimal");
  assert.equal(normalizeTemplateId("trust", "medical"), "trust");
  assert.equal(normalizeTemplateId("editorial", "health"), "editorial");
  assert.equal(normalizeTemplateId("rx", "medical"), "rx");
  assert.equal(normalizeTemplateId(undefined, "health"), "clinic");
  assert.equal(normalizeTemplateId("nonsense", "medical"), "care");
  assert.equal(getShopTheme(null, "ambulance").id, "night");
});

test("public profile never carries the OPD queue or other patient data", async () => {
  const { sanitizePublicProfile, stripPrivateFields } = await import("../src/config/categories");
  const raw = {
    facilityType: "clinic",
    opdQueue: [{ patientName: "राम", phone: "919999999999", bp: "120/80", medicines: "PCM" }],
    patientRecords: [{ id: 1 }],
    prescriptions: [{ id: 2 }],
    h1Register: [{ id: 3 }],
    beds: 10,
  };
  for (const cat of ["health", "medical", "ambulance", "other"]) {
    const pub = sanitizePublicProfile(cat, raw, [], {});
    assert.equal("opdQueue" in pub, false, cat);
    assert.equal("patientRecords" in pub, false, cat);
    assert.equal("prescriptions" in pub, false, cat);
    assert.equal("h1Register" in pub, false, cat);
    assert.equal(pub.beds, 10);
    assert.equal("opdQueue" in stripPrivateFields(cat, raw), false, cat);
  }
});

test("the wholesaler SQL allows every template id", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync(new URL("../supabase/migrations/20261226000200_wholesaler_ui_theme_15.sql", import.meta.url), "utf8");
  for (const id of SHOP_THEME_IDS) assert.match(sql, new RegExp(`'${id}'`));
});
