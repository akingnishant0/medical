import crypto from "node:crypto";
import { eq, or } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import {
  bill,
  buyer,
  catalogSubmission,
  couponClaim,
  customerListOrder,
  deletionRequest,
  fastMovers,
  khataEntry,
  messageOptin,
  otpChallenge,
  paymentSubmission,
  prescriptionUpload,
  searchLog,
  serviceRequest,
  shop,
  shopApiKey,
  shopAppointment,
  shopBooking,
  shopDocument,
  shopInquiry,
  shopPlan,
  shopReview,
  shopStock,
  shopWebhook,
  shopWhatsapp,
  wholesaleOrder,
  wholesaleRate,
  wholesaler,
} from "@/db/schema";
import { normalizePhone } from "@/lib/security";
import { getStore, makeId, saveStore } from "@/lib/store";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Produces a non-reversible pseudonymous audit key for `deletion_request`
 * so compliance audit trails do not retain personal phone numbers or emails.
 */
export function redactDeletionIdentifier(identifier: string): string {
  const digest = crypto
    .createHash("sha256")
    .update(identifier.trim().toLowerCase())
    .digest("hex")
    .slice(0, 16);
  return `redacted:${digest}`;
}

export async function recordBuyerConsentRepo(
  phone?: string
): Promise<{ buyerId: string; consentAt: string }> {
  const now = new Date();
  const norm = phone ? normalizePhone(phone) : null;

  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [row] = await db
      .insert(buyer)
      .values({
        phone: norm || null,
        consentAt: now,
      })
      .returning({ id: buyer.id });
    return { buyerId: row.id, consentAt: now.toISOString() };
  }

  const state = getStore();
  const created = {
    id: makeId("buyer"),
    phone: norm || null,
    consentAt: now.toISOString(),
    createdAt: now.toISOString(),
  };
  state.buyers.push(created);
  saveStore(state);
  return { buyerId: created.id, consentAt: created.consentAt };
}

export async function deleteBuyerDataDpdpRepo(
  identifier: string
): Promise<{ deleted: boolean }> {
  const norm = normalizePhone(identifier);
  const isUuid = UUID_RE.test(identifier);
  const redacted = redactDeletionIdentifier(identifier);

  if (getDataBackend() === "supabase") {
    const db = getDb();
    let deleted = false;
    await db.transaction(async (tx) => {
      const targetCondition =
        isUuid && norm
          ? or(eq(buyer.id, identifier), eq(buyer.phone, norm))
          : isUuid
            ? eq(buyer.id, identifier)
            : norm
              ? eq(buyer.phone, norm)
              : null;

      let targetId = isUuid ? identifier : null;
      let targetPhone = norm || null;

      if (targetCondition) {
        const [found] = await tx
          .select({ id: buyer.id, phone: buyer.phone })
          .from(buyer)
          .where(targetCondition)
          .limit(1);
        if (found) {
          targetId = found.id;
          targetPhone = found.phone || targetPhone;
        }
      }

      if (targetPhone) {
        await tx.delete(serviceRequest).where(eq(serviceRequest.customerPhone, targetPhone));
        await tx.delete(customerListOrder).where(eq(customerListOrder.buyerPhone, targetPhone));
        await tx.delete(otpChallenge).where(eq(otpChallenge.phone, targetPhone));
      }
      if (targetId) {
        await tx.delete(searchLog).where(eq(searchLog.buyerId, targetId));
        await tx.delete(couponClaim).where(eq(couponClaim.buyerId, targetId));
        await tx.delete(customerListOrder).where(eq(customerListOrder.buyerId, targetId));
        await tx.delete(prescriptionUpload).where(eq(prescriptionUpload.buyerId, targetId));
        const removed = await tx.delete(buyer).where(eq(buyer.id, targetId)).returning({ id: buyer.id });
        deleted = removed.length > 0;
      } else if (targetPhone) {
        const removed = await tx.delete(buyer).where(eq(buyer.phone, targetPhone)).returning({ id: buyer.id });
        deleted = removed.length > 0;
      }

      await tx.insert(deletionRequest).values({
        userType: "buyer",
        identifier: redacted,
        status: "completed",
      });
    });
    return { deleted };
  }

  const state = getStore();
  const before = state.buyers.length;
  state.buyers = state.buyers.filter((b) => b.id !== identifier && (!norm || b.phone !== norm));
  state.searchLogs = state.searchLogs.filter((l) => l.buyerId !== identifier);
  state.couponClaims = state.couponClaims.filter((c) => c.buyerId !== identifier);
  if (norm) {
    state.serviceRequests = (state.serviceRequests || []).filter((sr) => sr.customerPhone !== norm);
    state.customerListOrders = (state.customerListOrders || []).filter(
      (lo) => lo.buyerPhone !== norm && lo.buyerId !== identifier
    );
    state.otpChallenges = (state.otpChallenges || []).filter((o) => o.phone !== norm);
  } else {
    state.customerListOrders = (state.customerListOrders || []).filter((lo) => lo.buyerId !== identifier);
  }
  state.deletionRequests.push({
    id: makeId("del"),
    userType: "buyer",
    identifier: redacted,
    status: "completed",
    createdAt: new Date().toISOString(),
  });
  saveStore(state);
  return { deleted: state.buyers.length < before };
}

