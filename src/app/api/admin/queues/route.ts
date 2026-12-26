import { NextRequest, NextResponse } from "next/server";
import { getDataBackend } from "@/db";
import {
  deleteShopRepo,
  deleteWholesalerRepo,
  findShopById,
  findWholesalerByIdRepo,
  listAllShopDocumentsRepo,
  listPaymentSubmissions,
  listShops,
  listWholesalersRepo,
  purgeExpiredShopTrashRepo,
  purgeExpiredWholesalerTrashRepo,
  recordAdminAuditLogRepo,
  restoreShopRepo,
  restoreWholesalerRepo,
  reviewWholesalerComplianceRepo,
  reviewPaymentSubmissionRepo,
  softDeleteShopRepo,
  softDeleteWholesalerRepo,
  updateShop,
  type ShopTrashMeta,
} from "@/lib/repo";
import { getStore, saveStore, makeId } from "@/lib/store";
import { verifySessionToken } from "@/lib/security";
import { freeTrialEndDate, isPaidUntilCurrent } from "@/lib/compliance";
import {
  emptyWholesalerCompliance,
  missingComplianceItems,
  wholesalerDealsInMedicine,
} from "@/lib/wholesaler-compliance";

function requireAdmin(req: NextRequest) {
  const session = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
  if (
    !session ||
    (session.role !== "admin" &&
      session.role !== "ops" &&
      session.role !== "owner" &&
      session.role !== "reviewer")
  ) {
    return null;
  }
  return session;
}

