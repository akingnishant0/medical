import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDataBackend, getPool } from "@/db";
import { getStore, saveStore, makeId } from "@/lib/store";
import { requireAdminSession } from "@/lib/security";
import { parseCsvRecords } from "@/lib/csv";
import { resolveAreaOrPincode } from "@/lib/geo";
import { resolveCategoryId } from "@/config/categories";
import {
  buildDistrictOverpassQuery,
  dedupeOsmRows,
  normalizeOsmShopRow,
  type OsmElement,
} from "@/lib/osm";
import { recordAdminAuditLogRepo } from "@/lib/repo";

type DirectoryPreset = "janaushadhi" | "davaindia" | "medkart" | "hospital" | "medical";

interface UnclaimedRow {
  slug: string;
  name: string;
  ownerName: string;
  phone: string;
  category: string;
  categoryId: string;
  address: string;
  area: string;
  district: string;
  pincode: string | null;
  state: string;
  lat: number;
  lng: number;
  osmType: string;
  osmId: number;
  pharmacyType: "retail" | "hospital" | null;
}

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
];

function deterministicBigInt(seed: string): number {
  const hex = crypto.createHash("sha1").update(seed).digest("hex").slice(0, 12);
  return Number.parseInt(hex, 16);
}

function makeSlug(name: string, suffix: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 38);
  return `${base || "listing"}-${suffix}`;
}

async function insertUnclaimedRows(rows: UnclaimedRow[]): Promise<{ inserted: number; skipped: number }> {
  if (rows.length === 0) return { inserted: 0, skipped: 0 };

  if (getDataBackend() === "supabase") {
    const pool = getPool();
    let inserted = 0;
    let skipped = 0;

    for (const r of rows) {
      const res = await pool.query(
        `INSERT INTO public.shop (
          slug, name, owner_name, phone, category, category_id,
          address, area, district, pincode, state, location,
          status, plan_status, pharmacy_type, source, osm_type, osm_id, onboarding_checklist
        )
        SELECT
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11, ST_SetSRID(ST_MakePoint($12, $13), 4326),
          'unclaimed', 'pending_verification', $14, 'osm', $15, $16,
          '{"created":false,"consent":false,"fastMovers":false,"firstStockUpdate":false,"qrPrinted":false}'::jsonb
        WHERE NOT EXISTS (
          SELECT 1 FROM public.shop WHERE osm_type = $15 AND osm_id = $16
        )
        ON CONFLICT (slug) DO NOTHING`,
        [
          r.slug,
          r.name,
          r.ownerName,
          r.phone,
          r.category,
          r.categoryId,
          r.address,
          r.area,
          r.district,
          r.pincode,
          r.state,
          r.lng,
          r.lat,
          r.pharmacyType,
          r.osmType,
          r.osmId,
        ]
      );
      if ((res.rowCount || 0) > 0) inserted += 1;
      else skipped += 1;
    }

    return { inserted, skipped };
  }

  const state = getStore();
  const now = new Date().toISOString();
  let inserted = 0;
  let skipped = 0;
  for (const r of rows) {
    const dup = state.shops.some(
      (s) =>
        s.slug === r.slug ||
        (s.name.trim().toLowerCase() === r.name.trim().toLowerCase() &&
          s.area.trim().toLowerCase() === r.area.trim().toLowerCase())
    );
    if (dup) {
      skipped += 1;
      continue;
    }
    state.shops.push({
      id: makeId("shop"),
      slug: r.slug,
      shortId: Math.random().toString(36).slice(2, 8),
      name: r.name,
      ownerName: r.ownerName,
      phone: r.phone,
      email: null,
      passwordHash: null,
      category: r.category,
      categoryId: r.categoryId,
      address: r.address,
      area: r.area,
      pincode: r.pincode,
      location: { lat: r.lat, lng: r.lng },
      openingHours: "09:00-21:00",
      homeDelivery: false,
      deliveryRadiusKm: 0,
      status: "unclaimed",
      planStatus: "pending_verification",
      verificationRejectionReason: null,
      paidUntil: null,
      source: "osm",
      pharmacyType: r.pharmacyType,
      onboardingChecklist: {
        created: false,
        consent: false,
        fastMovers: false,
        firstStockUpdate: false,
        qrPrinted: false,
      },
      morningCheckinTime: "08:30",
      lowStockThreshold: 5,
      consentAt: null,
      createdAt: now,
      updatedAt: now,
    });
    inserted += 1;
  }
  saveStore(state);
  return { inserted, skipped };
}

export interface DirectoryMapping {
  name: string;
  address: string;
  area: string;
  state: string;
  pincode: string;
  lat: string;
  lng: string;
  code: string;
  category: string;
}

