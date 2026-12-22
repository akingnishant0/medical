import { eq, desc } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { shopDocument } from "@/db/schema";
import { getStore, saveStore, makeId } from "@/lib/store";
import { getPrivateStorage } from "@/lib/storage";
import type { ShopDocument } from "@/lib/types";

function mapDocRow(r: typeof shopDocument.$inferSelect): ShopDocument {
  return {
    id: r.id,
    shopId: r.shopId,
    docType: r.docType,
    title: r.title,
    docNumber: r.docNumber,
    issuingAuthority: r.issuingAuthority,
    issuedOn: r.issuedOn,
    validTill: r.validTill,
    filePath: r.filePath,
    mimeType: r.mimeType,
    isPublic: r.isPublic,
    verifiedBy: r.verifiedBy,
    verifiedAt: r.verifiedAt ? r.verifiedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function listShopDocumentsRepo(shopId: string): Promise<ShopDocument[]> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const rows = await db
      .select()
      .from(shopDocument)
      .where(eq(shopDocument.shopId, shopId))
      .orderBy(desc(shopDocument.createdAt));
    return rows.map(mapDocRow);
  }
  return (getStore().shopDocuments || []).filter((d) => d.shopId === shopId);
}

export async function findShopDocumentById(id: string): Promise<ShopDocument | null> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [r] = await db.select().from(shopDocument).where(eq(shopDocument.id, id)).limit(1);
    return r ? mapDocRow(r) : null;
  }
  return (getStore().shopDocuments || []).find((d) => d.id === id) || null;
}

export async function createShopDocumentRepo(
  input: Omit<ShopDocument, "id" | "createdAt" | "updatedAt">
): Promise<ShopDocument> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [r] = await db
      .insert(shopDocument)
      .values({
        shopId: input.shopId,
        docType: input.docType,
        title: input.title,
        docNumber: input.docNumber,
        issuingAuthority: input.issuingAuthority,
        issuedOn: input.issuedOn || null,
        validTill: input.validTill || null,
        filePath: input.filePath,
        mimeType: input.mimeType,
        isPublic: input.isPublic,
        status: input.verifiedAt ? "verified" : "submitted",
      })
      .returning();
    return mapDocRow(r);
  }

  const state = getStore();
  if (!state.shopDocuments) state.shopDocuments = [];
  const now = new Date().toISOString();
  const doc: ShopDocument = { ...input, id: makeId("doc"), createdAt: now, updatedAt: now };
  state.shopDocuments.push(doc);
  saveStore(state);
  return doc;
}

export async function listAllShopDocumentsRepo(): Promise<ShopDocument[]> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const rows = await db
      .select()
      .from(shopDocument)
      .orderBy(desc(shopDocument.createdAt));
    return rows.map(mapDocRow);
  }
  return [...(getStore().shopDocuments || [])];
}

export async function updateShopDocumentRepo(
  id: string,
  patch: { isPublic?: boolean; verifiedAt?: string | null; verifiedBy?: string | null }
): Promise<ShopDocument | null> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const existing = await findShopDocumentById(id);
    if (!existing) return null;
    const nextVerifiedAt = patch.verifiedAt !== undefined ? (patch.verifiedAt ? new Date(patch.verifiedAt) : null) : existing.verifiedAt ? new Date(existing.verifiedAt) : null;
    const nextVerifiedBy = patch.verifiedBy !== undefined ? patch.verifiedBy : existing.verifiedBy;
    const nextPublic = patch.isPublic !== undefined ? patch.isPublic : existing.isPublic;
    const [r] = await db
      .update(shopDocument)
      .set({
        isPublic: nextPublic,
        verifiedAt: nextVerifiedAt,
        verifiedBy: nextVerifiedBy,
        status: nextVerifiedAt ? "verified" : "submitted",
        updatedAt: new Date(),
      })
      .where(eq(shopDocument.id, id))
      .returning();
    return r ? mapDocRow(r) : null;
  }

  const state = getStore();
  const doc = (state.shopDocuments || []).find((d) => d.id === id);
  if (!doc) return null;
  if (patch.isPublic !== undefined) doc.isPublic = patch.isPublic;
  if (patch.verifiedAt !== undefined) doc.verifiedAt = patch.verifiedAt;
  if (patch.verifiedBy !== undefined) doc.verifiedBy = patch.verifiedBy;
  doc.updatedAt = new Date().toISOString();
  saveStore(state);
  return doc;
}

export async function deleteShopDocumentRepo(id: string, shopId?: string): Promise<boolean> {
  const existing = await findShopDocumentById(id);
  if (!existing) return false;
  if (shopId && existing.shopId !== shopId) return false;

  if (existing.filePath) {
    await getPrivateStorage().remove(existing.filePath).catch(() => {});
  }

  if (getDataBackend() === "supabase") {
    const db = getDb();
    await db.delete(shopDocument).where(eq(shopDocument.id, id));
    return true;
  }

  const state = getStore();
  state.shopDocuments = (state.shopDocuments || []).filter((d) => d.id !== id);
  saveStore(state);
  return true;
}
