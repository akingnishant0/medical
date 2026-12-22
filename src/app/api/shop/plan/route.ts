import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedShopSession } from "@/lib/session";
import { getFeatureFlags } from "@/lib/features";
import { getPlans } from "@/lib/plans/overrides";
import {
  getEffectiveShopPlanRepo,
  listShopPlansRepo,
  submitShopPlanUtrRepo,
} from "@/lib/repo/plans";

export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  }

  const flags = getFeatureFlags();
  const categoryId = auth.shop.categoryId || "other";
  const plans = await getPlans(categoryId, { includeInactive: false });
  const [currentPlan, history] = await Promise.all([
    getEffectiveShopPlanRepo(auth.shop.id),
    listShopPlansRepo(auth.shop.id),
  ]);

  let daysUntilExpiry: number | null = null;
  if (currentPlan?.status === "active" && currentPlan.paidUntil) {
    daysUntilExpiry = Math.ceil(
      (new Date(currentPlan.paidUntil).getTime() - Date.now()) / 86_400_000
    );
  }

  return NextResponse.json({
    featurePaidPlans: flags.FEATURE_PAID_PLANS,
    categoryId,
    plans,
    currentPlan,
    history,
    daysUntilExpiry,
    expiringSoon: daysUntilExpiry !== null && daysUntilExpiry >= 0 && daysUntilExpiry <= 7,
    upiId: process.env.ADMIN_UPI_ID || null,
  });
}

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

  let body: { planId?: string; period?: "monthly" | "yearly"; utr?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  const categoryIdForPlan = auth.shop.categoryId || "other";
  const res = await submitShopPlanUtrRepo({
    shopId: auth.shop.id,
    categoryId: categoryIdForPlan,
    plans: await getPlans(categoryIdForPlan, { includeInactive: false }),
    planId: String(body.planId || ""),
    period: body.period === "yearly" ? "yearly" : "monthly",
    utr: String(body.utr || ""),
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  return NextResponse.json(
    {
      ok: true,
      record: res.record,
      messageHi: "UTR दर्ज हो गया है — एडमिन सत्यापन के बाद प्लान चालू होगा।",
    },
    { status: 201 }
  );
}
