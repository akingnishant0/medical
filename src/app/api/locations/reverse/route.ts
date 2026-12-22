import { NextRequest, NextResponse } from "next/server";
import { parseValidCoords } from "@/lib/geo";
import { checkRateLimit } from "@/lib/security";

interface NominatimAddress {
  postcode?: string;
  suburb?: string;
  neighbourhood?: string;
  village?: string;
  town?: string;
  city?: string;
  county?: string;
  state_district?: string;
  state?: string;
}

interface NominatimResult {
  lat?: string;
  lon?: string;
  display_name?: string;
  address?: NominatimAddress;
}

function pickLocality(addr?: NominatimAddress): string | null {
  if (!addr) return null;
  const part =
    addr.suburb ||
    addr.neighbourhood ||
    addr.town ||
    addr.village ||
    addr.city ||
    addr.state_district ||
    addr.county ||
    null;
  const district = addr.city || addr.state_district || addr.county || null;
  if (part && district && part.toLowerCase() !== district.toLowerCase()) {
    return `${part}, ${district}`;
  }
  return part || district || addr.state || null;
}

/**
 * Pan-India reverse & forward geocoder using OpenStreetMap Nominatim.
 * Resolves exact 6-digit Indian PIN code + locality/district/state for any GPS
 * coordinates or Indian PIN/city query. Falls back gracefully on timeout/offline.
 */
export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`geo:${ip}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const latParam = req.nextUrl.searchParams.get("lat");
  const lngParam = req.nextUrl.searchParams.get("lng");
  const qParam = req.nextUrl.searchParams.get("q")?.trim() || "";

  const coords = parseValidCoords(latParam, lngParam);
  if (coords) {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.lat}&lon=${coords.lng}&addressdetails=1&accept-language=en`;
      const res = await fetch(url, {
        headers: { "User-Agent": `MedicalApp/1.0 (${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"})` },
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const data = (await res.json()) as NominatimResult;
        const addr = data.address;
        const pin = addr?.postcode?.replace(/\D/g, "").slice(0, 6) || null;
        const label = pickLocality(addr);
        const district = addr?.city || addr?.town || addr?.state_district || addr?.county || null;
        return NextResponse.json({
          ok: true,
          label: label || district || "आपके आसपास",
          district,
          state: addr?.state || null,
          pincode: pin && /^\d{6}$/.test(pin) ? pin : null,
          lat: Number(coords.lat.toFixed(5)),
          lng: Number(coords.lng.toFixed(5)),
        });
      }
    } catch {
      // Fall through to graceful fallback response
    }
    return NextResponse.json({ ok: false }, { status: 200 });
  }

  if (qParam) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&addressdetails=1&limit=1&accept-language=en&q=${encodeURIComponent(
        qParam
      )}`;
      const res = await fetch(url, {
        headers: { "User-Agent": `MedicalApp/1.0 (${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"})` },
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const list = (await res.json()) as NominatimResult[];
        const first = list[0];
        const parsed = first ? parseValidCoords(first.lat, first.lon) : null;
        if (first && parsed) {
          const addr = first.address;
          const pin =
            (/^\d{6}$/.test(qParam) ? qParam : addr?.postcode?.replace(/\D/g, "").slice(0, 6)) || null;
          const district = addr?.city || addr?.town || addr?.state_district || addr?.county || qParam;
          const label = pickLocality(addr) || district;
          return NextResponse.json({
            ok: true,
            label,
            district,
            state: addr?.state || null,
            pincode: pin && /^\d{6}$/.test(pin) ? pin : null,
            lat: Number(parsed.lat.toFixed(5)),
            lng: Number(parsed.lng.toFixed(5)),
          });
        }
      }
    } catch {
      // Fall through
    }
    return NextResponse.json({ ok: false }, { status: 200 });
  }

  return NextResponse.json({ error: "lat/lng or q required" }, { status: 400 });
}