function findColName(header: string[], aliases: string[]): string {
  const norm = header.map((h) => h.replace(/\s+/g, " ").trim().toLowerCase());
  for (const a of aliases) {
    const idx = norm.indexOf(a);
    if (idx >= 0) return header[idx];
  }
  for (const a of aliases) {
    const idx = norm.findIndex((x) => x.includes(a));
    if (idx >= 0) return header[idx];
  }
  return "";
}

function autoGuessDirectoryMapping(header: string[]): DirectoryMapping {
  return {
    code: findColName(header, ["kendra code", "kendra_code", "store code", "code", "nin", "id", "sr no"]),
    name: findColName(header, [
      "kendra name", "store name", "hospital name", "facility name", "pharmacy name",
      "clinic name", "firm name", "business name", "shop name", "outlet name", "title", "name", "pmbjk name",
    ]) || header[0] || "",
    address: findColName(header, ["address", "full address", "street", "location", "addr"]),
    area: findColName(header, ["district", "city", "town", "area", "locality", "taluka", "block", "district name"]),
    state: findColName(header, ["state", "state name", "pradesh"]),
    pincode: findColName(header, ["pincode", "pin code", "pin", "postal code", "zip", "postcode"]),
    lat: findColName(header, ["lat", "latitude", "y"]),
    lng: findColName(header, ["lng", "lon", "long", "longitude", "x"]),
    category: findColName(header, ["category", "type", "facility type", "vertical", "segment"]),
  };
}

function parseCsvDirectoryRows(
  csvText: string,
  preset: DirectoryPreset,
  customMapping?: Partial<DirectoryMapping>
): UnclaimedRow[] {
  const records = parseCsvRecords(csvText).filter((r) => r.some((c) => c.trim() !== ""));
  if (records.length < 2) return [];
  const header = records[0];
  const guessed = autoGuessDirectoryMapping(header);
  const m: DirectoryMapping = {
    code: customMapping?.code ?? guessed.code,
    name: customMapping?.name ?? guessed.name,
    address: customMapping?.address ?? guessed.address,
    area: customMapping?.area ?? guessed.area,
    state: customMapping?.state ?? guessed.state,
    pincode: customMapping?.pincode ?? guessed.pincode,
    lat: customMapping?.lat ?? guessed.lat,
    lng: customMapping?.lng ?? guessed.lng,
    category: customMapping?.category ?? guessed.category,
  };
  const colIdx = (colName: string) => (colName ? header.indexOf(colName) : -1);

  const cCode = colIdx(m.code);
  const cName = colIdx(m.name);
  const cAddr = colIdx(m.address);
  const cArea = colIdx(m.area);
  const cState = colIdx(m.state);
  const cPin = colIdx(m.pincode);
  const cLat = colIdx(m.lat);
  const cLng = colIdx(m.lng);
  const cCat = colIdx(m.category);

  const out: UnclaimedRow[] = [];
  for (const r of records.slice(1).slice(0, 2000)) {
    const code = (cCode >= 0 ? r[cCode] : "").trim();
    const rawName = (cName >= 0 ? r[cName] : "").trim();
    const name =
      rawName ||
      (preset === "janaushadhi" && code
        ? `Pradhan Mantri Bhartiya Janaushadhi Kendra (${code})`
        : preset === "davaindia" && code
          ? `DavaIndia Generic Pharmacy (${code})`
          : preset === "medkart" && code
            ? `Medkart Pharmacy (${code})`
            : "");
    if (!name) continue;

    const area = (cArea >= 0 ? r[cArea] : "").trim() || "Uttar Pradesh";
    const state = (cState >= 0 ? r[cState] : "").trim() || "Uttar Pradesh";
    const pinDigits = (cPin >= 0 ? r[cPin] : "").replace(/\D/g, "");
    const pincode = pinDigits.length === 6 ? pinDigits : null;
    const address = (cAddr >= 0 ? r[cAddr] : "").trim() || `${name}, ${area}`;
    const latNum = cLat >= 0 ? Number.parseFloat(r[cLat]) : Number.NaN;
    const lngNum = cLng >= 0 ? Number.parseFloat(r[cLng]) : Number.NaN;
    const fallback = resolveAreaOrPincode(pincode || area);

    const rawCategory = (cCat >= 0 ? r[cCat] : "").trim();
    const category =
      rawCategory ||
      (preset === "hospital"
        ? "Hospital"
        : preset === "janaushadhi" || preset === "davaindia" || preset === "medkart" || preset === "medical"
          ? "Medical"
          : "Medical");
    const categoryId = preset === "hospital" ? "health" : resolveCategoryId(category, name);

    const osmType =
      preset === "janaushadhi"
        ? "pmbjk"
        : preset === "davaindia"
          ? "davaindia"
          : preset === "medkart"
            ? "medkart"
            : preset === "hospital"
              ? "gov_hosp"
              : "csv";
    const osmId = deterministicBigInt(`${osmType}|${code || name}|${area}|${pincode || ""}`);

    out.push({
      slug: makeSlug(name, String(osmId).slice(-6)),
      name,
      ownerName:
        preset === "janaushadhi"
          ? "Jan Aushadhi Kendra"
          : preset === "davaindia"
            ? "DavaIndia Pharmacy"
            : preset === "medkart"
              ? "Medkart Pharmacy"
              : preset === "hospital"
                ? "Hospital Administration"
                : "Store Owner",
      phone: `unclaimed-${osmType}-${osmId}`,
      category,
      categoryId,
      address,
      area,
      district: area,
      pincode: pincode || fallback.pincode,
      state,
      lat: Number.isFinite(latNum) ? latNum : fallback.point.lat,
      lng: Number.isFinite(lngNum) ? lngNum : fallback.point.lng,
      osmType,
      osmId,
      pharmacyType: categoryId === "medical" ? "retail" : null,
    });
  }
  return out;
}

