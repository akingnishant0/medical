import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminCapability, isGuardResponse, recordAdminChange } from "@/lib/admin/guard";
import { findShopById, listPaymentSubmissions, listShops, reviewPaymentSubmissionRepo, updateShop } from "@/lib/repo";
import {
  extendShopPlanByAdminRepo,
  listAllShopPlansForAdminRepo,
  suspendShopPlanByAdminRepo,
  verifyShopPlanUtrRepo,
} from "@/lib/repo/plans";

const DAY = 86_400_000;

export async function GET(req: NextRequest) {
  const admin = requireAdminCapability(req, "view");
  if (isGuardResponse(admin)) return admin;

  const now = Date.now();
  const [shops, listingPayments, shopPlans] = await Promise.all([
    listShops(),
    listPaymentSubmissions(),
    listAllShopPlansForAdminRepo(),
  ]);
  const shopById = new Map(shops.map((s) => [s.id, s]));

  const planQueue = shopPlans
    .filter((p) => p.status === "payment_submitted")
    .map((p) => ({
      source: "plan" as const,
      id: p.id,
      shopId: p.shopId,
      shopName: shopById.get(p.shopId)?.name || p.shopId,
      categoryId: shopById.get(p.shopId)?.categoryId || "other",
      planId: p.planId,
      period: p.period,
      amountInr: p.amountInr,
      utr: p.utr || null,
      ageDays: Math.floor((now - new Date(p.createdAt).getTime()) / DAY),
      createdAt: p.createdAt,
    }));

  const listingQueue = listingPayments
    .filter((p) => p.status === "pending")
    .map((p) => ({
      source: "listing" as const,
      id: p.id,
      shopId: p.shopId,
      shopName: shopById.get(p.shopId)?.name || p.shopId,
      categoryId: shopById.get(p.shopId)?.categoryId || "other",
      planId: "listing_99",
      period: "monthly" as const,
      amountInr: p.amount,
      utr: p.utr,
      ageDays: Math.floor((now - new Date(p.createdAt).getTime()) / DAY),
      createdAt: p.createdAt,
    }));

  const expiringSoon = shops
    .filter((s) => s.status !== "deleted" && s.planStatus === "active" && s.paidUntil)
    .map((s) => ({
      shopId: s.id,
      shopName: s.name,
      categoryId: s.categoryId || "other",
      paidUntil: String(s.paidUntil),
      daysLeft: Math.ceil((new Date(String(s.paidUntil)).getTime() - now) / DAY),
    }))
    .filter((s) => s.daysLeft >= 0 && s.daysLeft <= 7)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  return NextResponse.json({
    queue: [...planQueue, ...listingQueue].sort((a, b) => b.ageDays - a.ageDays),
    expiringSoon,
  });
}

const verifySchema = z.object({
  action: z.literal("verify"),
  source: z.enum(["plan", "listing"]),
  id: z.string().min(1),
  decision: z.enum(["approve", "reject"]),
  reason: z.string().max(300).optional(),
});
const extendSchema = z.object({
  action: z.literal("extend"),
  shopId: z.string().min(1),
  days: z.number().int().min(1).max(366),
  reason: z.string().trim().min(3).max(300),
});
const suspendSchema = z.object({
  action: z.literal("suspend"),
  shopId: z.string().min(1),
  reason: z.string().trim().min(3).max(300),
});
const bodySchema = z.discriminatedUnion("action", [verifySchema, extendSchema, suspendSchema]);

