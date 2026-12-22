"use client";

import { useCallback, useEffect, useState } from "react";
import { UP_DISTRICTS, findUpDistrict } from "@/data/up-districts";
import { INDIA_MAJOR_CITIES } from "@/data/india-cities";
import { haversineKm, parseValidCoords } from "@/lib/geo";
import { DEFAULT_RADIUS_KM, parseRadiusKm } from "@/lib/search-radius";

export interface SavedUserLocation {
  label: string;
  district?: string | null;
  pincode?: string | null;
  lat?: number | null;
  lng?: number | null;
}

const STORAGE_KEY = "dy_user_location_v1";
const LOCATION_EVENT = "dy-location-changed";

export function roundCoord2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function resolveNearestAreaFromCoords(lat: number, lng: number): SavedUserLocation | null {
  const valid = parseValidCoords(lat, lng);
  if (!valid) return null;
  const candidates = [
    ...UP_DISTRICTS.map((d) => ({
      nameHi: d.nameHi,
      nameEn: d.nameEn,
      pincode: d.pincode,
      lat: d.lat,
      lng: d.lng,
    })),
    ...INDIA_MAJOR_CITIES.map((c) => ({
      nameHi: c.nameHi,
      nameEn: c.nameEn,
      pincode: c.pincode,
      lat: c.lat,
      lng: c.lng,
    })),
  ];
  let best = candidates[0];
  let bestKm = Number.POSITIVE_INFINITY;
  for (const d of candidates) {
    const km = haversineKm(valid, { lat: d.lat, lng: d.lng });
    if (km < bestKm) {
      bestKm = km;
      best = d;
    }
  }
  const roundedLat = roundCoord2(valid.lat);
  const roundedLng = roundCoord2(valid.lng);
  if (best && bestKm <= 60) {
    return {
      label: best.nameHi,
      district: best.nameEn,
      pincode: best.pincode,
      lat: roundedLat,
      lng: roundedLng,
    };
  }
  return {
    label: "आपके आसपास",
    district: null,
    pincode: null,
    lat: roundedLat,
    lng: roundedLng,
  };
}

/**
 * Resolves exact 6-digit Indian PIN code + locality/district from GPS coordinates
 * via /api/locations/reverse (OpenStreetMap Nominatim), falling back cleanly to
 * offline city/district matching when unreachable.
 */
export async function reverseGeocodeIndianCoords(
  lat: number,
  lng: number
): Promise<SavedUserLocation | null> {
  const valid = parseValidCoords(lat, lng);
  if (!valid) return null;
  const offline = resolveNearestAreaFromCoords(valid.lat, valid.lng);
  try {
    const res = await fetch(
      `/api/locations/reverse?lat=${encodeURIComponent(valid.lat)}&lng=${encodeURIComponent(valid.lng)}`
    );
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        label?: string;
        district?: string | null;
        pincode?: string | null;
      };
      if (data.ok && (data.pincode || data.district || data.label)) {
        return {
          label: data.label || offline?.label || "आपके आसपास",
          district: data.district || offline?.district || null,
          pincode: data.pincode || offline?.pincode || null,
          lat: roundCoord2(valid.lat),
          lng: roundCoord2(valid.lng),
        };
      }
    }
  } catch {
    // Fall back to offline match
  }
  return offline;
}

export function resolveLocationByQuery(query: string): SavedUserLocation | null {
  const trimmed = query.trim();
  const q = trimmed.toLowerCase();
  if (!q) return null;

  // 1. Exact PIN code match first (UP districts + major Indian cities)
  if (/^\d{6}$/.test(q)) {
    const pinMatch = UP_DISTRICTS.find(
      (d) => d.pincode === q || d.additionalPincodes?.includes(q)
    );
    if (pinMatch) {
      return {
        label: pinMatch.nameHi,
        district: pinMatch.nameEn,
        pincode: q,
        lat: roundCoord2(pinMatch.lat),
        lng: roundCoord2(pinMatch.lng),
      };
    }
    const cityPinMatch = INDIA_MAJOR_CITIES.find((c) => c.pincode === q);
    if (cityPinMatch) {
      return {
        label: cityPinMatch.nameHi,
        district: cityPinMatch.nameEn,
        pincode: q,
        lat: roundCoord2(cityPinMatch.lat),
        lng: roundCoord2(cityPinMatch.lng),
      };
    }
    return { label: `पिनकोड ${q}`, district: null, pincode: q, lat: null, lng: null };
  }

  // 2. Exact district / major city / slug / alias match
  const cityMatch = INDIA_MAJOR_CITIES.find(
    (c) => c.slug === q || c.nameEn.toLowerCase() === q || c.nameHi === trimmed
  );
  if (cityMatch) {
    return {
      label: cityMatch.nameHi,
      district: cityMatch.nameEn,
      pincode: cityMatch.pincode,
      lat: roundCoord2(cityMatch.lat),
      lng: roundCoord2(cityMatch.lng),
    };
  }

  const match = findUpDistrict(trimmed);
  if (match) {
    return {
      label: match.nameHi,
      district: match.nameEn,
      pincode: match.pincode,
      lat: roundCoord2(match.lat),
      lng: roundCoord2(match.lng),
    };
  }

  // 3. Free-text locality fallback
  return { label: trimmed, district: trimmed, pincode: null, lat: null, lng: null };
}

