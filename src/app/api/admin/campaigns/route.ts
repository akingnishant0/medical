import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore, saveStore, makeId } from "@/lib/store";
import { requireAdminSession } from "@/lib/security";

const campaignSchema = z.object({
  kind: z.literal("campaign"),
  placement: z.enum(["home_banner", "search_results", "assistant_tip", "shop_banner"]),
  title: z.string().min(2),
  titleHi: z.string().optional(),
  body: z.string().min(2),
  imageUrl: z.string().max(1500000).optional(),
  sponsorName: z.string().min(2),
  targetArea: z.string().default("all"),
  targetCategory: z.string().optional(),
  ctaUrl: z.string().default("/shops"),
});

const couponSchema = z.object({
  kind: z.literal("coupon"),
  shopId: z.string().nullable().optional(),
  brand: z.string().nullable().optional(),
  title: z.string().min(2),
  titleHi: z.string().optional(),
  discount: z.string().min(2),
  conditions: z.string().default(""),
  validTill: z.string(),
  code: z.string().min(3).max(20),
});

export async function POST(req: NextRequest) {
  const session = requireAdminSession(req.cookies.get("dy_admin_session")?.value);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let raw: Record<string, unknown>;
  try {
    raw = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const state = getStore();

  if (raw?.kind === "campaign") {
    const parsed = campaignSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid campaign" }, { status: 400 });
    const slot = state.adSlots.find((s) => s.placement === parsed.data.placement) || state.adSlots[0];
    const now = new Date();
    const end = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 30);
    const created = {
      id: makeId("ad"),
      adSlotId: slot.id,
      placement: parsed.data.placement,
      title: parsed.data.title,
      titleHi: parsed.data.titleHi || parsed.data.title,
      body: parsed.data.body,
      imageUrl: parsed.data.imageUrl?.trim() || null,
      ctaLabel: "देखें",
      ctaUrl: parsed.data.ctaUrl,
      sponsorName: parsed.data.sponsorName,
      targetArea: parsed.data.targetArea,
      targetRadiusKm: null,
      targetCategory: parsed.data.targetCategory || null,
      targetItemId: null,
      startAt: now.toISOString(),
      endAt: end.toISOString(),
      impressions: 0,
      clicks: 0,
      active: true,
      createdAt: now.toISOString(),
    };
    state.adCampaigns.push(created);
    saveStore(state);
    return NextResponse.json({ ok: true, campaign: created });
  }

  if (raw?.kind === "coupon") {
    const parsed = couponSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid coupon" }, { status: 400 });
    const created = {
      id: makeId("cpn"),
      shopId: parsed.data.shopId || null,
      brand: parsed.data.brand || null,
      title: parsed.data.title,
      titleHi: parsed.data.titleHi || parsed.data.title,
      discount: parsed.data.discount,
      conditions: parsed.data.conditions,
      validTill: parsed.data.validTill,
      code: parsed.data.code.toUpperCase(),
      active: true,
      createdAt: new Date().toISOString(),
    };
    state.coupons.push(created);
    saveStore(state);
    return NextResponse.json({ ok: true, coupon: created });
  }

  return NextResponse.json({ error: "Unknown kind" }, { status: 400 });
}
