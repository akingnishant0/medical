import test from "node:test";
import assert from "node:assert/strict";
import { catalogGroupOf, filterCatalogForShop, catalogForShop } from "../src/lib/catalog/shop-fit";
import { parseJanAushadhiCsv, parsePack, rowsToSql } from "../scripts/import-janaushadhi";

const items = [
  { id: "maggi", category: "Instant Food" },
  { id: "oil", category: "Oil & Ghee" },
  { id: "para", category: "Medicine - Analgesic" },
  { id: "h1", category: "Antibiotics", scheduleType: "H1" },
  { id: "soap", category: "Personal Care" },
  { id: "drill", category: "Hardware & Tools" },
];

test("catalog groups come from the item's own category and schedule", () => {
  assert.equal(catalogGroupOf(items[0]), "food_grocery");
  assert.equal(catalogGroupOf(items[2]), "medicine");
  assert.equal(catalogGroupOf(items[3]), "medicine");
  assert.equal(catalogGroupOf(items[5]), "hardware");
});

test("medical shop sees only medicines, never Maggi", () => {
  const ids = filterCatalogForShop("medical", items).map((i) => i.id);
  assert.deepEqual(ids, ["para", "h1"]);
});

test("'other' gets the whole catalog", () => {
  assert.equal(filterCatalogForShop("other", items).length, items.length);
});

test("items already in a shop's stock stay visible", () => {
  const ids = catalogForShop("medical", items, ["maggi"]).map((i) => i.id);
  assert.deepEqual(ids, ["maggi", "para", "h1"]);
});

test("Jan Aushadhi CSV parses with title rows, packs and missing MRP", () => {
  const csv = [
    "Pradhan Mantri Bhartiya Janaushadhi Pariyojana,,,,",
    "Sr No,Drug Code,Generic Name,Unit Size,MRP,Group Name",
    "1,1,Paracetamol Tablets IP 500 mg,10's,8.50,Analgesic",
    "2,2,Amoxycillin Oral Suspension,30 ml,,Antibiotic",
    "3,3,,10's,5,X",
  ].join("\n");
  const { rows, skipped } = parseJanAushadhiCsv(csv);
  assert.equal(rows.length, 2);
  assert.equal(skipped, 1);
  assert.deepEqual([rows[0].sizeValue, rows[0].sizeUnit, rows[0].mrp], [10, "pcs", 8.5]);
  assert.deepEqual([rows[1].sizeValue, rows[1].sizeUnit, rows[1].mrp], [30, "ml", null]);
  const sql = rowsToSql(rows);
  assert.match(sql, /WHERE NOT EXISTS/);
  assert.match(sql, /'Medicine - Analgesic'/);
  assert.match(sql, /, NULL, false, 'none'/);
});

test("pack sizes", () => {
  assert.deepEqual(parsePack("1x10"), { value: 10, unit: "pcs" });
  assert.deepEqual(parsePack("100ml"), { value: 100, unit: "ml" });
  assert.deepEqual(parsePack("30 gm"), { value: 30, unit: "g" });
  assert.deepEqual(parsePack("1 Vial"), { value: 1, unit: "pcs" });
});