/** Resolves any Indian PIN or city/locality via /api/locations/reverse?q= when not in local table. */
export async function resolveIndianQueryRemote(query: string): Promise<SavedUserLocation | null> {
  const local = resolveLocationByQuery(query);
  if (!local) return null;
  if (local.lat !== null && local.lng !== null) return local;
  try {
    const res = await fetch(`/api/locations/reverse?q=${encodeURIComponent(query.trim())}`);
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        label?: string;
        district?: string | null;
        pincode?: string | null;
        lat?: number;
        lng?: number;
      };
      if (data.ok && typeof data.lat === "number" && typeof data.lng === "number") {
        const valid = parseValidCoords(data.lat, data.lng);
        if (valid) {
          return {
            label: data.label || local.label,
            district: data.district || local.district || null,
            pincode: data.pincode || local.pincode || null,
            lat: roundCoord2(valid.lat),
            lng: roundCoord2(valid.lng),
          };
        }
      }
    }
  } catch {
    // Fall back to local
  }
  return local;
}

export function readSavedLocation(): SavedUserLocation | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedUserLocation;
    if (!parsed || !parsed.label) return null;
    const validCoords = parseValidCoords(parsed.lat, parsed.lng);
    return {
      ...parsed,
      lat: validCoords ? roundCoord2(validCoords.lat) : null,
      lng: validCoords ? roundCoord2(validCoords.lng) : null,
    };
  } catch {
    return null;
  }
}

export function saveUserLocation(loc: SavedUserLocation | null) {
  if (typeof window === "undefined") return;
  if (!loc) {
    window.localStorage.removeItem(STORAGE_KEY);
  } else {
    const validCoords = parseValidCoords(loc.lat, loc.lng);
    const clean: SavedUserLocation = {
      label: loc.label,
      district: loc.district || null,
      pincode: loc.pincode || null,
      lat: validCoords ? roundCoord2(validCoords.lat) : null,
      lng: validCoords ? roundCoord2(validCoords.lng) : null,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  }
  window.dispatchEvent(new Event(LOCATION_EVENT));
}

export function useUserLocation() {
  const [location, setLocation] = useState<SavedUserLocation | null>(() => readSavedLocation());

  useEffect(() => {
    const sync = () => setLocation(readSavedLocation());
    window.addEventListener(LOCATION_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(LOCATION_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setFromCoords = useCallback((lat: number, lng: number) => {
    const resolved = resolveNearestAreaFromCoords(lat, lng);
    if (resolved) saveUserLocation(resolved);
    return resolved;
  }, []);

  const setFromQuery = useCallback((query: string) => {
    const resolved = resolveLocationByQuery(query);
    if (resolved) saveUserLocation(resolved);
    return resolved;
  }, []);

  const forget = useCallback(() => {
    saveUserLocation(null);
  }, []);

  return { location, setFromCoords, setFromQuery, forget };
}

// ---------------------------------------------------------------------------
// Search radius ("कितने किलोमीटर में खोजें"), remembered on this device.
// ---------------------------------------------------------------------------
const RADIUS_KEY = "dy_search_radius_km_v1";
const RADIUS_EVENT = "dy-radius-changed";

/** null = all distances. Unset on first visit -> DEFAULT_RADIUS_KM. */
export function readSearchRadius(): number | null {
  if (typeof window === "undefined") return DEFAULT_RADIUS_KM;
  const raw = window.localStorage.getItem(RADIUS_KEY);
  if (raw === null) return DEFAULT_RADIUS_KM;
  if (raw === "all") return null;
  return parseRadiusKm(raw) ?? DEFAULT_RADIUS_KM;
}

export function saveSearchRadius(km: number | null) {
  if (typeof window === "undefined") return;
  const parsed = parseRadiusKm(km);
  window.localStorage.setItem(RADIUS_KEY, parsed === null ? "all" : String(parsed));
  window.dispatchEvent(new Event(RADIUS_EVENT));
}

export function useSearchRadius() {
  const [radiusKm, setRadiusKm] = useState<number | null>(() => readSearchRadius());
  useEffect(() => {
    const sync = () => setRadiusKm(readSearchRadius());
    window.addEventListener(RADIUS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(RADIUS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return { radiusKm, setRadiusKm: saveSearchRadius };
}

/** Query string for /api/shops with the buyer's area, coordinates and radius. */
export function shopsQuery(
  location: SavedUserLocation | null,
  radiusKm: number | null,
  extra: Record<string, string> = {}
): string {
  const qs = new URLSearchParams(extra);
  if (location?.district) qs.set("district", location.district);
  if (location?.pincode) qs.set("pincode", location.pincode);
  const area = location?.pincode || location?.district;
  if (area) qs.set("area", area);
  const validCoords = parseValidCoords(location?.lat, location?.lng);
  if (validCoords) {
    qs.set("lat", String(validCoords.lat));
    qs.set("lng", String(validCoords.lng));
  }
  qs.set("radiusKm", radiusKm === null ? "all" : String(radiusKm));
  return qs.toString();
}
