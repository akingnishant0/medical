import { NextRequest, NextResponse } from "next/server";
import { getStore, saveStore } from "@/lib/store";

export async function POST(req: NextRequest) {
  const { campaignId } = (await req.json()) as { campaignId?: string };
  if (!campaignId) return NextResponse.json({ error: "Missing campaignId" }, { status: 400 });
  const state = getStore();
  const campaign = state.adCampaigns.find((c) => c.id === campaignId);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  campaign.clicks += 1;
  saveStore(state);
  return NextResponse.json({ ok: true, clicks: campaign.clicks });
}