export async function POST(req: NextRequest) {
  const session = requireAdminSession(req.cookies.get("dy_admin_session")?.value);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: {
    action?: string;
    preset?: DirectoryPreset;
    csvText?: string;
    mapping?: Partial<DirectoryMapping>;
    district?: string;
    lat?: number;
    lng?: number;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.action === "preview_csv") {
    const records = parseCsvRecords(String(body.csvText || "")).filter((r) => r.some((c) => c.trim() !== ""));
    if (records.length < 2) {
      return NextResponse.json({ error: "CSV खाली है या हेडर के बाद कोई पंक्ति नहीं है।" }, { status: 400 });
    }
    const headers = records[0];
    const mapping = autoGuessDirectoryMapping(headers);
    const sampleRows = records.slice(1, 4).map((r) => {
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = r[i] || "";
      });
      return obj;
    });
    return NextResponse.json({
      ok: true,
      headers,
      mapping,
      sampleRows,
      totalRows: records.length - 1,
    });
  }

  if (body.action === "import_csv") {
    const preset: DirectoryPreset =
      body.preset === "janaushadhi" ||
      body.preset === "davaindia" ||
      body.preset === "medkart" ||
      body.preset === "hospital" ||
      body.preset === "medical"
        ? body.preset
        : "medical";
    const csvText = String(body.csvText || "");
    const rows = parseCsvDirectoryRows(csvText, preset, body.mapping);
    if (rows.length === 0) {
      return NextResponse.json(
        { error: "CSV में कोई वैध पंक्ति नहीं मिली (कम से कम Name / District कॉलम ज़रूरी है)।" },
        { status: 400 }
      );
    }
    const result = await insertUnclaimedRows(rows);
    await recordAdminAuditLogRepo({
      adminId: session.userId,
      action: "directory_csv_import",
      targetType: "shop",
      targetId: preset,
      meta: { total: rows.length, ...result },
    }).catch(() => {});
    return NextResponse.json({ ok: true, total: rows.length, ...result });
  }

  if (body.action === "fetch_osm") {
    const district = String(body.district || "").trim();
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!district || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json({ error: "District, lat, and lng required" }, { status: 400 });
    }

    const query = buildDistrictOverpassQuery(district, lat, lng);
    let elements: OsmElement[] = [];
    let lastError = "";
    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        const resp = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
            "User-Agent": "MediList-AdminImporter/1.0",
          },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(25_000),
        });
        if (!resp.ok) {
          lastError = `Overpass HTTP ${resp.status}`;
          continue;
        }
        const data = (await resp.json()) as { elements?: OsmElement[] };
        elements = data.elements || [];
        lastError = "";
        break;
      } catch (e) {
        lastError = e instanceof Error ? e.message : "Overpass request failed";
      }
    }

    if (lastError && elements.length === 0) {
      return NextResponse.json({ error: `OpenStreetMap fetch failed: ${lastError}` }, { status: 502 });
    }

    const normalized = dedupeOsmRows(
      elements
        .map((el) => normalizeOsmShopRow(el, district))
        .filter((r): r is NonNullable<typeof r> => r !== null && r.categoryId !== "other")
    );

    const rows: UnclaimedRow[] = normalized.map((r) => ({
      slug: r.slug,
      name: r.name,
      ownerName: r.name,
      phone: r.phone || `unclaimed-osm-${r.osmType[0]}${r.osmId}`,
      category: r.category,
      categoryId: r.categoryId,
      address: r.address,
      area: r.area,
      district: r.district,
      pincode: r.pincode,
      state: "Uttar Pradesh",
      lat: r.lat,
      lng: r.lng,
      osmType: r.osmType,
      osmId: r.osmId,
      pharmacyType: r.categoryId === "medical" ? "retail" : null,
    }));

    const result = await insertUnclaimedRows(rows);
    await recordAdminAuditLogRepo({
      adminId: session.userId,
      action: "directory_osm_fetch",
      targetType: "shop",
      targetId: district,
      meta: { fetched: rows.length, ...result },
    }).catch(() => {});

    return NextResponse.json({ ok: true, fetched: rows.length, ...result });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
