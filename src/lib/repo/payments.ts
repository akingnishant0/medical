import { eq, desc } from "drizzle-orm";
import { getDataBackend, getDb, getPool } from "@/db";
import { paymentSubmission } from "@/db/schema";
import { getStore, saveStore, makeId } from "@/lib/store";
import { isPaidUntilCurrent } from "@/lib/compliance";
import type { PaymentSubmission } from "@/lib/types";

export async function listPaymentSubmissions(shopId?: string): Promise<PaymentSubmission[]> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const rows = shopId
      ? await db
          .select()
          .from(paymentSubmission)
          .where(eq(paymentSubmission.shopId, shopId))
          .orderBy(desc(paymentSubmission.createdAt))
      : await db.select().from(paymentSubmission).orderBy(desc(paymentSubmission.createdAt));

    return rows.map((r) => ({
      id: r.id,
      shopId: r.shopId,
      amount: r.amountInr,
      utr: r.upiUtr,
      screenshotPath: r.screenshotPath,
      screenshotMimeType: null,
      status: r.status === "submitted" ? "pending" : (r.status as PaymentSubmission["status"]),
      reviewedBy: r.reviewedBy,
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
      rejectionReason: r.rejectionReason,
      createdAt: r.createdAt.toISOString(),
    }));
  }
  const all = getStore().paymentSubmissions || [];
  const filtered = shopId ? all.filter((p) => p.shopId === shopId) : all;
  return [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createPaymentSubmissionRepo(params: {
  shopId: string;
  amountInr: number;
  upiUtr: string;
  screenshotPath: string | null;
  screenshotMimeType?: string | null;
}): Promise<{ ok: true; submission: PaymentSubmission } | { ok: false; duplicateUtr: true }> {
  const utr = params.upiUtr.trim();
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const ins = await client.query<{
        id: string;
        shop_id: string;
        amount_inr: number;
        upi_utr: string;
        screenshot_path: string | null;
        status: string;
        reviewed_by: string | null;
        reviewed_at: Date | null;
        rejection_reason: string | null;
        created_at: Date;
      }>(
        `INSERT INTO public.payment_submission (shop_id, amount_inr, upi_utr, screenshot_path, status)
         VALUES ($1, $2, $3, $4, 'submitted')
         RETURNING *`,
        [params.shopId, params.amountInr, utr, params.screenshotPath]
      );
      await client.query(
        // A shop that is live (free trial or paid month) stays live while its payment is checked.
        `UPDATE public.shop
            SET plan_status = CASE
                  WHEN plan_status = 'active' AND paid_until IS NOT NULL AND paid_until >= CURRENT_DATE THEN plan_status
                  ELSE 'payment_submitted'
                END,
                updated_at = NOW()
          WHERE id = $1`,
        [params.shopId]
      );
      await client.query("COMMIT");
      const r = ins.rows[0];
      return {
        ok: true,
        submission: {
          id: r.id,
          shopId: r.shop_id,
          amount: r.amount_inr,
          utr: r.upi_utr,
          screenshotPath: r.screenshot_path,
          screenshotMimeType: params.screenshotMimeType ?? null,
          status: "pending",
          reviewedBy: r.reviewed_by,
          reviewedAt: r.reviewed_at ? r.reviewed_at.toISOString() : null,
          rejectionReason: r.rejection_reason,
          createdAt: r.created_at.toISOString(),
        },
      };
    } catch (err: unknown) {
      await client.query("ROLLBACK").catch(() => {});
      if ((err as { code?: string })?.code === "23505") {
        return { ok: false, duplicateUtr: true };
      }
      throw err;
    } finally {
      client.release();
    }
  }

  const state = getStore();
  if (!state.paymentSubmissions) state.paymentSubmissions = [];
  if (state.paymentSubmissions.some((p) => p.utr === utr)) {
    return { ok: false, duplicateUtr: true };
  }
  const submission: PaymentSubmission = {
    id: makeId("pay"),
    shopId: params.shopId,
    amount: params.amountInr,
    utr,
    screenshotPath: params.screenshotPath,
    screenshotMimeType: params.screenshotMimeType ?? null,
    status: "pending",
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: null,
    createdAt: new Date().toISOString(),
  };
  state.paymentSubmissions.push(submission);
  const shop = state.shops.find((s) => s.id === params.shopId);
  if (shop) {
    if (!(shop.planStatus === "active" && isPaidUntilCurrent(shop.paidUntil))) {
      shop.planStatus = "payment_submitted";
    }
    shop.updatedAt = new Date().toISOString();
  }
  saveStore(state);
  return { ok: true, submission };
}

