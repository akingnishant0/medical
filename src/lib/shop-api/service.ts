import crypto from "node:crypto";
import { makeId } from "@/lib/store";
import {
  decryptSecret,
  encryptSecret,
  hashApiKey,
  signWebhookPayload,
} from "@/lib/crypto/vault";
import type {
  ApiKeyScope,
  DatabaseState,
  ShopApiKeyRecord,
  ShopWebhookRecord,
  WebhookDeliveryRecord,
  WebhookEventType,
} from "@/lib/types";

const keyRateBuckets = new Map<string, number[]>();

export function createShopApiKey(
  state: DatabaseState,
  params: {
    shopId: string;
    name: string;
    scopes: ApiKeyScope[];
    createdBy?: string | null;
  }
): { record: ShopApiKeyRecord; rawKey: string } {
  if (!state.shopApiKeys) state.shopApiKeys = [];
  const rawToken = crypto.randomBytes(24).toString("base64url");
  const rawKey = `dyk_${rawToken}`;
  const prefix = rawToken.slice(0, 4);
  const keyHash = hashApiKey(rawKey);

  const record: ShopApiKeyRecord = {
    id: makeId("akey"),
    shopId: params.shopId,
    name: params.name.trim() || "API Key",
    prefix,
    keyHash,
    scopes: params.scopes,
    createdBy: params.createdBy || null,
    createdAt: new Date().toISOString(),
    lastUsedAt: null,
    revokedAt: null,
  };
  state.shopApiKeys.push(record);
  return { record, rawKey };
}

export function revokeShopApiKey(
  state: DatabaseState,
  params: { shopId: string; keyId: string }
): ShopApiKeyRecord | null {
  const rec = (state.shopApiKeys || []).find(
    (k) => k.id === params.keyId && k.shopId === params.shopId
  );
  if (!rec) return null;
  rec.revokedAt = new Date().toISOString();
  return rec;
}

export function authenticateShopApiKey(
  state: DatabaseState,
  rawKey: string | null | undefined,
  requiredScope: ApiKeyScope
):
  | { ok: true; record: ShopApiKeyRecord }
  | { ok: false; status: 401 | 403 | 429; error: string } {
  if (!rawKey || !rawKey.trim()) {
    return { ok: false, status: 401, error: "API key missing" };
  }
  const keyHash = hashApiKey(rawKey.trim());
  const rec = (state.shopApiKeys || []).find((k) => k.keyHash === keyHash);
  if (!rec || rec.revokedAt) {
    return { ok: false, status: 401, error: "Invalid or revoked API key" };
  }
  if (!rec.scopes.includes(requiredScope)) {
    return { ok: false, status: 403, error: `Missing required scope: ${requiredScope}` };
  }

  // Per-key rate limit: 60 requests / min
  const now = Date.now();
  const recent = (keyRateBuckets.get(rec.id) || []).filter((t) => now - t < 60_000);
  if (recent.length >= 60) {
    return { ok: false, status: 429, error: "API key rate limit exceeded" };
  }
  recent.push(now);
  keyRateBuckets.set(rec.id, recent);
  rec.lastUsedAt = new Date().toISOString();
  return { ok: true, record: rec };
}

export function createShopWebhook(
  state: DatabaseState,
  params: {
    shopId: string;
    url: string;
    events: WebhookEventType[];
  }
): { ok: true; record: ShopWebhookRecord; secret: string } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(params.url);
  } catch {
    return { ok: false, error: "अमान्य वेबहुक URL।" };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "वेबहुक URL केवल https:// होना चाहिए।" };
  }

  if (!state.shopWebhooks) state.shopWebhooks = [];
  const secret = crypto.randomBytes(24).toString("hex");
  const record: ShopWebhookRecord = {
    id: makeId("wh"),
    shopId: params.shopId,
    url: params.url.trim(),
    events: params.events,
    secretEnc: encryptSecret(secret),
    active: true,
    createdAt: new Date().toISOString(),
  };
  state.shopWebhooks.push(record);
  return { ok: true, record, secret };
}

export async function dispatchShopWebhooks(
  state: DatabaseState,
  params: {
    shopId: string;
    event: WebhookEventType;
    payload: Record<string, unknown>;
    fetcher?: typeof fetch;
  }
): Promise<WebhookDeliveryRecord[]> {
  const hooks = (state.shopWebhooks || []).filter(
    (h) => h.shopId === params.shopId && h.active && h.events.includes(params.event)
  );
  if (!hooks.length) return [];
  if (!state.webhookDeliveries) state.webhookDeliveries = [];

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

    const delivery: WebhookDeliveryRecord = {
      id: makeId("whd"),
      webhookId: h.id,
      event: params.event,
      statusCode,
      attempt,
      createdAt: new Date().toISOString(),
    };
    state.webhookDeliveries.push(delivery);
    logs.push(delivery);
  }
  return logs;
}

export function purgeOldWebhookDeliveries(state: DatabaseState, nowMs = Date.now()): number {
  if (!state.webhookDeliveries) return 0;
  const cutoff = nowMs - 30 * 86_400_000;
  const before = state.webhookDeliveries.length;
  state.webhookDeliveries = state.webhookDeliveries.filter(
    (d) => new Date(d.createdAt).getTime() >= cutoff
  );
  return before - state.webhookDeliveries.length;
}