export async function POST(req: NextRequest) {
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध। कारण लिखना ज़रूरी है।" }, { status: 400 });
  }

  if (body.action === "verify") {
    const admin = requireAdminCapability(req, "verify_payments");
    if (isGuardResponse(admin)) return admin;
    if (body.decision === "reject" && !body.reason?.trim()) {
      return NextResponse.json({ error: "रिजेक्ट करने का कारण लिखें।" }, { status: 400 });
    }
    if (body.source === "plan") {
      const before = (await listAllShopPlansForAdminRepo()).find((p) => p.id === body.id);
      if (!before) return NextResponse.json({ error: "भुगतान रिकॉर्ड नहीं मिला।" }, { status: 404 });
      if (before.status !== "payment_submitted") {
        return NextResponse.json({ error: "यह भुगतान पहले ही जाँचा जा चुका है।" }, { status: 409 });
      }
      const oldStatus = before.status;
      const res = await verifyShopPlanUtrRepo({
        planRecordId: body.id,
        decision: body.decision,
        adminId: admin.session.userId,
        reason: body.reason,
      });
      if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
      await recordAdminChange({
        admin,
        action: body.decision === "approve" ? "plan_utr_approve" : "plan_utr_reject",
        targetType: "shop_plan",
        targetId: res.record.id,
        oldValue: { status: oldStatus },
        newValue: { status: res.record.status, paidUntil: res.record.paidUntil },
        reason: body.reason,
      });
      return NextResponse.json({ ok: true, record: res.record });
    }
    const res = await reviewPaymentSubmissionRepo({
      paymentId: body.id,
      decision: body.decision,
      reviewedBy: admin.session.userId,
      reason: body.reason,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    await recordAdminChange({
      admin,
      action: body.decision === "approve" ? "listing_utr_approve" : "listing_utr_reject",
      targetType: "payment_submission",
      targetId: body.id,
      oldValue: { status: "pending" },
      newValue: { status: body.decision === "approve" ? "approved" : "rejected", paidUntil: res.paidUntil },
      reason: body.reason,
    });
    return NextResponse.json({ ok: true, paidUntil: res.paidUntil });
  }

  const admin = requireAdminCapability(req, "extend_or_suspend_plan");
  if (isGuardResponse(admin)) return admin;
  const shop = await findShopById(body.shopId);
  if (!shop) return NextResponse.json({ error: "दुकान नहीं मिली।" }, { status: 404 });

  if (body.action === "extend") {
    const res = await extendShopPlanByAdminRepo({
      shopId: shop.id,
      days: body.days,
      adminId: admin.session.userId,
      reason: body.reason,
    });
    let oldUntil: string | null = shop.paidUntil ? String(shop.paidUntil) : null;
    let newUntil: string;
    if (res.ok) {
      oldUntil = res.oldPaidUntil;
      newUntil = res.record.paidUntil!;
      await updateShop(shop.id, { planStatus: "active", paidUntil: newUntil.slice(0, 10) });
    } else {
      // Shop on the ₹99 listing plan only (no shop_plan row): move shop.paid_until.
      const base = Math.max(Date.now(), oldUntil ? new Date(oldUntil).getTime() : 0);
      newUntil = new Date(base + body.days * 86_400_000).toISOString().slice(0, 10);
      await updateShop(shop.id, { planStatus: "active", paidUntil: newUntil });
    }
    await recordAdminChange({
      admin,
      action: "plan_extend",
      targetType: "shop",
      targetId: shop.id,
      oldValue: { paidUntil: oldUntil },
      newValue: { paidUntil: newUntil, days: body.days },
      reason: body.reason,
    });
    return NextResponse.json({ ok: true, paidUntil: newUntil });
  }

  const oldStatus = shop.planStatus || null;
  const res = await suspendShopPlanByAdminRepo({ shopId: shop.id, adminId: admin.session.userId, reason: body.reason });
  await updateShop(shop.id, { planStatus: "expired" });
  await recordAdminChange({
    admin,
    action: "plan_suspend",
    targetType: "shop",
    targetId: shop.id,
    oldValue: { planStatus: oldStatus },
    newValue: { planStatus: "expired", shopPlanStatus: res.ok ? "suspended" : null },
    reason: body.reason,
  });
  return NextResponse.json({ ok: true });
}
