import crypto from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { prescriptionAccessLog, prescriptionUpload } from "@/db/schema";
import { getStore, saveStore, makeId } from "@/lib/store";
import type { PrescriptionAccessLog, PrescriptionUpload } from "@/lib/types";

function mapRxRow(r: typeof prescriptionUpload.$inferSelect): PrescriptionUpload {
  return {
    id: r.id,
    buyerId: r.buyerId,
    shopId: r.shopId,
    patientName: r.patientName,
    consentAt: r.consentAt.toISOString(),
    filePath: r.filePath,
    mimeType: r.mimeType,
    pharmacyConfirmedAt: r.pharmacyConfirmedAt ? r.pharmacyConfirmedAt.toISOString() : null,
    pharmacyConfirmedBy: r.pharmacyConfirmedBy,
    expiresAt: r.expiresAt.toISOString(),
    deletedAt: r.deletedAt ? r.deletedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  };
}

function mapLogRow(r: typeof prescriptionAccessLog.$inferSelect): PrescriptionAccessLog {
  return {
    id: r.id,
    prescriptionId: r.prescriptionId,
    viewerRole: r.viewerRole as PrescriptionAccessLog["viewerRole"],
    viewerId: r.viewerId,
    action: r.action as PrescriptionAccessLog["action"],
    createdAt: r.createdAt.toISOString(),
  };
}

export async function createPrescriptionRepo(input: {
  id?: string;
  buyerId: string | null;
  shopId: string;
  patientName: string;
  consentAt: Date;
  filePath: string;
  mimeType: string;
  expiresAt: Date;
}): Promise<PrescriptionUpload> {
  if (getDataBackend() === "supabase") {
    const [row] = await getDb()
      .insert(prescriptionUpload)
      .values({
        id: input.id || crypto.randomUUID(),
        buyerId: input.buyerId,
        shopId: input.shopId,
        patientName: input.patientName,
        consentAt: input.consentAt,
        filePath: input.filePath,
        mimeType: input.mimeType,
        expiresAt: input.expiresAt,
      })
      .returning();
    return mapRxRow(row);
  }
  const state = getStore();
  if (!state.prescriptionUploads) state.prescriptionUploads = [];
  const rx: PrescriptionUpload = {
    id: input.id || makeId("rx"),
    buyerId: input.buyerId,
    shopId: input.shopId,
    patientName: input.patientName,
    consentAt: input.consentAt.toISOString(),
    filePath: input.filePath,
    mimeType: input.mimeType,
    pharmacyConfirmedAt: null,
    pharmacyConfirmedBy: null,
    expiresAt: input.expiresAt.toISOString(),
    deletedAt: null,
    createdAt: input.consentAt.toISOString(),
  };
  state.prescriptionUploads.push(rx);
  saveStore(state);
  return rx;
}

export async function findPrescriptionByIdRepo(id: string): Promise<PrescriptionUpload | null> {
  if (getDataBackend() === "supabase") {
    const [row] = await getDb()
      .select()
      .from(prescriptionUpload)
      .where(and(eq(prescriptionUpload.id, id), isNull(prescriptionUpload.deletedAt)))
      .limit(1);
    return row ? mapRxRow(row) : null;
  }
  const state = getStore();
  return (state.prescriptionUploads || []).find((p) => p.id === id && !p.deletedAt) || null;
}

export async function listPrescriptionsForActorRepo(actor: {
  role: "buyer" | "shopkeeper" | "admin";
  id: string;
}): Promise<PrescriptionUpload[]> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const cond =
      actor.role === "admin"
        ? isNull(prescriptionUpload.deletedAt)
        : actor.role === "shopkeeper"
          ? and(eq(prescriptionUpload.shopId, actor.id), isNull(prescriptionUpload.deletedAt))
          : and(eq(prescriptionUpload.buyerId, actor.id), isNull(prescriptionUpload.deletedAt));
    const rows = await db
      .select()
      .from(prescriptionUpload)
      .where(cond)
      .orderBy(desc(prescriptionUpload.createdAt));
    return rows.map(mapRxRow);
  }
  const state = getStore();
  return (state.prescriptionUploads || []).filter((rx) => {
    if (rx.deletedAt) return false;
    if (actor.role === "admin") return true;
    if (actor.role === "shopkeeper") return rx.shopId === actor.id;
    return rx.buyerId === actor.id;
  });
}

