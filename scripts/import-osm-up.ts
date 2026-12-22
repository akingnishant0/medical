import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { UP_DISTRICTS } from "../src/data/up-districts";
import {
  buildDistrictOverpassQuery,
  dedupeOsmRows,
  normalizeOsmShopRow,
  type NormalizedOsmShopRow,
  type OsmElement,
} from "../src/lib/osm";

const OVERPASS_URLS = [
  "https://overpass-api.de/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
];
const USER_AGENT = "MedicalApp-import";
const MIN_DELAY_MS = 10_500;

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx > 0) {
      const k = trimmed.slice(0, idx).trim();
      let v = trimmed.slice(idx + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchOverpassWithRetry(query: string): Promise<OsmElement[]> {
  let attempt = 0;
  let backoffMs = 12_000;
  while (attempt < 4) {
    attempt++;
    const endpoint = OVERPASS_URLS[(attempt - 1) % OVERPASS_URLS.length];
    try {
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          "User-Agent": USER_AGENT,
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(35_000),
      });
      if (resp.status === 429 || resp.status === 504 || resp.status === 502) {
        console.warn(`[OSM] HTTP ${resp.status} — waiting ${backoffMs / 1000}s before retry #${attempt}...`);
        await sleep(backoffMs);
        backoffMs *= 2;
        continue;
      }
      const text = await resp.text();
      if (!resp.ok || !text.trim().startsWith("{")) {
        throw new Error(`Overpass HTTP ${resp.status}: ${text.slice(0, 200)}`);
      }
      const data = JSON.parse(text) as { elements?: OsmElement[] };
      return data.elements || [];
    } catch (err) {
      if (attempt >= 4) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[OSM] Request error (${msg}) — waiting ${backoffMs / 1000}s before retry #${attempt}...`);
      await sleep(backoffMs);
      backoffMs *= 2;
    }
  }
  throw new Error("Overpass API failed after max retries");
}

async function main() {
  loadEnvLocal();
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const districtArg = args.find((a) => a.startsWith("--district="))?.split("=")[1]?.trim();

  if (!districtArg) {
    console.error("Error: --district=<DistrictName> is required (no default district).");
    console.error("Usage: npx tsx scripts/import-osm-up.ts --district=Lucknow [--dry-run]");
    process.exit(1);
  }

  const districts = UP_DISTRICTS.filter(
    (d) => d.nameEn.toLowerCase() === districtArg.toLowerCase()
  );

  if (districts.length === 0) {
    console.error(`District not found: ${districtArg}`);
    process.exit(1);
  }

  let pool: pg.Pool | null = null;
  if (!dryRun) {
    const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
    if (!dbUrl) {
      console.error("Missing DIRECT_URL or DATABASE_URL in .env.local");
      process.exit(1);
    }
    pool = new pg.Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  }

  const summaryRows: Array<{ district: string; category: string; categoryId: string; count: number }> = [];
  const sampleRows: NormalizedOsmShopRow[] = [];

  try {
    for (let i = 0; i < districts.length; i++) {
      const dist = districts[i];
      if (i > 0) {
        await sleep(MIN_DELAY_MS);
      }

      console.log(`[OSM] (${i + 1}/${districts.length}) Fetching ${dist.nameEn}...`);
      const elements = await fetchOverpassWithRetry(buildDistrictOverpassQuery(dist.nameEn, dist.lat, dist.lng));
      const normalized = elements
        .map((el) => normalizeOsmShopRow(el, dist.nameEn))
        .filter((r): r is NormalizedOsmShopRow => Boolean(r));
      const deduped = dedupeOsmRows(normalized);
      const categoryCounts = new Map<string, { category: string; categoryId: string; count: number }>();

      for (const row of deduped) {
        const key = `${row.category}::${row.categoryId}`;
        const prev = categoryCounts.get(key) || { category: row.category, categoryId: row.categoryId, count: 0 };
        prev.count += 1;
        categoryCounts.set(key, prev);
        if (dryRun && sampleRows.length < 5) {
          sampleRows.push(row);
        }

        if (pool) {
          await pool.query(
            `INSERT INTO public.shop (
               slug, name, name_hi, owner_name, phone, category, category_id, address, area, district, pincode,
               location, website, source, osm_type, osm_id, status, plan_status, onboarding_checklist
             )
             VALUES (
               $1, $2, $3, '', $4, $5, $6, $7, $8, $9, $10,
               ST_SetSRID(ST_MakePoint($11, $12), 4326)::geography,
               $13, 'osm', $14, $15, 'unclaimed', 'none',
               '{"created":false,"consent":false,"fastMovers":false,"firstStockUpdate":false,"qrPrinted":false}'::jsonb
             )
             ON CONFLICT (osm_type, osm_id) WHERE osm_type IS NOT NULL AND osm_id IS NOT NULL
             DO UPDATE SET
               name = EXCLUDED.name,
               name_hi = COALESCE(EXCLUDED.name_hi, public.shop.name_hi),
               category = CASE WHEN public.shop.status = 'unclaimed' THEN EXCLUDED.category ELSE public.shop.category END,
               category_id = CASE WHEN public.shop.status = 'unclaimed' THEN EXCLUDED.category_id ELSE public.shop.category_id END,
               address = CASE WHEN public.shop.status = 'unclaimed' THEN EXCLUDED.address ELSE public.shop.address END,
               area = CASE WHEN public.shop.status = 'unclaimed' THEN EXCLUDED.area ELSE public.shop.area END,
               district = EXCLUDED.district,
               pincode = COALESCE(EXCLUDED.pincode, public.shop.pincode),
               location = EXCLUDED.location,
               phone = COALESCE(EXCLUDED.phone, public.shop.phone),
               website = COALESCE(EXCLUDED.website, public.shop.website),
               updated_at = NOW()`,
            [
              row.slug,
              row.name,
              row.nameHi,
              row.phone,
              row.category,
              row.categoryId,
              row.address,
              row.area,
              row.district,
              row.pincode,
              row.lng,
              row.lat,
              row.website,
              row.osmType,
              row.osmId,
            ]
          );
        }
      }

      for (const entry of categoryCounts.values()) {
        summaryRows.push({
          district: dist.nameEn,
          category: entry.category,
          categoryId: entry.categoryId,
          count: entry.count,
        });
      }
    }

    console.log(`\n=== OSM IMPORT SUMMARY (${dryRun ? "DRY RUN" : "SAVED"}) ===`);
    console.table(summaryRows);
    if (dryRun) {
      console.log("\nSample rows (up to 5):");
      console.log(JSON.stringify(sampleRows, null, 2));
    }
  } finally {
    if (pool) await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
