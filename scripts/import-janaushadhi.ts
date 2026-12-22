/**
 * Turn the Jan Aushadhi (PMBJP) product list into SQL for public.catalog_item.
 *
 * Source: the official "Product List" on janaushadhi.gov.in (Pradhan Mantri Bhartiya
 * Janaushadhi Pariyojana, Government of India). Download it yourself, open it in Excel
 * and save it as CSV, then run:
 *
 *   npx tsx scripts/import-janaushadhi.ts --input data/janaushadhi-products.csv --output data/janaushadhi-catalog.sql
 *
 * Then run the .sql file in the Supabase SQL editor. It is safe to run twice: a row is
 * added only if the same Jan Aushadhi name + pack is not already in the catalog.
 *
 * Rules:
 * - MRP is copied only when the list has it; it is never guessed.
 * - Schedule (H / H1 / X) is NOT in the list, so every row is saved as 'none'.
 *   Mark scheduled drugs in admin before using the H1 register for them.
 * - Hindi name = the English generic name (no machine translation of drug names).
 */

import fs from "node:fs";
import path from "node:path";
import { parseCsvRecords } from "../src/lib/csv";

export interface MedicineRow {
  code: string;
  nameEn: string;
  group: string;
  sizeValue: number;
  sizeUnit: "g" | "kg" | "ml" | "l" | "pcs";
  packLabel: string;
  mrp: number | null;
}

const HEADER_ALIASES: Record<"code" | "name" | "pack" | "mrp" | "group", string[]> = {
  code: ["drug code", "product code", "code", "item code"],
  name: ["generic name", "product name", "name of the product", "drug name", "name", "medicine name"],
  pack: ["unit size", "pack size", "unit", "pack", "packing"],
  mrp: ["mrp", "mrp (rs.)", "mrp (in rs.)", "mrp(rs)", "price"],
  group: ["group name", "therapeutic group", "category", "group"],
};

function norm(h: string): string {
  return h.replace(/\s+/g, " ").trim().toLowerCase();
}

export function findColumns(header: string[]): Record<keyof typeof HEADER_ALIASES, number> {
  const h = header.map(norm);
  const pick = (aliases: string[]) => {
    for (const a of aliases) {
      const i = h.indexOf(a);
      if (i >= 0) return i;
    }
    for (const a of aliases) {
      const i = h.findIndex((x) => x.includes(a));
      if (i >= 0) return i;
    }
    return -1;
  };
  return {
    code: pick(HEADER_ALIASES.code),
    name: pick(HEADER_ALIASES.name),
    pack: pick(HEADER_ALIASES.pack),
    mrp: pick(HEADER_ALIASES.mrp),
    group: pick(HEADER_ALIASES.group),
  };
}

/** "10's", "10 Tablets", "1x10", "100 ml", "30 gm", "1 Vial" -> value + unit. */
export function parsePack(raw: string): { value: number; unit: MedicineRow["sizeUnit"] } {
  const s = (raw || "").trim().toLowerCase();
  const x = s.match(/(\d+)\s*[x×]\s*(\d+)/);
  if (x) return { value: Number(x[1]) * Number(x[2]), unit: "pcs" };
  const m = s.match(/(\d+(?:\.\d+)?)\s*(kg|gm|g|grams?|ml|ltr|l|litres?|liters?)?\b/);
  if (!m) return { value: 1, unit: "pcs" };
  const v = Number.parseFloat(m[1]);
  if (!Number.isFinite(v) || v <= 0) return { value: 1, unit: "pcs" };
  const u = m[2] || "";
  if (u === "kg") return { value: v, unit: "kg" };
  if (["gm", "g", "gram", "grams"].includes(u)) return { value: v, unit: "g" };
  if (u === "ml") return { value: v, unit: "ml" };
  if (["ltr", "l", "litre", "litres", "liter", "liters"].includes(u)) return { value: v, unit: "l" };
  return { value: v, unit: "pcs" };
}

