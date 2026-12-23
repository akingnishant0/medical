import crypto from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { shopApiKey, shopWebhook, webhookDelivery } from "@/db/schema";
import { getStore, saveStore } from "@/lib/store";
import { decryptSecret, encryptSecret, hashApiKey, signWebhookPayload } from "@/lib/crypto/vault";
import { isPrivateOrLoopbackHost } from "@/lib/security";
import {
  authenticateShopApiKey,
  createShopApiKey,
  createShopWebhook,
  dispatchShopWebhooks,
  revokeShopApiKey,
} from "@/lib/shop-api/service";
import type {
  ApiKeyScope,
  ShopApiKeyRecord,
  ShopWebhookRecord,
  WebhookDeliveryRecord,
  WebhookEventType,
} from "@/lib/types";

const keyRateBuckets = new Map<string, number[]>();

function mapDbApiKey(row: typeof shopApiKey.$inferSelect): ShopApiKeyRecord {
  return {
    id: row.id,
    shopId: row.shopId,
    name: row.name,
    prefix: row.prefix,
    keyHash: row.keyHash,
    scopes: (row.scopes || []) as ApiKeyScope[],
    createdBy: row.createdBy || null,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
  };
}

function mapDbWebhook(row: typeof shopWebhook.$inferSelect): ShopWebhookRecord {
  return {
    id: row.id,
    shopId: row.shopId,
    url: row.url,
    events: (row.events || []) as WebhookEventType[],
    secretEnc: row.secretEnc,
    active: row.active,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapDbDelivery(row: typeof webhookDelivery.$inferSelect): WebhookDeliveryRecord {
  return {
    id: row.id,
    webhookId: row.webhookId,
    event: row.event as WebhookEventType,
    statusCode: row.statusCode ?? null,
    attempt: row.attempt,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listShopApiKeysRepo(shopId: string): Promise<ShopApiKeyRecord[]> {
  if (getDataBackend() === "json") {
    return (getStore().shopApiKeys || []).filter((k) => k.shopId === shopId);
  }
  const db = getDb();
  const rows = await db
    .select()
    .from(shopApiKey)
    .where(eq(shopApiKey.shopId, shopId))
    .orderBy(desc(shopApiKey.createdAt));
  return rows.map(mapDbApiKey);
}

export async function createShopApiKeyRepo(params: {
  shopId: string;
  name: string;
  scopes: ApiKeyScope[];
  createdBy?: string | null;
}): Promise<{ record: ShopApiKeyRecord; rawKey: string }> {
  if (getDataBackend() === "json") {
    const state = getStore();
    const res = createShopApiKey(state, params);
    saveStore(state);
    return res;
  }

  const rawToken = crypto.randomBytes(24).toString("base64url");
  const rawKey = `dyk_${rawToken}`;
  const prefix = rawToken.slice(0, 4);
  const keyHash = hashApiKey(rawKey);
  const db = getDb();

  const [inserted] = await db
    .insert(shopApiKey)
    .values({
      shopId: params.shopId,
      name: params.name.trim() || "API Key",
      prefix,
      keyHash,
      scopes: params.scopes,
      createdBy: params.createdBy || null,
    })
    .returning();

  return { record: mapDbApiKey(inserted), rawKey };
}

export async function revokeShopApiKeyRepo(params: {
  shopId: string;
  keyId: string;
}): Promise<ShopApiKeyRecord | null> {
  if (getDataBackend() === "json") {
    const state = getStore();
    const rec = revokeShopApiKey(state, params);
    if (rec) saveStore(state);
    return rec;
  }
  const db = getDb();
  const [updated] = await db
    .update(shopApiKey)
    .set({ revokedAt: new Date() })
    .where(and(eq(shopApiKey.id, params.keyId), eq(shopApiKey.shopId, params.shopId)))
    .returning();
  return updated ? mapDbApiKey(updated) : null;
}

export async function authenticateShopApiKeyRepo(
  rawKey: string | null | undefined,
  requiredScope: ApiKeyScope
): Promise<
  | { ok: true; record: ShopApiKeyRecord }
  | { ok: false; status: 401 | 403 | 429; error: string }
> {
  if (getDataBackend() === "json") {
    const state = getStore();
    const res = authenticateShopApiKey(state, rawKey, requiredScope);
    if (res.ok) saveStore(state);
    return res;
  }

  if (!rawKey || !rawKey.trim()) {
    return { ok: false, status: 401, error: "API key missing" };
  }
  const keyHash = hashApiKey(rawKey.trim());
  const db = getDb();
  const [row] = await db
    .select()
    .from(shopApiKey)
    .where(eq(shopApiKey.keyHash, keyHash))
    .limit(1);

  if (!row || row.revokedAt) {
    return { ok: false, status: 401, error: "Invalid or revoked API key" };
  }
  const rec = mapDbApiKey(row);
  if (!rec.scopes.includes(requiredScope)) {
    return { ok: false, status: 403, error: `Missing required scope: ${requiredScope}` };
  }

  const now = Date.now();
  const recent = (keyRateBuckets.get(rec.id) || []).filter((t) => now - t < 60_000);
  if (recent.length >= 60) {
    return { ok: false, status: 429, error: "API key rate limit exceeded" };
  }
  recent.push(now);
  keyRateBuckets.set(rec.id, recent);

  const nowDate = new Date();
  await db.update(shopApiKey).set({ lastUsedAt: nowDate }).where(eq(shopApiKey.id, rec.id));
  rec.lastUsedAt = nowDate.toISOString();
  return { ok: true, record: rec };
}

export async function listShopWebhooksAndDeliveriesRepo(shopId: string): Promise<{
  webhooks: Array<{
    id: string;
    url: string;
    events: WebhookEventType[];
    active: boolean;
    createdAt: string;
  }>;
  deliveries: WebhookDeliveryRecord[];
}> {
  if (getDataBackend() === "json") {
    const state = getStore();
    const hooks = (state.shopWebhooks || [])
      .filter((h) => h.shopId === shopId)
      .map((h) => ({
        id: h.id,
        url: h.url,
        events: h.events,
        active: h.active,
        createdAt: h.createdAt,
      }));
    const hookIds = new Set(hooks.map((h) => h.id));
    const deliveries = (state.webhookDeliveries || [])
      .filter((d) => hookIds.has(d.webhookId))
      .slice(-50)
      .reverse();
    return { webhooks: hooks, deliveries };
  }

  const db = getDb();
  const hookRows = await db
    .select()
    .from(shopWebhook)
    .where(eq(shopWebhook.shopId, shopId))
    .orderBy(desc(shopWebhook.createdAt));
  const webhooks = hookRows.map((h) => ({
    id: h.id,
    url: h.url,
    events: (h.events || []) as WebhookEventType[],
    active: h.active,
    createdAt: h.createdAt.toISOString(),
  }));

  if (webhooks.length === 0) {
    return { webhooks, deliveries: [] };
  }

  const deliveryRows = await db
    .select()
    .from(webhookDelivery)
    .where(inArray(webhookDelivery.webhookId, webhooks.map((h) => h.id)))
    .orderBy(desc(webhookDelivery.createdAt))
    .limit(50);

  return {
    webhooks,
    deliveries: deliveryRows.map(mapDbDelivery),
  };
}

export async function createShopWebhookRepo(params: {
  shopId: string;
  url: string;
  events: WebhookEventType[];
}): Promise<{ ok: true; record: ShopWebhookRecord; secret: string } | { ok: false; error: string }> {
  if (getDataBackend() === "json") {
    const state = getStore();
    const res = createShopWebhook(state, params);
    if (res.ok) saveStore(state);
    return res;
  }

  let parsed: URL;
  try {
    parsed = new URL(params.url);
  } catch {
    return { ok: false, error: "अमान्य वेबहुक URL।" };
  }
  if (parsed.protocol !== "https:" || isPrivateOrLoopbackHost(parsed.hostname)) {
    return { ok: false, error: "वेबहुक URL केवल पब्लिक https:// होना चाहिए।" };
  }

  const secret = crypto.randomBytes(24).toString("hex");
  const db = getDb();
  const [inserted] = await db
    .insert(shopWebhook)
    .values({
      shopId: params.shopId,
      url: params.url.trim(),
      events: params.events,
      secretEnc: encryptSecret(secret),
      active: true,
    })
    .returning();

  return { ok: true, record: mapDbWebhook(inserted), secret };
}

export async function deleteShopWebhookRepo(params: {
  shopId: string;
  webhookId: string;
}): Promise<boolean> {
  if (getDataBackend() === "json") {
    const state = getStore();
    if (!state.shopWebhooks) return false;
    const before = state.shopWebhooks.length;
    state.shopWebhooks = state.shopWebhooks.filter(
      (w) => !(w.id === params.webhookId && w.shopId === params.shopId)
    );
    if (state.shopWebhooks.length === before) return false;
    saveStore(state);
    return true;
  }

  const db = getDb();
  const deleted = await db
    .delete(shopWebhook)
    .where(and(eq(shopWebhook.id, params.webhookId), eq(shopWebhook.shopId, params.shopId)))
    .returning({ id: shopWebhook.id });
  return deleted.length > 0;
}

export async function dispatchShopWebhooksRepo(params: {
  shopId: string;
  event: WebhookEventType;
  payload: Record<string, unknown>;
  fetcher?: typeof fetch;
}): Promise<WebhookDeliveryRecord[]> {
  if (getDataBackend() === "json") {
    const state = getStore();
    const logs = await dispatchShopWebhooks(state, params);
    if (logs.length > 0) saveStore(state);
    return logs;
  }

  const db = getDb();
  const hookRows = await db
    .select()
    .from(shopWebhook)
    .where(and(eq(shopWebhook.shopId, params.shopId), eq(shopWebhook.active, true)));
  const hooks = hookRows
    .map(mapDbWebhook)
    .filter((h) => h.events.includes(params.event));
  if (!hooks.length) return [];

  const doFetch = params.fetcher || fetch;
  const bodyJson = JSON.stringify({
    event: params.event,
    shopId: params.shopId,
    timestamp: new Date().toISOString(),
    data: params.payload,
  });

  const logs: WebhookDeliveryRecord[] = [];
  for (const h of hooks) {
    const secret = decryptSecret(h.secretEnc);
    const sig = signWebhookPayload(secret, bodyJson);
    let statusCode: number | null = null;
    let attempt = 0;

    while (attempt < 2) {
      attempt += 1;
      try {
        const res = await doFetch(h.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-MedicalApp-Event": params.event,
            "X-MedicalApp-Signature": sig,
          },
          body: bodyJson,
          signal: AbortSignal.timeout(5000),
        });
        statusCode = res.status;
        if (res.ok) break;
      } catch {
        statusCode = 0;
      }
    }

    const [inserted] = await db
      .insert(webhookDelivery)
      .values({
        webhookId: h.id,
        event: params.event,
        statusCode,
        attempt,
      })
      .returning();
    logs.push(mapDbDelivery(inserted));
  }
  return logs;
}
