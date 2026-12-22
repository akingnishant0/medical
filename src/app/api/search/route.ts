import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDataBackend } from "@/db";
import { runBuyerListSearch } from "@/lib/search";
import { parseValidCoords, resolveAreaOrPincode } from "@/lib/geo";
import { parseRadiusKm } from "@/lib/search-radius";
import { checkRateLimit, sanitizeText } from "@/lib/security";
import { getStore, saveStore } from "@/lib/store";

const searchSchema = z.object({
  rawList: z.string().min(1).max(1000),
  areaQuery: z.string().max(100).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  buyerId: z.string().max(64).optional(),
  radiusKm: z.union([z.number(), z.string().max(10), z.null()]).optional(),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`search:${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many searches, please wait a moment." }, { status: 429 });
  }

  const raw = await req.json();
  const parsed = searchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid search input" }, { status: 400 });
  }

  const validCoords = parseValidCoords(parsed.data.lat, parsed.data.lng);
  const resolvedArea = resolveAreaOrPincode(parsed.data.areaQuery || "");
  const location = validCoords ?? resolvedArea.point;

  const result = await runBuyerListSearch({
    rawList: sanitizeText(parsed.data.rawList, 800),
    location,
    areaLabel: resolvedArea.labelEn,
    buyerId: parsed.data.buyerId || null,
    // Distance filter only when the buyer's place is known (valid coords or areaQuery); otherwise no hidden shops.
    radiusKm:
      validCoords !== null || Boolean(parsed.data.areaQuery?.trim())
        ? parseRadiusKm(parsed.data.radiusKm)
        : null,
  });

  return NextResponse.json(result);
}

/** Public home area feed (editorial cards + home banner sponsored ad slot). */
export async function GET(req: NextRequest) {
  if (getDataBackend() === "supabase") {
    return NextResponse.json({ editorialCards: [], bannerAd: null });
  }

  const areaQuery = req.nextUrl.searchParams.get("area") || "Lajpat Nagar";
  let state;
  try {
    state = getStore();
  } catch {
    return NextResponse.json({ editorialCards: [], bannerAd: null });
  }
  const nowIso = new Date().toISOString();

  const cards = state.editorialCards.filter(
    (c) =>
      c.active &&
      (c.area === "all" || c.area.toLowerCase().includes(areaQuery.toLowerCase()))
  );

  const bannerAd = state.adCampaigns.find(
    (a) =>
      a.active &&
      a.placement === "home_banner" &&
      a.startAt <= nowIso &&
      a.endAt >= nowIso
  );

  if (bannerAd && getDataBackend() !== "supabase") {
    bannerAd.impressions += 1;
    try {
      saveStore(state);
    } catch {
      // Ignore read-only filesystem errors in serverless environments
    }
  }

  return NextResponse.json({
    editorialCards: cards,
    bannerAd: bannerAd ? { ...bannerAd, label: "प्रायोजित" } : null,
  });
}