export function parseJanAushadhiCsv(text: string): { rows: MedicineRow[]; skipped: number } {
  const records = parseCsvRecords(text).filter((r) => r.some((c) => c.trim() !== ""));
  // The header may not be the first line (title rows above it).
  const headerIdx = records.findIndex((r) => {
    const c = findColumns(r);
    return c.name >= 0 && (c.pack >= 0 || c.mrp >= 0);
  });
  if (headerIdx < 0) throw new Error("CSV में 'Generic Name' और 'Unit Size' / 'MRP' कॉलम नहीं मिले।");
  const col = findColumns(records[headerIdx]);
  const rows: MedicineRow[] = [];
  let skipped = 0;
  for (const r of records.slice(headerIdx + 1)) {
    const nameEn = (r[col.name] || "").replace(/\s+/g, " ").trim();
    if (!nameEn || nameEn.length < 3) {
      skipped++;
      continue;
    }
    const packLabel = col.pack >= 0 ? (r[col.pack] || "").trim() : "";
    const { value, unit } = parsePack(packLabel);
    const mrpRaw = col.mrp >= 0 ? (r[col.mrp] || "").replace(/[^\d.]/g, "") : "";
    const mrpNum = Number.parseFloat(mrpRaw);
    rows.push({
      code: col.code >= 0 ? (r[col.code] || "").trim() : "",
      nameEn,
      group: col.group >= 0 ? (r[col.group] || "").trim() : "",
      sizeValue: value,
      sizeUnit: unit,
      packLabel,
      mrp: Number.isFinite(mrpNum) && mrpNum > 0 ? mrpNum : null,
    });
  }
  return { rows, skipped };
}

function sqlText(v: string): string {
  return `'${v.replace(/'/g, "''")}'`;
}

export function rowsToSql(rows: MedicineRow[]): string {
  const lines: string[] = [
    "-- Jan Aushadhi (PMBJP) medicines -> public.catalog_item. Safe to run twice.",
    "-- Source: Product List, janaushadhi.gov.in. Schedule is not in the list: saved as 'none'.",
    "BEGIN;",
  ];
  for (const r of rows) {
    const nameEn = r.packLabel ? `${r.nameEn} (${r.packLabel})` : r.nameEn;
    const category = r.group ? `Medicine - ${r.group}` : "Medicine";
    const aliases = [r.nameEn.toLowerCase(), r.code ? `ja ${r.code}`.toLowerCase() : ""].filter(Boolean);
    lines.push(
      `INSERT INTO public.catalog_item (brand, name_hi, name_en, category, size_value, size_unit, mrp, is_loose, schedule_type, item_kind, aliases)
SELECT 'Jan Aushadhi', ${sqlText(nameEn)}, ${sqlText(nameEn)}, ${sqlText(category)}, ${r.sizeValue}, ${sqlText(r.sizeUnit)}, ${r.mrp === null ? "NULL" : r.mrp}, false, 'none', 'retail', ARRAY[${aliases.map(sqlText).join(", ")}]::text[]
WHERE NOT EXISTS (SELECT 1 FROM public.catalog_item WHERE brand = 'Jan Aushadhi' AND name_en = ${sqlText(nameEn)});`
    );
  }
  lines.push("COMMIT;");
  lines.push("");
  lines.push("-- Check: number of Jan Aushadhi medicines now in the catalog");
  lines.push("SELECT count(*) AS janaushadhi_items FROM public.catalog_item WHERE brand = 'Jan Aushadhi';");
  return lines.join("\n") + "\n";
}

function main() {
  const args = process.argv.slice(2);
  const getArg = (k: string) => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const input = getArg("--input");
  const output = path.resolve(getArg("--output") || "data/janaushadhi-catalog.sql");
  if (!input) {
    console.error("Usage: npx tsx scripts/import-janaushadhi.ts --input <products.csv> [--output file.sql]");
    process.exit(1);
  }
  const { rows, skipped } = parseJanAushadhiCsv(fs.readFileSync(path.resolve(input), "utf8"));
  fs.writeFileSync(output, rowsToSql(rows), "utf8");
  console.log(`✓ ${rows.length} medicines written to ${output} (${skipped} rows skipped)`);
}

if (process.argv[1]?.includes("import-janaushadhi")) main();
