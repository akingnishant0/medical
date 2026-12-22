import fs from "node:fs";
import path from "node:path";
import { parseCatalogCsv } from "../lib/csv";
import { getStore, saveStore, makeId } from "../lib/store";
import { isPostgresConfigured, getDb } from "./index";
import { catalogItem } from "./schema";

async function main() {
  const args = process.argv.slice(2);
  const csvArgIdx = args.indexOf("--csv");
  const csvPath =
    csvArgIdx >= 0 && args[csvArgIdx + 1]
      ? path.resolve(args[csvArgIdx + 1])
      : path.join(process.cwd(), "data", "catalog-sample.csv");

  if (!fs.existsSync(csvPath)) {
    console.error(`CSV file not found: ${csvPath}`);
    process.exit(1);
  }

  const csvText = fs.readFileSync(csvPath, "utf8");
  const { items, errors } = parseCatalogCsv(csvText);

  if (errors.length > 0) {
    console.warn(`CSV warnings (${errors.length}):`);
    errors.forEach((e) => console.warn(`  Line ${e.line}: ${e.message}`));
  }

  if (items.length === 0) {
    console.error("No valid catalog items found in CSV.");
    process.exit(1);
  }

  if (isPostgresConfigured()) {
    const db = getDb();
    let inserted = 0;
    for (const row of items) {
      await db
        .insert(catalogItem)
        .values({
          barcode: row.barcode,
          brand: row.brand,
          nameHi: row.nameHi,
          nameEn: row.nameEn,
          category: row.category,
          sizeValue: String(row.sizeValue),
          sizeUnit: row.sizeUnit,
          mrp: row.mrp !== null ? String(row.mrp) : null,
          imageUrl: row.imageUrl,
          imageSource: row.imageSource,
          imageLicense: row.imageLicense,
          isLoose: row.isLoose,
          aliases: row.aliases,
        })
        .onConflictDoNothing({ target: catalogItem.barcode });
      inserted++;
    }
    console.log(
      `Seeded ${inserted} catalog items ONLY into Supabase/PostgreSQL from ${csvPath} (no demo shops, users, or credentials seeded).`
    );
    return;
  }

  // Local demo store fallback
  const state = getStore();
  let added = 0;
  let updated = 0;
  const now = new Date().toISOString();

  for (const row of items) {
    const existing = state.catalogItems.find(
      (c) =>
        (row.barcode && c.barcode === row.barcode) ||
        (c.nameEn.toLowerCase() === row.nameEn.toLowerCase() &&
          c.sizeValue === row.sizeValue &&
          c.sizeUnit === row.sizeUnit)
    );
    if (existing) {
      existing.brand = row.brand || existing.brand;
      existing.nameHi = row.nameHi;
      existing.category = row.category;
      existing.sizeValue = row.sizeValue;
      existing.sizeUnit = row.sizeUnit;
      existing.mrp = row.mrp;
      existing.imageUrl = row.imageUrl || existing.imageUrl;
      existing.imageSource = row.imageSource || existing.imageSource;
      existing.imageLicense = row.imageLicense || existing.imageLicense;
      existing.isLoose = row.isLoose;
      existing.aliases = Array.from(new Set([...existing.aliases, ...row.aliases]));
      existing.updatedAt = now;
      updated++;
    } else {
      state.catalogItems.push({
        id: makeId("cat"),
        barcode: row.barcode,
        brand: row.brand,
        nameHi: row.nameHi,
        nameEn: row.nameEn,
        category: row.category,
        sizeValue: row.sizeValue,
        sizeUnit: row.sizeUnit,
        mrp: row.mrp,
        imageUrl: row.imageUrl,
        imageSource: row.imageSource,
        imageLicense: row.imageLicense,
        isLoose: row.isLoose,
        aliases: row.aliases,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }
  }

  saveStore(state);
  console.log(`Seeded catalog from ${csvPath} (demo store): ${added} added, ${updated} updated. Total: ${state.catalogItems.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
