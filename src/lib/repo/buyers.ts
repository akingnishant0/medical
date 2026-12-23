import { eq, desc } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import {
  buyer,
  serviceRequest,
  deletionRequest,
  customerListOrder,
  searchLog,
  couponClaim,
} from "@/db/schema";
import { getStore, saveStore, makeId } from "@/lib/store";
import { normalizePhone } from "@/lib/security";
import type { Buyer, ServiceRequestRecord } from "@/lib/types";

export async function findBuyerById(id: string): Promise<Buyer | null> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [row] = await db.select().from(buyer).where(eq(buyer.id, id)).limit(1);
    if (!row) return null;
    return {
      id: row.id,
      phone: row.phone,
      email: row.email,
      passwordHash: row.passwordHash,
      passwordChangedAt: row.passwordChangedAt ? row.passwordChangedAt.toISOString() : null,
      mustChangePassword: row.mustChangePassword,
      name: row.name,
      consentAt: row.consentAt ? row.consentAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }
  return getStore().buyers.find((b) => b.id === id) || null;
}

export async function findBuyerByEmail(email: string): Promise<Buyer | null> {
  const normEmail = email.trim().toLowerCase();
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [row] = await db.select().from(buyer).where(eq(buyer.email, normEmail)).limit(1);
    if (!row) return null;
    return {
      id: row.id,
      phone: row.phone,
      email: row.email,
      passwordHash: row.passwordHash,
      passwordChangedAt: row.passwordChangedAt ? row.passwordChangedAt.toISOString() : null,
      mustChangePassword: row.mustChangePassword,
      name: row.name,
      consentAt: row.consentAt ? row.consentAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }
  return getStore().buyers.find((b) => (b.email || "").toLowerCase() === normEmail) || null;
}

export async function registerBuyerWithEmail(params: {
  name: string;
  phone: string;
  email: string;
  passwordHash: string;
}): Promise<{ ok: true; buyer: Buyer } | { ok: false; error: string }> {
  const normEmail = params.email.trim().toLowerCase();
  const normPhone = normalizePhone(params.phone);

  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [byEmail] = await db.select().from(buyer).where(eq(buyer.email, normEmail)).limit(1);
    if (byEmail) {
      return { ok: false, error: "यह ईमेल आईडी पहले से रजिस्टर्ड है। कृपया लॉगिन करें।" };
    }
    const [byPhone] = await db.select().from(buyer).where(eq(buyer.phone, normPhone)).limit(1);
    if (byPhone) {
      if (byPhone.email && byPhone.passwordHash) {
        return { ok: false, error: "यह मोबाइल नंबर पहले से किसी खाते से जुड़ा है।" };
      }
      const [updated] = await db
        .update(buyer)
        .set({
          name: params.name,
          email: normEmail,
          passwordHash: params.passwordHash,
          consentAt: byPhone.consentAt || new Date(),
        })
        .where(eq(buyer.id, byPhone.id))
        .returning();
      return {
        ok: true,
        buyer: {
          id: updated.id,
          phone: updated.phone,
          email: updated.email,
          passwordHash: updated.passwordHash,
          name: updated.name,
          consentAt: updated.consentAt ? updated.consentAt.toISOString() : null,
          createdAt: updated.createdAt.toISOString(),
        },
      };
    }

    const [inserted] = await db
      .insert(buyer)
      .values({
        name: params.name,
        phone: normPhone,
        email: normEmail,
        passwordHash: params.passwordHash,
        consentAt: new Date(),
      })
      .returning();
    return {
      ok: true,
      buyer: {
        id: inserted.id,
        phone: inserted.phone,
        email: inserted.email,
        passwordHash: inserted.passwordHash,
        name: inserted.name,
        consentAt: inserted.consentAt ? inserted.consentAt.toISOString() : null,
        createdAt: inserted.createdAt.toISOString(),
      },
    };
  }

  const state = getStore();
  if (state.buyers.some((b) => (b.email || "").toLowerCase() === normEmail)) {
    return { ok: false, error: "यह ईमेल आईडी पहले से रजिस्टर्ड है। कृपया लॉगिन करें।" };
  }
  const byPhone = state.buyers.find((b) => b.phone && normalizePhone(b.phone) === normPhone);
  const nowIso = new Date().toISOString();
  if (byPhone) {
    if (byPhone.email && byPhone.passwordHash) {
      return { ok: false, error: "यह मोबाइल नंबर पहले से किसी खाते से जुड़ा है।" };
    }
    byPhone.name = params.name;
    byPhone.email = normEmail;
    byPhone.passwordHash = params.passwordHash;
    if (!byPhone.consentAt) byPhone.consentAt = nowIso;
    saveStore(state);
    return { ok: true, buyer: byPhone };
  }

  const created: Buyer = {
    id: makeId("buyer"),
    name: params.name,
    phone: normPhone,
    email: normEmail,
    passwordHash: params.passwordHash,
    consentAt: nowIso,
    createdAt: nowIso,
  };
  state.buyers.push(created);
  saveStore(state);
  return { ok: true, buyer: created };
}

