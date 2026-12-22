import type { GeoPoint } from "./types";
import { UP_DISTRICTS, findUpDistrict, isValidUpPincode } from "@/data/up-districts";
import { INDIA_MAJOR_CITIES } from "@/data/india-cities";

export { UP_DISTRICTS, findUpDistrict, isValidUpPincode };

const EARTH_RADIUS_KM = 6371;

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Validates GPS coordinates, rejecting empty strings, NaN/Infinity, out-of-range
 * values, and Null Island (0, 0) uninitialized GPS.
 */
export function parseValidCoords(lat: unknown, lng: unknown): GeoPoint | null {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return null;
  if (typeof lat === "string" && !lat.trim()) return null;
  if (typeof lng === "string" && !lng.trim()) return null;
  const latNum = typeof lat === "number" ? lat : Number(lat);
  const lngNum = typeof lng === "number" ? lng : Number(lng);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return null;
  if (latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) return null;
  if (latNum === 0 && lngNum === 0) return null;
  return { lat: latNum, lng: lngNum };
}

/**
 * Coarse grid cell (~1.1 km resolution) for DPDP Act compliant search logging.
 * Never stores exact buyer GPS coordinates.
 */
export function toCoarseAreaCell(point: GeoPoint | null, areaLabel?: string | null): string {
  const cleanArea = (areaLabel || "general").trim().toLowerCase().replace(/\s+/g, "-");
  if (!point) return cleanArea;
  const cellLat = Math.round(point.lat * 100) / 100;
  const cellLng = Math.round(point.lng * 100) / 100;
  return `${cleanArea}:${cellLat.toFixed(2)},${cellLng.toFixed(2)}`;
}

export interface KnownArea {
  slug: string;
  labelHi: string;
  labelEn: string;
  pincode: string;
  divisionHi?: string;
  divisionEn?: string;
  point: GeoPoint;
}

const EXTRA_DEMO_AREAS: KnownArea[] = [
  {
    slug: "lajpat-nagar",
    labelHi: "लाजपत नगर, दिल्ली",
    labelEn: "Lajpat Nagar, Delhi",
    pincode: "110024",
    point: { lat: 28.5677, lng: 77.2433 },
  },
  {
    slug: "malviya-nagar",
    labelHi: "मालवीय नगर, दिल्ली",
    labelEn: "Malviya Nagar, Delhi",
    pincode: "110017",
    point: { lat: 28.5355, lng: 77.2116 },
  },
  {
    slug: "indiranagar",
    labelHi: "इंदिरानगर, लखनऊ",
    labelEn: "Indiranagar, Lucknow",
    pincode: "226016",
    divisionHi: "लखनऊ",
    divisionEn: "Lucknow",
    point: { lat: 26.8851, lng: 80.9964 },
  },
  {
    slug: "gomti-nagar",
    labelHi: "गोमती नगर, लखनऊ",
    labelEn: "Gomti Nagar, Lucknow",
    pincode: "226010",
    divisionHi: "लखनऊ",
    divisionEn: "Lucknow",
    point: { lat: 26.8496, lng: 81.0005 },
  },
];

/** All 75 Uttar Pradesh districts + major Indian cities + locality presets. */
export const KNOWN_AREAS: KnownArea[] = [
  ...UP_DISTRICTS.map((d) => ({
    slug: d.slug,
    labelHi: `${d.nameHi}, उत्तर प्रदेश`,
    labelEn: `${d.nameEn}, Uttar Pradesh`,
    pincode: d.pincode,
    divisionHi: d.divisionHi,
    divisionEn: d.divisionEn,
    point: { lat: d.lat, lng: d.lng },
  })),
  ...INDIA_MAJOR_CITIES.map((c) => ({
    slug: c.slug,
    labelHi: c.nameHi,
    labelEn: `${c.nameEn}, ${c.stateEn}`,
    pincode: c.pincode,
    divisionHi: c.stateEn,
    divisionEn: c.stateEn,
    point: { lat: c.lat, lng: c.lng },
  })),
  ...EXTRA_DEMO_AREAS,
];

export function resolveAreaOrPincode(query: string): KnownArea {
  const trimmed = query.trim();
  const q = trimmed.toLowerCase();
  const defaultUp = KNOWN_AREAS.find((a) => a.slug === "lucknow") || KNOWN_AREAS[0];
  if (!q) {
    return defaultUp;
  }

  // 1. Exact PIN code match (6-digit) across UP districts (primary + additional) & localities
  if (/^\d{6}$/.test(q)) {
    const exactPinArea = KNOWN_AREAS.find((a) => a.pincode === q);
    if (exactPinArea) return exactPinArea;
    const upByPin = UP_DISTRICTS.find(
      (d) => d.pincode === q || d.additionalPincodes?.includes(q)
    );
    if (upByPin) {
      return {
        slug: upByPin.slug,
        labelHi: `${upByPin.nameHi}, उत्तर प्रदेश`,
        labelEn: `${upByPin.nameEn}, Uttar Pradesh`,
        pincode: q,
        divisionHi: upByPin.divisionHi,
        divisionEn: upByPin.divisionEn,
        point: { lat: upByPin.lat, lng: upByPin.lng },
      };
    }
  }

  // 2. Exact slug or exact locality/district name match
  const exactName = KNOWN_AREAS.find(
    (a) =>
      a.slug === q ||
      a.labelEn.toLowerCase() === q ||
      a.labelHi === trimmed
  );
  if (exactName) return exactName;

  // 3. Smart UP district / alias / 3-digit pincode prefix lookup
  const upMatch = findUpDistrict(trimmed);
  if (upMatch) {
    return {
      slug: upMatch.slug,
      labelHi: `${upMatch.nameHi}, उत्तर प्रदेश`,
      labelEn: `${upMatch.nameEn}, Uttar Pradesh`,
      pincode: upMatch.pincode,
      divisionHi: upMatch.divisionHi,
      divisionEn: upMatch.divisionEn,
      point: { lat: upMatch.lat, lng: upMatch.lng },
    };
  }

  // 4. Partial locality match (e.g. "gomti", "indiranagar")
  const partialLocality = KNOWN_AREAS.find(
    (a) => a.labelEn.toLowerCase().includes(q) || a.labelHi.includes(trimmed)
  );
  if (partialLocality) return partialLocality;

  // 5. UP-first fallback (Lucknow, UP)
  return defaultUp;
}

export function isOpenNow(openingHours: string, now: Date = new Date()): boolean {
  const raw = openingHours.trim();
  if (!raw || raw === "00:00-23:59" || /24\s*[x*×/]?\s*7|24\s*घंटे/i.test(raw)) {
    return true;
  }
  const parts = raw.split("-");
  if (parts.length !== 2) return true;
  const parseMin = (hhmm: string) => {
    const [h, m] = hhmm.trim().split(":").map((n) => Number.parseInt(n, 10));
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
  };
  const open = parseMin(parts[0]);
  const close = parseMin(parts[1]);
  if (open === null || close === null) return true;

  // IST offset (+05:30)
  const istMinutes = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;
  if (close >= open) {
    return istMinutes >= open && istMinutes <= close;
  }
  return istMinutes >= open || istMinutes <= close;
}