export async function reviewPaymentSubmissionRepo(params: {
  paymentId: string;
  decision: "approve" | "reject";
  reviewedBy: string;
  reason?: string;
}): Promise<{ ok: true; paidUntil: string | null } | { ok: false; error: string }> {
  const now = new Date();
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const pRes = await client.query<{ id: string; shop_id: string }>(
        `SELECT id, shop_id FROM public.payment_submission WHERE id = $1 LIMIT 1`,
        [params.paymentId]
      );
      const pay = pRes.rows[0];
      if (!pay) {
        await client.query("ROLLBACK");
        return { ok: false, error: "Payment not found" };
      }

      if (params.decision === "approve") {
        const sRes = await client.query<{ paid_until: string | null }>(
          `SELECT paid_until FROM public.shop WHERE id = $1 LIMIT 1`,
          [pay.shop_id]
        );
        const existingPaid = sRes.rows[0]?.paid_until;
        const baseDate =
          existingPaid && new Date(existingPaid).getTime() > Date.now()
            ? new Date(existingPaid)
            : new Date();
        baseDate.setUTCMonth(baseDate.getUTCMonth() + 1);
        const nextPaidUntil = baseDate.toISOString().slice(0, 10);

        await client.query(
          `UPDATE public.payment_submission SET status = 'approved', reviewed_by = $2, reviewed_at = $3 WHERE id = $1`,
          [params.paymentId, params.reviewedBy, now]
        );
        await client.query(
          `UPDATE public.shop SET plan_status = 'active', status = 'active', paid_until = $2, updated_at = $3 WHERE id = $1`,
          [pay.shop_id, nextPaidUntil, now]
        );
        await client.query("COMMIT");
        return { ok: true, paidUntil: nextPaidUntil };
      } else {
        const reason = params.reason || "भुगतान सत्यापित नहीं हो सका।";
        await client.query(
          `UPDATE public.payment_submission SET status = 'rejected', rejection_reason = $2, reviewed_by = $3, reviewed_at = $4 WHERE id = $1`,
          [params.paymentId, reason, params.reviewedBy, now]
        );
        await client.query(
          `UPDATE public.shop
              SET plan_status = CASE
                    WHEN paid_until IS NOT NULL AND paid_until >= CURRENT_DATE THEN 'active'
                    ELSE 'verified_awaiting_payment'
                  END,
                  updated_at = $2
            WHERE id = $1`,
          [pay.shop_id, now]
        );
        await client.query("COMMIT");
        return { ok: true, paidUntil: null };
      }
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  const state = getStore();
  const pay = (state.paymentSubmissions || []).find((p) => p.id === params.paymentId);
  if (!pay) return { ok: false, error: "Payment not found" };
  const shop = state.shops.find((s) => s.id === pay.shopId);
  if (!shop) return { ok: false, error: "Shop not found" };

  const nowIso = now.toISOString();
  pay.reviewedAt = nowIso;
  pay.reviewedBy = params.reviewedBy;
  if (params.decision === "approve") {
    pay.status = "approved";
    const baseDate =
      shop.paidUntil && new Date(shop.paidUntil).getTime() > Date.now()
        ? new Date(shop.paidUntil)
        : new Date();
    baseDate.setUTCMonth(baseDate.getUTCMonth() + 1);
    shop.paidUntil = baseDate.toISOString().slice(0, 10);
    shop.planStatus = "active";
    shop.status = "active";
  } else {
    pay.status = "rejected";
    pay.rejectionReason = params.reason || "भुगतान सत्यापित नहीं हो सका।";
    shop.planStatus = isPaidUntilCurrent(shop.paidUntil) ? "active" : "verified_awaiting_payment";
  }
  shop.updatedAt = nowIso;
  saveStore(state);
  return { ok: true, paidUntil: shop.paidUntil || null };
}