export async function resetBuyerPasswordByEmailAndPhone(params: {
  email: string;
  phone: string;
  passwordHash: string;
  mustChangePassword?: boolean;
}): Promise<boolean> {
  const normEmail = params.email.trim().toLowerCase();
  const normPhone = normalizePhone(params.phone);
  const mustChange = Boolean(params.mustChangePassword);
  const now = new Date();

  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [row] = await db.select().from(buyer).where(eq(buyer.email, normEmail)).limit(1);
    if (!row || !row.phone || normalizePhone(row.phone) !== normPhone) return false;
    await db
      .update(buyer)
      .set({
        passwordHash: params.passwordHash,
        passwordChangedAt: now,
        mustChangePassword: mustChange,
      })
      .where(eq(buyer.id, row.id));
    return true;
  }

  const state = getStore();
  const row = state.buyers.find(
    (b) =>
      (b.email || "").toLowerCase() === normEmail &&
      b.phone &&
      normalizePhone(b.phone) === normPhone
  );
  if (!row) return false;
  row.passwordHash = params.passwordHash;
  row.passwordChangedAt = now.toISOString();
  row.mustChangePassword = mustChange;
  saveStore(state);
  return true;
}

export async function setBuyerPasswordByIdRepo(
  buyerId: string,
  passwordHash: string,
  mustChangePassword = false
): Promise<boolean> {
  const now = new Date();
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const updated = await db
      .update(buyer)
      .set({
        passwordHash,
        passwordChangedAt: now,
        mustChangePassword,
      })
      .where(eq(buyer.id, buyerId))
      .returning({ id: buyer.id });
    return updated.length > 0;
  }
  const state = getStore();
  const row = state.buyers.find((b) => b.id === buyerId);
  if (!row) return false;
  row.passwordHash = passwordHash;
  row.passwordChangedAt = now.toISOString();
  row.mustChangePassword = mustChangePassword;
  saveStore(state);
  return true;
}

export async function upsertBuyerByPhone(params: {
  phone: string;
  name?: string | null;
}): Promise<Buyer> {
  const norm = normalizePhone(params.phone);
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [existing] = await db.select().from(buyer).where(eq(buyer.phone, norm)).limit(1);
    if (existing) {
      const nextName = params.name || existing.name || "ग्राहक";
      const nextConsent = existing.consentAt || new Date();
      const [updated] = await db
        .update(buyer)
        .set({ name: nextName, consentAt: nextConsent })
        .where(eq(buyer.id, existing.id))
        .returning();
      return {
        id: updated.id,
        phone: updated.phone,
        name: updated.name,
        consentAt: updated.consentAt ? updated.consentAt.toISOString() : null,
        createdAt: updated.createdAt.toISOString(),
      };
    }
    const [inserted] = await db
      .insert(buyer)
      .values({
        phone: norm,
        name: params.name || "ग्राहक",
        consentAt: new Date(),
      })
      .returning();
    return {
      id: inserted.id,
      phone: inserted.phone,
      name: inserted.name,
      consentAt: inserted.consentAt ? inserted.consentAt.toISOString() : null,
      createdAt: inserted.createdAt.toISOString(),
    };
  }

  const state = getStore();
  const nowIso = new Date().toISOString();
  let row = state.buyers.find((b) => b.phone && normalizePhone(b.phone) === norm);
  if (!row) {
    row = {
      id: makeId("buyer"),
      phone: norm,
      name: params.name || "ग्राहक",
      consentAt: nowIso,
      createdAt: nowIso,
    };
    state.buyers.push(row);
  } else {
    if (params.name) row.name = params.name;
    if (!row.consentAt) row.consentAt = nowIso;
  }
  saveStore(state);
  return row;
}

