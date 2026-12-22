import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedShopSession } from "@/lib/session";
import { findBlockedWords, getCategoryConfig } from "@/config/categories";
import { updateShop } from "@/lib/repo";

export async function POST(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  const shop = auth.shop;
  const cfg = getCategoryConfig(shop.categoryId || shop.category, shop.name);
  const incoming = (body.liveStatus && typeof body.liveStatus === "object" ? body.liveStatus : body) as Record<
    string,
    unknown
  >;
  const merged = { ...(shop.liveStatus || {}), ...incoming };
  const parsed = cfg.liveStatusSchema.safeParse(merged);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "लाइव स्टेटस मान्य नहीं है।", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const blocked = findBlockedWords(cfg.id, incoming);
  if (blocked.length > 0) {
    return NextResponse.json(
      { error: `इन शब्दों का उपयोग मना है: ${blocked.join(", ")}` },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const nextLiveStatus = { ...merged, ...parsed.data };
  await updateShop(shop.id, {
    liveStatus: nextLiveStatus,
    liveStatusUpdatedAt: nowIso,
  });

  return NextResponse.json({
    ok: true,
    liveStatus: nextLiveStatus,
    liveStatusUpdatedAt: nowIso,
  });
}