export async function deleteShopkeeperDataDpdpRepo(
  identifier: string
): Promise<{ deleted: boolean }> {
  const norm = normalizePhone(identifier);
  const isUuid = UUID_RE.test(identifier);
  const redacted = redactDeletionIdentifier(identifier);

  if (getDataBackend() === "supabase") {
    const db = getDb();
    let deleted = false;
    await db.transaction(async (tx) => {
      const cond =
        isUuid && norm
          ? or(eq(shop.id, identifier), eq(shop.phone, norm))
          : isUuid
            ? eq(shop.id, identifier)
            : norm
              ? eq(shop.phone, norm)
              : null;

      if (cond) {
        const [found] = await tx
          .select({ id: shop.id, phone: shop.phone })
          .from(shop)
          .where(cond)
          .limit(1);

        if (found) {
          await tx.delete(shopStock).where(eq(shopStock.shopId, found.id));
          await tx.delete(fastMovers).where(eq(fastMovers.shopId, found.id));
          await tx.delete(bill).where(eq(bill.shopId, found.id));
          await tx.delete(khataEntry).where(eq(khataEntry.shopId, found.id));
          await tx.delete(shopDocument).where(eq(shopDocument.shopId, found.id));
          await tx.delete(paymentSubmission).where(eq(paymentSubmission.shopId, found.id));
          await tx.delete(catalogSubmission).where(eq(catalogSubmission.shopId, found.id));
          await tx.delete(customerListOrder).where(eq(customerListOrder.shopId, found.id));
          await tx.delete(shopInquiry).where(eq(shopInquiry.shopId, found.id));
          await tx.delete(shopBooking).where(eq(shopBooking.shopId, found.id));
          await tx.delete(shopAppointment).where(eq(shopAppointment.shopId, found.id));
          await tx.delete(shopReview).where(eq(shopReview.shopId, found.id));
          await tx.delete(shopPlan).where(eq(shopPlan.shopId, found.id));
          await tx.delete(shopApiKey).where(eq(shopApiKey.shopId, found.id));
          await tx.delete(shopWebhook).where(eq(shopWebhook.shopId, found.id));
          await tx.delete(shopWhatsapp).where(eq(shopWhatsapp.shopId, found.id));
          await tx.delete(messageOptin).where(eq(messageOptin.shopId, found.id));
          await tx.delete(prescriptionUpload).where(eq(prescriptionUpload.shopId, found.id));
          if (found.phone) {
            await tx.delete(otpChallenge).where(eq(otpChallenge.phone, normalizePhone(found.phone)));
          }

          await tx
            .update(shop)
            .set({
              status: "deleted",
              planStatus: "expired",
              ownerName: "[deleted]",
              phone: `del_${found.id.slice(0, 12)}`,
              email: null,
              passwordHash: null,
              address: "[deleted]",
              pharmacistName: null,
              pharmacistRegNo: null,
              pharmacistPhotoPath: null,
              gstin: null,
              customDomain: null,
              consentAt: null,
              updatedAt: new Date(),
            })
            .where(eq(shop.id, found.id));
          deleted = true;
        }
      }

      await tx.insert(deletionRequest).values({
        userType: "shopkeeper",
        identifier: redacted,
        status: "completed",
      });
    });
    return { deleted };
  }

  const state = getStore();
  const target = state.shops.find((s) => s.id === identifier || (norm && normalizePhone(s.phone) === norm));
  let deleted = false;
  if (target) {
    target.status = "deleted";
    target.planStatus = "expired";
    target.consentAt = null;
    target.pharmacistPhotoPath = null;
    target.email = null;
    target.passwordHash = null;
    state.shopStock = state.shopStock.filter((st) => st.shopId !== target.id);
    state.bills = state.bills.filter((b) => b.shopId !== target.id);
    state.khataEntries = state.khataEntries.filter((k) => k.shopId !== target.id);
    state.shopDocuments = (state.shopDocuments || []).filter((d) => d.shopId !== target.id);
    state.paymentSubmissions = (state.paymentSubmissions || []).filter((p) => p.shopId !== target.id);
    state.catalogSubmissions = (state.catalogSubmissions || []).filter((c) => c.shopId !== target.id);
    state.otpChallenges = (state.otpChallenges || []).filter(
      (o) => o.phone !== normalizePhone(target.phone)
    );
    state.customerListOrders = (state.customerListOrders || []).filter((lo) => lo.shopId !== target.id);
    deleted = true;
  }
  state.deletionRequests.push({
    id: makeId("del"),
    userType: "shopkeeper",
    identifier: redacted,
    status: "completed",
    createdAt: new Date().toISOString(),
  });
  saveStore(state);
  return { deleted };
}