export async function updateBuyerName(id: string, name: string): Promise<Buyer | null> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [updated] = await db.update(buyer).set({ name }).where(eq(buyer.id, id)).returning();
    if (!updated) return null;
    return {
      id: updated.id,
      phone: updated.phone,
      name: updated.name,
      consentAt: updated.consentAt ? updated.consentAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
    };
  }
  const state = getStore();
  const row = state.buyers.find((b) => b.id === id);
  if (!row) return null;
  row.name = name;
  saveStore(state);
  return row;
}

export async function createServiceRequestRepo(
  input: Omit<ServiceRequestRecord, "id" | "status" | "createdAt">
): Promise<ServiceRequestRecord> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [row] = await db
      .insert(serviceRequest)
      .values({
        serviceId: input.serviceId,
        providerId: input.providerId,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        district: input.district,
        locality: input.locality,
        preferredTime: input.preferredTime,
        notes: input.notes,
        status: "requested",
      })
      .returning();
    return {
      id: row.id,
      serviceId: row.serviceId,
      providerId: row.providerId,
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      district: row.district,
      locality: row.locality,
      preferredTime: row.preferredTime,
      notes: row.notes,
      status: row.status as ServiceRequestRecord["status"],
      createdAt: row.createdAt.toISOString(),
    };
  }

  const state = getStore();
  if (!state.serviceRequests) state.serviceRequests = [];
  const rec: ServiceRequestRecord = {
    ...input,
    id: makeId("srv"),
    status: "requested",
    createdAt: new Date().toISOString(),
  };
  state.serviceRequests.push(rec);
  saveStore(state);
  return rec;
}

export async function listServiceRequestsRepo(): Promise<ServiceRequestRecord[]> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const rows = await db
      .select()
      .from(serviceRequest)
      .orderBy(desc(serviceRequest.createdAt))
      .limit(50);
    return rows.map((row) => ({
      id: row.id,
      serviceId: row.serviceId,
      providerId: row.providerId,
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      district: row.district,
      locality: row.locality,
      preferredTime: row.preferredTime,
      notes: row.notes,
      status: row.status as ServiceRequestRecord["status"],
      createdAt: row.createdAt.toISOString(),
    }));
  }
  return (getStore().serviceRequests || []).slice(-50).reverse();
}

export async function updateServiceRequestStatusRepo(
  id: string,
  status: ServiceRequestRecord["status"]
): Promise<boolean> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const updated = await db
      .update(serviceRequest)
      .set({ status })
      .where(eq(serviceRequest.id, id))
      .returning({ id: serviceRequest.id });
    return updated.length > 0;
  }
  const state = getStore();
  const row = (state.serviceRequests || []).find((r) => r.id === id);
  if (!row) return false;
  row.status = status;
  saveStore(state);
  return true;
}

export async function deleteBuyerDataDpdp(identifier: string): Promise<void> {
  const norm = normalizePhone(identifier);
  if (getDataBackend() === "supabase") {
    const db = getDb();
    if (norm) {
      await db.delete(serviceRequest).where(eq(serviceRequest.customerPhone, norm));
      await db.delete(customerListOrder).where(eq(customerListOrder.buyerPhone, norm));
      await db.delete(buyer).where(eq(buyer.phone, norm));
    } else {
      await db.delete(searchLog).where(eq(searchLog.buyerId, identifier));
      await db.delete(couponClaim).where(eq(couponClaim.buyerId, identifier));
      await db.delete(customerListOrder).where(eq(customerListOrder.buyerId, identifier));
      await db.delete(buyer).where(eq(buyer.id, identifier));
    }
    await db.insert(deletionRequest).values({
      userType: "buyer",
      identifier,
      status: "completed",
    });
    return;
  }

  const state = getStore();
  state.buyers = state.buyers.filter((b) => b.id !== identifier && (!norm || b.phone !== norm));
  state.searchLogs = state.searchLogs.filter((l) => l.buyerId !== identifier);
  state.couponClaims = state.couponClaims.filter((c) => c.buyerId !== identifier);
  if (norm) {
    state.serviceRequests = (state.serviceRequests || []).filter((sr) => sr.customerPhone !== norm);
    state.customerListOrders = (state.customerListOrders || []).filter(
      (lo) => lo.buyerPhone !== norm && lo.buyerId !== identifier
    );
  } else {
    state.customerListOrders = (state.customerListOrders || []).filter((lo) => lo.buyerId !== identifier);
  }
  state.deletionRequests.push({
    id: makeId("del"),
    userType: "buyer",
    identifier,
    status: "completed",
    createdAt: new Date().toISOString(),
  });
  saveStore(state);
}
