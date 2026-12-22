import { resolveCategoryId, type CategoryId } from "@/config/categories";
import { haversineKm } from "@/lib/geo";

export interface OsmTags {
  [key: string]: string | undefined;
}

export interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: OsmTags;
}

export function mapOsmTagsToCategory(tags: OsmTags | undefined): string {
  if (!tags) return "Other";
  const shop = (tags.shop || "").toLowerCase();
  const amenity = (tags.amenity || "").toLowerCase();
  const healthcare = (tags.healthcare || "").toLowerCase();

  // Medical
  if (
    amenity === "pharmacy" ||
    healthcare === "pharmacy" ||
    ["chemist", "medical_supply", "optician"].includes(shop)
  ) {
    return "Medical";
  }

  // Doctor / Clinic
  if (
    ["hospital", "clinic", "doctors", "dentist"].includes(amenity) ||
    ["doctor", "clinic", "hospital", "dentist", "laboratory", "physiotherapist", "centre"].includes(healthcare) ||
    Boolean(healthcare)
  ) {
    return "Doctor / Clinic";
  }

  // Ambulance station
  if ((tags.emergency || "").toLowerCase() === "ambulance_station") {
    return "Ambulance";
  }

  return "Other";
}

export function extractOsmAddress(tags: OsmTags | undefined, districtName: string): string {
  if (!tags) return districtName;
  if (tags["addr:full"]?.trim()) return tags["addr:full"].trim();
  const parts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:suburb"] || tags["addr:neighbourhood"] || tags["addr:locality"],
    tags["addr:city"] || tags["addr:town"] || tags["addr:village"],
    tags["addr:district"] || districtName,
    tags["addr:postcode"],
  ]
    .map((p) => p?.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : districtName;
}

export function normalizeOsmShopRow(el: OsmElement, districtName: string) {
  const tags = el.tags || {};
  const name = (tags.name || tags["name:en"] || tags["name:hi"] || "").trim();
  if (!name) return null;

  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  const category = mapOsmTagsToCategory(tags);
  const categoryId = resolveCategoryId(category, name);
  const nameHi = tags["name:hi"]?.trim() || null;
  const phone = (tags.phone || tags["contact:phone"] || "").trim() || null;
  const website = (tags.website || tags["contact:website"] || "").trim() || null;
  const pincode = (tags["addr:postcode"] || "").trim() || null;
  const address = extractOsmAddress(tags, districtName);
  const area = (tags["addr:suburb"] || tags["addr:city"] || tags["addr:town"] || districtName).trim();
  const slugBase = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  const slug = `${slugBase || "shop"}-osm-${el.type[0]}${el.id}`;

  return {
    source: "osm" as const,
    osmType: el.type,
    osmId: el.id,
    slug,
    name,
    nameHi,
    category,
    categoryId,
    lat,
    lng,
    address,
    area,
    district: districtName,
    pincode,
    phone,
    website,
    status: "unclaimed" as const,
    planStatus: "none" as const,
  };
}

export function buildDistrictOverpassQuery(districtNameEn: string, lat?: number, lng?: number): string {
  const filter =
    typeof lat === "number" && typeof lng === "number"
      ? `(around:25000,${lat},${lng})`
      : `(area.up)(area.d)`;
  const areaSetup =
    typeof lat === "number" && typeof lng === "number"
      ? ""
      : `area["ISO3166-2"="IN-UP"]->.up;\narea["name"~"${districtNameEn.replace(/"/g, '\\"')}",i]["admin_level"~"4|5|6|8"]->.d;\n`;
  return `[out:json][timeout:60];
${areaSetup}(
  nwr["shop"~"^(chemist|medical_supply|optician)$"]${filter};
  nwr["amenity"~"^(pharmacy|hospital|clinic|doctors|dentist)$"]${filter};
  nwr["healthcare"]${filter};
  nwr["emergency"="ambulance_station"]${filter};
);
out center tags;`;
}

export interface NormalizedOsmShopRow {
  source: "osm";
  osmType: "node" | "way" | "relation";
  osmId: number;
  slug: string;
  name: string;
  nameHi: string | null;
  category: string;
  categoryId: CategoryId;
  lat: number;
  lng: number;
  address: string;
  area: string;
  district: string;
  pincode: string | null;
  phone: string | null;
  website: string | null;
  status: "unclaimed";
  planStatus: "none";
}

/**
 * Deduplicates OSM rows sharing the same normalized name within ~100 m (0.1 km).
 */
export function dedupeOsmRows(rows: NormalizedOsmShopRow[]): NormalizedOsmShopRow[] {
  const kept: NormalizedOsmShopRow[] = [];
  for (const row of rows) {
    const normName = row.name.trim().toLowerCase();
    const isDup = kept.some(
      (k) =>
        k.name.trim().toLowerCase() === normName &&
        haversineKm({ lat: k.lat, lng: k.lng }, { lat: row.lat, lng: row.lng }) <= 0.1
    );
    if (!isDup) kept.push(row);
  }
  return kept;
}
