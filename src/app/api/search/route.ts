import { NextRequest, NextResponse } from "next/server";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { getDataBackend, getDb } from "@/db";
import { adCampaign, adSlot, editorialCard } from "@/db/schema";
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
  const areaQuery = req.nextUrl.searchParams.get("area") || "Lajpat Nagar";
  if (getDataBackend() === "supabase") {
    try {
      const db = getDb();
      const now = new Date();
      const [allCards, bannerRows] = await Promise.all([
        db.select().from(editorialCard).where(eq(editorialCard.active, true)),
        db
          .select({ campaign: adCampaign })
          .from(adCampaign)
          .innerJoin(adSlot, eq(adCampaign.adSlotId, adSlot.id))
          .where(
            and(
              eq(adCampaign.active, true),
              eq(adSlot.active, true),
              eq(adSlot.placement, "home_banner"),
              lte(adCampaign.startAt, now),
              gte(adCampaign.endAt, now)
            )
          )
          .limit(1),
      ]);
      const cards = allCards.filter(
        (c) => c.area === "all" || c.area.toLowerCase().includes(areaQuery.toLowerCase())
      );
      const b = bannerRows[0]?.campaign;
      if (b) {
        await db
          .update(adCampaign)
          .set({ impressions: sql`${adCampaign.impressions} + 1` })
          .where(eq(adCampaign.id, b.id));
      }
      return NextResponse.json({
        editorialCards: cards,
        bannerAd: b
          ? {
              ...b,
              placement: "home_banner",
              targetRadiusKm: b.targetRadiusKm ? Number(b.targetRadiusKm) : null,
              startAt: b.startAt.toISOString(),
              endAt: b.endAt.toISOString(),
              impressions: b.impressions + 1,
              label: "प्रायोजित",
            }
          : null,
      });
    } catch {
      return NextResponse.json({ editorialCards: [], bannerAd: null });
    }
  }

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