export async function deleteWholesalerDataDpdpRepo(
  identifier: string
): Promise<{ deleted: boolean }> {
  const norm = normalizePhone(identifier);
  const isUuid = UUID_RE.test(identifier);
  const redacted = redactDeletionIdentifier(identifier);

  if (getDataBackend() === "supabase") {
    const db = getDb();
    let deleted = false;
    await db.transaction(async (tx) => {
      const cond =
        isUuid && norm
          ? or(eq(wholesaler.id, identifier), eq(wholesaler.phone, norm))
          : isUuid
            ? eq(wholesaler.id, identifier)
            : norm
              ? eq(wholesaler.phone, norm)
              : null;

      if (cond) {
        const [found] = await tx
          .select({ id: wholesaler.id, phone: wholesaler.phone })
          .from(wholesaler)
          .where(cond)
          .limit(1);

        if (found) {
          await tx.delete(wholesaleRate).where(eq(wholesaleRate.wholesalerId, found.id));
          await tx.delete(wholesaleOrder).where(eq(wholesaleOrder.wholesalerId, found.id));
          if (found.phone) {
            await tx.delete(otpChallenge).where(eq(otpChallenge.phone, normalizePhone(found.phone)));
          }
          await tx
            .update(wholesaler)
            .set({
              name: "[deleted]",
              phone: `del_${found.id.slice(0, 12)}`,
              email: null,
              passwordHash: null,
              consentAt: null,
            })
            .where(eq(wholesaler.id, found.id));
          deleted = true;
        }
      }

      await tx.insert(deletionRequest).values({
        userType: "wholesaler",
        identifier: redacted,
        status: "completed",
      });
    });
    return { deleted };
  }

  const state = getStore();
  const ws = state.wholesalers.find((w) => w.id === identifier || (norm && normalizePhone(w.phone) === norm));
  let deleted = false;
  if (ws) {
    ws.consentAt = null;
    ws.email = null;
    ws.passwordHash = null;
    state.wholesaleRates = state.wholesaleRates.filter((r) => r.wholesalerId !== ws.id);
    state.otpChallenges = (state.otpChallenges || []).filter((o) => o.phone !== normalizePhone(ws.phone));
    deleted = true;
  }
  state.deletionRequests.push({
    id: makeId("del"),
    userType: "wholesaler",
    identifier: redacted,
    status: "completed",
    createdAt: new Date().toISOString(),
  });
  saveStore(state);
  return { deleted };
}
