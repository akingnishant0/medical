import { and, count, eq, isNull } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { messageOptin, shopWhatsapp } from "@/db/schema";
import { getStore, saveStore } from "@/lib/store";
import { decryptSecret, encryptSecret, hashPhoneForOptin, maskSecret } from "@/lib/crypto/vault";
import {
  getMaskedShopWhatsappConfig,
  hasActiveOptin,
  optOutMessage,
  recordMessageOptin,
  saveShopWhatsappConfig,
  sendShopWhatsappMessage,
} from "@/lib/whatsapp/cloud";
import type { MessageOptinRecord } from "@/lib/types";

export async function getMaskedShopWhatsappConfigRepo(shopId: string) {
  if (getDataBackend() === "json") {
    return getMaskedShopWhatsappConfig(getStore(), shopId);
  }
  const db = getDb();
  const [cfg] = await db
    .select()
    .from(shopWhatsapp)
    .where(eq(shopWhatsapp.shopId, shopId))
    .limit(1);
  if (!cfg) return null;

  let maskedToken = "••••••";
  try {
    maskedToken = maskSecret(decryptSecret(cfg.tokenEnc));
  } catch {
    maskedToken = "••••••";
  }
  return {
    shopId: cfg.shopId,
    phoneNumberId: cfg.phoneNumberId,
    wabaId: cfg.wabaId,
    maskedToken,
    status: cfg.status,
    connectedAt: cfg.connectedAt.toISOString(),
  };
}

export async function saveShopWhatsappConfigRepo(params: {
  shopId: string;
  phoneNumberId: string;
  wabaId: string;
  accessToken: string;
}) {
  if (getDataBackend() === "json") {
    const state = getStore();
    const saved = saveShopWhatsappConfig(state, params);
    saveStore(state);
    return saved;
  }

  const db = getDb();
  const tokenEnc = encryptSecret(params.accessToken.trim());
  const now = new Date();
  const [existing] = await db
    .select({ shopId: shopWhatsapp.shopId })
    .from(shopWhatsapp)
    .where(eq(shopWhatsapp.shopId, params.shopId))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(shopWhatsapp)
      .set({
        phoneNumberId: params.phoneNumberId.trim(),
        wabaId: params.wabaId.trim(),
        tokenEnc,
        status: "connected",
        connectedAt: now,
      })
      .where(eq(shopWhatsapp.shopId, params.shopId))
      .returning();
    return updated;
  }

  const [inserted] = await db
    .insert(shopWhatsapp)
    .values({
      shopId: params.shopId,
      phoneNumberId: params.phoneNumberId.trim(),
      wabaId: params.wabaId.trim(),
      tokenEnc,
      status: "connected",
      connectedAt: now,
    })
    .returning();
  return inserted;
}

export async function countActiveMessageOptinsRepo(shopId: string): Promise<number> {
  if (getDataBackend() === "json") {
    return (getStore().messageOptins || []).filter(
      (o) => o.shopId === shopId && !o.optedOutAt
    ).length;
  }
  const db = getDb();
  const [row] = await db
    .select({ total: count() })
    .from(messageOptin)
    .where(and(eq(messageOptin.shopId, shopId), isNull(messageOptin.optedOutAt)));
  return Number(row?.total || 0);
}

export async function recordMessageOptinRepo(params: {
  shopId: string;
  phone: string;
  bookingId?: string | null;
  optedIn: boolean;
}): Promise<MessageOptinRecord | null> {
  if (!params.optedIn) return null;
  if (getDataBackend() === "json") {
    const state = getStore();
    const rec = recordMessageOptin(state, params);
    if (rec) saveStore(state);
    return rec;
  }
  const db = getDb();
  const phoneHash = hashPhoneForOptin(params.phone);
  const [inserted] = await db
    .insert(messageOptin)
    .values({
      shopId: params.shopId,
      phoneHash,
      bookingId: params.bookingId || null,
    })
    .returning();
  return {
    id: inserted.id,
    shopId: inserted.shopId,
    phoneHash: inserted.phoneHash,
    bookingId: inserted.bookingId || null,
    optedInAt: inserted.optedInAt.toISOString(),
    optedOutAt: inserted.optedOutAt ? inserted.optedOutAt.toISOString() : null,
  };
}

export async function optOutMessageRepo(shopId: string, phone: string): Promise<boolean> {
  if (getDataBackend() === "json") {
    const state = getStore();
    const changed = optOutMessage(state, shopId, phone);
    if (changed) saveStore(state);
    return changed;
  }
  const db = getDb();
  const phoneHash = hashPhoneForOptin(phone);
  const updated = await db
    .update(messageOptin)
    .set({ optedOutAt: new Date() })
    .where(
      and(
        eq(messageOptin.shopId, shopId),
        eq(messageOptin.phoneHash, phoneHash),
        isNull(messageOptin.optedOutAt)
      )
    )
    .returning({ id: messageOptin.id });
  return updated.length > 0;
}

export async function hasActiveOptinRepo(shopId: string, phone: string): Promise<boolean> {
  if (getDataBackend() === "json") {
    return hasActiveOptin(getStore(), shopId, phone);
  }
  const db = getDb();
  const phoneHash = hashPhoneForOptin(phone);
  const rows = await db
    .select({ id: messageOptin.id })
    .from(messageOptin)
    .where(
      and(
        eq(messageOptin.shopId, shopId),
        eq(messageOptin.phoneHash, phoneHash),
        isNull(messageOptin.optedOutAt)
      )
    )
    .limit(1);
  return rows.length > 0;
}

export async function sendShopWhatsappMessageRepo(params: {
  shopId: string;
  toPhone: string;
  text: string;
  templateName?: string;
  fetcher?: typeof fetch;
}): Promise<
  | { ok: true; via: "cloud_api" }
  | { ok: false; reason: "NO_OPTIN" | "NOT_CONNECTED" | "API_ERROR"; fallbackWaUrl: string }
> {
  if (getDataBackend() === "json") {
    return sendShopWhatsappMessage(getStore(), params);
  }

  const cleanPhone = params.toPhone.replace(/\D/g, "");
  const fallbackWaUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(params.text)}`;

  if (!(await hasActiveOptinRepo(params.shopId, params.toPhone))) {
    return { ok: false, reason: "NO_OPTIN", fallbackWaUrl };
  }

  const db = getDb();
  const [cfg] = await db
    .select()
    .from(shopWhatsapp)
    .where(eq(shopWhatsapp.shopId, params.shopId))
    .limit(1);
  if (!cfg) {
    return { ok: false, reason: "NOT_CONNECTED", fallbackWaUrl };
  }

  const token = decryptSecret(cfg.tokenEnc);
  const doFetch = params.fetcher || fetch;
  try {
    const body = params.templateName
      ? {
          messaging_product: "whatsapp",
          to: cleanPhone,
          type: "template",
          template: { name: params.templateName, language: { code: "hi" } },
        }
      : {
          messaging_product: "whatsapp",
          to: cleanPhone,
          type: "text",
          text: { body: params.text },
        };

    const res = await doFetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(cfg.phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) {
      return { ok: false, reason: "API_ERROR", fallbackWaUrl };
    }
    return { ok: true, via: "cloud_api" };
  } catch {
    return { ok: false, reason: "API_ERROR", fallbackWaUrl };
  }
}