export async function GET(req: NextRequest) {
  let session;
  try {
    session = requireAdmin(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await Promise.all([
    purgeExpiredShopTrashRepo().catch(() => 0),
    purgeExpiredWholesalerTrashRepo().catch(() => 0),
  ]);

  const [allShopsIncludingDeleted, payments, allDocs, allWholesalersIncludingDeleted] = await Promise.all([
    listShops(true),
    listPaymentSubmissions(),
    listAllShopDocumentsRepo().catch(() => []),
    listWholesalersRepo(true).catch(() => []),
  ]);
  const allShops = allShopsIncludingDeleted.filter((s) => s.status !== "deleted");
  const trashedShopRows = allShopsIncludingDeleted.filter((s) => s.status === "deleted");
  const allWholesalers = allWholesalersIncludingDeleted.filter((w) => !w.deletedAt);
  const trashedWholesalerRows = allWholesalersIncludingDeleted.filter((w) => Boolean(w.deletedAt));
  const nowMs = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const trashDaysMs = 30 * dayMs;
  const state = getDataBackend() === "supabase" ? null : getStore();
  const docsByShop = new Map<string, number>();
  for (const d of allDocs) docsByShop.set(d.shopId, (docsByShop.get(d.shopId) || 0) + 1);

  const shops = allShops
    .filter((s) => s.status !== "deleted" && s.status !== "unclaimed")
    .map((s) => ({
      id: s.id,
      slug: s.slug || s.id,
      name: s.name,
      ownerName: s.ownerName,
      phone: s.phone,
      category: s.category,
      area: s.area,
      planStatus: s.planStatus || (s.status === "active" ? "active" : "pending_verification"),
      verificationRejectionReason: s.verificationRejectionReason || null,
      paidUntil: s.paidUntil || null,
      customDomain: s.customDomain || null,
      domainStatus: s.domainStatus || "none",
      documentsCount: docsByShop.get(s.id) || 0,
    }));

  const shopNameMap = new Map(allShopsIncludingDeleted.map((s) => [s.id, s.name]));
  const paymentQueue = payments.map((p) => ({
    ...p,
    shopName: shopNameMap.get(p.shopId) || p.shopId,
  }));

  const catalogSubmissions = ((state && state.catalogSubmissions) || []).map((c) => ({
    ...c,
    shopName: shopNameMap.get(c.shopId) || c.shopId,
  }));

  // Wholesalers whose licence / GSTIN / photos wait for an admin check.
  const wholesalerComplianceQueue = allWholesalers
    .map((w) => ({ w, c: w.compliance || emptyWholesalerCompliance() }))
    .filter(({ c }) => c.status === "submitted")
    .map(({ w, c }) => {
      const medicine = wholesalerDealsInMedicine(w.categories);
      return {
        id: w.id,
        name: w.name,
        phone: w.phone,
        area: w.area,
        categories: w.categories,
        medicine,
        drugLicense20b: c.drugLicense20b,
        drugLicense21b: c.drugLicense21b,
        drugLicenseValidTill: c.drugLicenseValidTill,
        gstin: c.gstin,
        licenceHolderName: c.licenceHolderName,
        pharmacistName: c.pharmacistName,
        pharmacistRegNo: c.pharmacistRegNo,
        address: c.address,
        pincode: c.pincode,
        submittedAt: c.submittedAt,
        vendorPhotoUrl: c.vendorPhotoPath ? `/api/wholesaler/photo/${encodeURIComponent(w.id)}/vendor` : null,
        licencePhotoUrl: c.licencePhotoPath ? `/api/wholesaler/photo/${encodeURIComponent(w.id)}/licence` : null,
        missing: missingComplianceItems(c, medicine),
      };
    });

  return NextResponse.json({
    wholesalerComplianceQueue,
    verificationQueue: shops.filter(
      (s) =>
        s.planStatus === "pending_verification" ||
        s.planStatus === "rejected" ||
        !s.planStatus ||
        String(s.planStatus) === "none"
    ),
    paymentQueue,
    catalogQueue: catalogSubmissions,
    allShops: shops,
    allWholesalers: allWholesalers.map((w) => ({
      id: w.id,
      name: w.name,
      phone: w.phone,
      area: w.area,
      categories: w.categories,
      delivers: w.delivers,
      complianceStatus: w.compliance?.status || "not_submitted",
    })),
    trashShops: trashedShopRows.map((s) => {
      const trash = (s.profile as { _trash?: ShopTrashMeta } | undefined)?._trash;
      const deletedAt = trash?.deletedAt || s.updatedAt;
      const purgeAfter = trash?.purgeAfter || new Date(new Date(deletedAt).getTime() + trashDaysMs).toISOString();
      const daysLeft = Math.max(0, Math.ceil((new Date(purgeAfter).getTime() - nowMs) / dayMs));
      return {
        id: s.id,
        name: s.name,
        ownerName: s.ownerName,
        area: s.area,
        category: s.category,
        deletedAt,
        purgeAfter,
        daysLeft,
      };
    }),
    trashWholesalers: trashedWholesalerRows.map((w) => {
      const deletedAt = w.deletedAt || w.createdAt;
      const purgeAfter = new Date(new Date(deletedAt).getTime() + trashDaysMs).toISOString();
      const daysLeft = Math.max(0, Math.ceil((new Date(purgeAfter).getTime() - nowMs) / dayMs));
      return {
        id: w.id,
        name: w.name,
        phone: w.phone,
        area: w.area,
        categories: w.categories,
        deletedAt,
        purgeAfter,
        daysLeft,
      };
    }),
  });
}

export async function POST(req: NextRequest) {
  let session;
  try {
    session = requireAdmin(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json()) as {
    action:
      | "verify_shop"
      | "activate_shop"
      | "delete_shop"
      | "restore_shop"
      | "purge_shop"
      | "delete_wholesaler"
      | "restore_wholesaler"
      | "purge_wholesaler"
      | "review_payment"
      | "review_catalog"
      | "review_wholesaler_compliance";
    shopId?: string;
    wholesalerId?: string;
    paymentId?: string;
    submissionId?: string;
    decision: "approve" | "reject";
    reason?: string;
  };

  const now = new Date().toISOString();

  // 1) Shop Verification Queue (approve => live on free trial; reject => rejected + reason)
  if (body.action === "verify_shop" && body.shopId) {
    const existing = await findShopById(body.shopId);
    if (!existing) return NextResponse.json({ error: "Shop not found" }, { status: 404 });
    let updated;
    if (body.decision === "approve") {
      // First approval: the shop goes live on a free trial (no payment up front).
      // A shop that already used its trial or paid keeps its paid-until date.
      const checklist = (existing.onboardingChecklist || {}) as unknown as Record<string, unknown>;
      const trialUsed = Boolean(existing.paidUntil) || typeof checklist.freeTrialUntil === "string";
      if (!trialUsed) {
        const trialEnd = freeTrialEndDate();
        updated = await updateShop(body.shopId, {
          status: "active",
          planStatus: "active",
          paidUntil: trialEnd,
          verificationRejectionReason: null,
          onboardingChecklist: { ...checklist, freeTrialUntil: trialEnd } as unknown as typeof existing.onboardingChecklist,
        });
      } else {
        const current = isPaidUntilCurrent(existing.paidUntil);
        updated = await updateShop(body.shopId, {
          ...(current ? { status: "active" as const } : {}),
          planStatus: current ? "active" : "verified_awaiting_payment",
          verificationRejectionReason: null,
        });
      }
    } else {
      updated = await updateShop(body.shopId, {
        planStatus: "rejected",
        verificationRejectionReason: body.reason || "दस्तावेज़ या जानकारी अपूर्ण है। कृपया सुधारकर दोबारा भेजें।",
      });
    }
    await recordAdminAuditLogRepo({
      adminId: session.userId,
      action: body.decision === "approve" ? "verification_approve" : "verification_reject",
      targetType: "shop",
      targetId: body.shopId,
      meta: {
        adminEmail: session.email,
        adminName: session.name,
        shopName: existing.name,
        reason: body.decision === "reject" ? body.reason || null : null,
      },
    });
    return NextResponse.json({ ok: true, shop: updated });
  }

  // 1a) Wholesaler licence / GSTIN / photo check (the public "verified" tag shows only after approve)
  if (body.action === "review_wholesaler_compliance" && body.wholesalerId) {
    if (body.decision !== "approve" && body.decision !== "reject") {
      return NextResponse.json({ error: "decision approve या reject होना चाहिए।" }, { status: 400 });
    }
    const ok = await reviewWholesalerComplianceRepo(body.wholesalerId, body.decision, body.reason);
    if (!ok) return NextResponse.json({ error: "Wholesaler not found" }, { status: 404 });
    await recordAdminAuditLogRepo({
      adminId: session.userId,
      action: body.decision === "approve" ? "wholesaler_compliance_approve" : "wholesaler_compliance_reject",
      targetType: "wholesaler",
      targetId: body.wholesalerId,
      meta: { adminEmail: session.email, adminName: session.name, reason: body.reason || null },
    });
    return NextResponse.json({ ok: true });
  }

  // 1b) Direct Admin Activation (makes shop live publicly immediately)
  if (body.action === "activate_shop" && body.shopId) {
    const existing = await findShopById(body.shopId);
    if (!existing) return NextResponse.json({ error: "Shop not found" }, { status: 404 });
    const baseDate = new Date();
    baseDate.setUTCMonth(baseDate.getUTCMonth() + 1);
    const updated = await updateShop(body.shopId, {
      status: body.decision === "approve" ? "active" : "onboarding",
      planStatus: body.decision === "approve" ? "active" : "pending_verification",
      paidUntil: body.decision === "approve" ? baseDate.toISOString().slice(0, 10) : null,
      verificationRejectionReason: null,
    });
    return NextResponse.json({ ok: true, shop: updated });
  }

  // 1c) Move Shop to 30-day Trash / Restore / Permanent Purge (admin/owner/ops only)
  if (
    (body.action === "delete_shop" || body.action === "restore_shop" || body.action === "purge_shop") &&
    body.shopId
  ) {
    if (session.role === "reviewer") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const existing = await findShopById(body.shopId);
    if (!existing) return NextResponse.json({ error: "Shop not found" }, { status: 404 });

    if (body.action === "delete_shop") {
      const ok = await softDeleteShopRepo(body.shopId);
      if (!ok) return NextResponse.json({ error: "Trash failed" }, { status: 500 });
      await recordAdminAuditLogRepo({
        adminId: session.userId,
        action: "admin_trash_shop",
        targetType: "shop",
        targetId: body.shopId,
        meta: { adminEmail: session.email, adminName: session.name, shopName: existing.name },
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "restore_shop") {
      const restored = await restoreShopRepo(body.shopId);
      if (!restored) return NextResponse.json({ error: "Restore failed" }, { status: 500 });
      await recordAdminAuditLogRepo({
        adminId: session.userId,
        action: "admin_restore_shop",
        targetType: "shop",
        targetId: body.shopId,
        meta: { adminEmail: session.email, adminName: session.name, shopName: existing.name },
      });
      return NextResponse.json({ ok: true, shop: restored });
    }

    const purged = await deleteShopRepo(body.shopId);
    if (!purged) return NextResponse.json({ error: "Delete failed" }, { status: 500 });
    await recordAdminAuditLogRepo({
      adminId: session.userId,
      action: "admin_purge_shop",
      targetType: "shop",
      targetId: body.shopId,
      meta: { adminEmail: session.email, adminName: session.name, shopName: existing.name },
    });
    return NextResponse.json({ ok: true });
  }

  // 1d) Move Wholesaler to 30-day Trash / Restore / Permanent Purge (admin/owner/ops only)
  if (
    (body.action === "delete_wholesaler" ||
      body.action === "restore_wholesaler" ||
      body.action === "purge_wholesaler") &&
    body.wholesalerId
  ) {
    if (session.role === "reviewer") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const existing = await findWholesalerByIdRepo(body.wholesalerId);
    if (!existing) return NextResponse.json({ error: "Wholesaler not found" }, { status: 404 });

    if (body.action === "delete_wholesaler") {
      const ok = await softDeleteWholesalerRepo(body.wholesalerId);
      if (!ok) return NextResponse.json({ error: "Trash failed" }, { status: 500 });
      await recordAdminAuditLogRepo({
        adminId: session.userId,
        action: "admin_trash_wholesaler",
        targetType: "wholesaler",
        targetId: body.wholesalerId,
        meta: { adminEmail: session.email, adminName: session.name, wholesalerName: existing.name },
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "restore_wholesaler") {
      const ok = await restoreWholesalerRepo(body.wholesalerId);
      if (!ok) return NextResponse.json({ error: "Restore failed" }, { status: 500 });
      await recordAdminAuditLogRepo({
        adminId: session.userId,
        action: "admin_restore_wholesaler",
        targetType: "wholesaler",
        targetId: body.wholesalerId,
        meta: { adminEmail: session.email, adminName: session.name, wholesalerName: existing.name },
      });
      return NextResponse.json({ ok: true });
    }

    const purged = await deleteWholesalerRepo(body.wholesalerId);
    if (!purged) return NextResponse.json({ error: "Delete failed" }, { status: 500 });
    await recordAdminAuditLogRepo({
      adminId: session.userId,
      action: "admin_purge_wholesaler",
      targetType: "wholesaler",
      targetId: body.wholesalerId,
      meta: { adminEmail: session.email, adminName: session.name, wholesalerName: existing.name },
    });
    return NextResponse.json({ ok: true });
  }

  // 2) Payment Verification Queue (approve => paidUntil + 1 month & active!)
  if (body.action === "review_payment" && body.paymentId) {
    const res = await reviewPaymentSubmissionRepo({
      paymentId: body.paymentId,
      decision: body.decision,
      reviewedBy: session.name,
      reason: body.reason,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 404 });
    }
    await recordAdminAuditLogRepo({
      adminId: session.userId,
      action: body.decision === "approve" ? "utr_approve" : "utr_reject",
      targetType: "payment_submission",
      targetId: body.paymentId,
      meta: {
        adminEmail: session.email,
        adminName: session.name,
        paidUntil: res.paidUntil || null,
        reason: body.reason || null,
      },
    });
    return NextResponse.json({ ok: true, paidUntil: res.paidUntil });
  }

  const state = getDataBackend() === "supabase" ? null : getStore();

  // 3) Manual Catalog Item Review Queue
  if (body.action === "review_catalog" && body.submissionId) {
    if (!state) return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    const sub = (state.catalogSubmissions || []).find((c) => c.id === body.submissionId);
    if (!sub) return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    sub.reviewedAt = now;
    sub.reviewedBy = session.name;
    if (body.decision === "approve") {
      sub.status = "approved";
      state.catalogItems.push({
        id: makeId("cat"),
        barcode: sub.barcode,
        brand: sub.brand,
        nameHi: sub.nameHi,
        nameEn: sub.nameEn,
        category: sub.category,
        sizeValue: sub.sizeValue,
        sizeUnit: sub.sizeUnit,
        mrp: sub.mrp,
        imageUrl: null,
        imageSource: null,
        imageLicense: null,
        isLoose: !sub.barcode,
        aliases: [sub.nameHi.toLowerCase(), sub.nameEn.toLowerCase()],
        createdAt: now,
        updatedAt: now,
      });
    } else {
      sub.status = "rejected";
    }
    saveStore(state);
    return NextResponse.json({ ok: true, submission: sub });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