export async function logAndListPrescriptionAccessRepo(params: {
  prescriptionId: string;
  viewerRole: PrescriptionAccessLog["viewerRole"];
  viewerId: string;
  action: PrescriptionAccessLog["action"];
}): Promise<PrescriptionAccessLog[]> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    await db.insert(prescriptionAccessLog).values({
      prescriptionId: params.prescriptionId,
      viewerRole: params.viewerRole,
      viewerId: params.viewerId,
      action: params.action,
    });
    const rows = await db
      .select()
      .from(prescriptionAccessLog)
      .where(eq(prescriptionAccessLog.prescriptionId, params.prescriptionId));
    return rows.map(mapLogRow);
  }
  const state = getStore();
  if (!state.prescriptionAccessLogs) state.prescriptionAccessLogs = [];
  state.prescriptionAccessLogs.push({
    id: makeId("rxlog"),
    prescriptionId: params.prescriptionId,
    viewerRole: params.viewerRole,
    viewerId: params.viewerId,
    action: params.action,
    createdAt: new Date().toISOString(),
  });
  saveStore(state);
  return state.prescriptionAccessLogs.filter((l) => l.prescriptionId === params.prescriptionId);
}

export async function softDeletePrescriptionRepo(params: {
  prescriptionId: string;
  viewerRole: PrescriptionAccessLog["viewerRole"];
  viewerId: string;
}): Promise<boolean> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    await db.transaction(async (tx) => {
      await tx
        .update(prescriptionUpload)
        .set({ deletedAt: new Date() })
        .where(eq(prescriptionUpload.id, params.prescriptionId));
      await tx.insert(prescriptionAccessLog).values({
        prescriptionId: params.prescriptionId,
        viewerRole: params.viewerRole,
        viewerId: params.viewerId,
        action: "delete",
      });
    });
    return true;
  }
  const state = getStore();
  const rx = (state.prescriptionUploads || []).find((p) => p.id === params.prescriptionId && !p.deletedAt);
  if (!rx) return false;
  const nowIso = new Date().toISOString();
  rx.deletedAt = nowIso;
  if (!state.prescriptionAccessLogs) state.prescriptionAccessLogs = [];
  state.prescriptionAccessLogs.push({
    id: makeId("rxlog"),
    prescriptionId: rx.id,
    viewerRole: params.viewerRole,
    viewerId: params.viewerId,
    action: "delete",
    createdAt: nowIso,
  });
  saveStore(state);
  return true;
}

export async function confirmPrescriptionRepo(params: {
  prescriptionId: string;
  shopId: string;
  confirmedBy: string;
}): Promise<PrescriptionUpload | null> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const now = new Date();
    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(prescriptionUpload)
        .set({
          pharmacyConfirmedAt: now,
          pharmacyConfirmedBy: params.confirmedBy,
        })
        .where(
          and(
            eq(prescriptionUpload.id, params.prescriptionId),
            eq(prescriptionUpload.shopId, params.shopId),
            isNull(prescriptionUpload.deletedAt)
          )
        )
        .returning();
      if (!updated) return null;
      await tx.insert(prescriptionAccessLog).values({
        prescriptionId: updated.id,
        viewerRole: "shopkeeper",
        viewerId: params.shopId,
        action: "confirm",
      });
      return mapRxRow(updated);
    });
  }
  const state = getStore();
  const rx = (state.prescriptionUploads || []).find(
    (p) => p.id === params.prescriptionId && p.shopId === params.shopId && !p.deletedAt
  );
  if (!rx) return null;
  const nowIso = new Date().toISOString();
  rx.pharmacyConfirmedAt = nowIso;
  rx.pharmacyConfirmedBy = params.confirmedBy;
  if (!state.prescriptionAccessLogs) state.prescriptionAccessLogs = [];
  state.prescriptionAccessLogs.push({
    id: `rxlog_${Date.now()}`,
    prescriptionId: rx.id,
    viewerRole: "shopkeeper",
    viewerId: params.shopId,
    action: "confirm",
    createdAt: nowIso,
  });
  saveStore(state);
  return rx;
}
