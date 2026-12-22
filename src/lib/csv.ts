import type { SizeUnit } from "./types";

export interface CatalogCsvRow {
  barcode: string | null;
  brand: string;
  nameHi: string;
  nameEn: string;
  category: string;
  sizeValue: number;
  sizeUnit: SizeUnit;
  mrp: number | null;
  imageUrl: string | null;
  imageSource: string | null;
  imageLicense: string | null;
  isLoose: boolean;
  aliases: string[];
}

const VALID_UNITS = new Set<SizeUnit>(["g", "kg", "ml", "l", "pcs"]);

/** Minimal RFC-4180 CSV parser supporting quoted fields and UTF-8 Devanagari text. */
export function parseCsvRecords(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }
  return rows;
}

export function parseCatalogCsv(csvText: string): {
  items: CatalogCsvRow[];
  errors: Array<{ line: number; message: string }>;
} {
  const records = parseCsvRecords(csvText);
  if (records.length === 0) {
    return { items: [], errors: [{ line: 1, message: "CSV file is empty" }] };
  }

  const header = records[0].map((h) => h.toLowerCase().trim());
  const idx = (name: string) => header.indexOf(name);

  const required = ["name_hi", "name_en", "category"];
  const missing = required.filter((col) => idx(col) === -1);
  if (missing.length > 0) {
    return {
      items: [],
      errors: [{ line: 1, message: `Missing required CSV columns: ${missing.join(", ")}` }],
    };
  }

  const items: CatalogCsvRow[] = [];
  const errors: Array<{ line: number; message: string }> = [];

  for (let i = 1; i < records.length; i++) {
    const r = records[i];
    const get = (col: string) => {
      const colIdx = idx(col);
      return colIdx >= 0 && colIdx < r.length ? r[colIdx] : "";
    };

    const nameHi = get("name_hi");
    const nameEn = get("name_en");
    const category = get("category") || "General";
    const rawMrp = get("mrp");
    let mrp: number | null = null;
    if (rawMrp !== "") {
      const parsedMrp = Number.parseFloat(rawMrp);
      if (!Number.isFinite(parsedMrp) || parsedMrp < 0) {
        errors.push({ line: i + 1, message: `Invalid MRP value: "${rawMrp}"` });
        continue;
      }
      mrp = parsedMrp;
    }

    if (!nameHi && !nameEn) {
      errors.push({ line: i + 1, message: "Both name_hi and name_en are empty" });
      continue;
    }

    const rawUnit = (get("size_unit") || "pcs").toLowerCase() as SizeUnit;
    const sizeUnit: SizeUnit = VALID_UNITS.has(rawUnit) ? rawUnit : "pcs";
    const rawSize = Number.parseFloat(get("size_value"));
    const sizeValue = Number.isFinite(rawSize) && rawSize > 0 ? rawSize : 1;

    const rawAliases = get("aliases");
    const aliases = rawAliases
      ? rawAliases
          .split(/[|;]/)
          .map((a) => a.trim().toLowerCase())
          .filter(Boolean)
      : [];

    const barcode = get("barcode") || null;
    const isLooseRaw = get("is_loose").toLowerCase();
    const isLoose = isLooseRaw === "true" || isLooseRaw === "1" || isLooseRaw === "yes";

    items.push({
      barcode,
      brand: get("brand") || "",
      nameHi: nameHi || nameEn,
      nameEn: nameEn || nameHi,
      category,
      sizeValue,
      sizeUnit,
      mrp,
      imageUrl: get("image_url") || null,
      imageSource: get("image_source") || null,
      imageLicense: get("image_license") || null,
      isLoose,
      aliases: Array.from(new Set([nameEn.toLowerCase(), nameHi.toLowerCase(), ...aliases])),
    });
  }

  return { items, errors };
}
