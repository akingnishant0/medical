import { makeId } from "@/lib/store";
import { decryptSecret, encryptSecret, hashPhoneForOptin, maskSecret } from "@/lib/crypto/vault";
import type { DatabaseState, MessageOptinRecord, ShopWhatsappRecord } from "@/lib/types";

export function saveShopWhatsappConfig(
  state: DatabaseState,
  params: {
    shopId: string;
    phoneNumberId: string;
    wabaId: string;
    accessToken: string;
  }
): ShopWhatsappRecord {
  if (!state.shopWhatsappConfigs) state.shopWhatsappConfigs = [];
  const tokenEnc = encryptSecret(params.accessToken.trim());
  const existing = state.shopWhatsappConfigs.find((c) => c.shopId === params.shopId);
  if (existing) {
    existing.phoneNumberId = params.phoneNumberId.trim();
    existing.wabaId = params.wabaId.trim();
    existing.tokenEnc = tokenEnc;
    existing.status = "connected";
    existing.connectedAt = new Date().toISOString();
    return existing;
  }
  const created: ShopWhatsappRecord = {
    shopId: params.shopId,
    phoneNumberId: params.phoneNumberId.trim(),
    wabaId: params.wabaId.trim(),
    tokenEnc,
    status: "connected",
    connectedAt: new Date().toISOString(),
  };
  state.shopWhatsappConfigs.push(created);
  return created;
}

export function getMaskedShopWhatsappConfig(state: DatabaseState, shopId: string) {
  const cfg = (state.shopWhatsappConfigs || []).find((c) => c.shopId === shopId);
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
    connectedAt: cfg.connectedAt,
  };
}

export function recordMessageOptin(
  state: DatabaseState,
  params: { shopId: string; phone: string; bookingId?: string | null; optedIn: boolean }
): MessageOptinRecord | null {
  if (!params.optedIn) return null;
  if (!state.messageOptins) state.messageOptins = [];
  const phoneHash = hashPhoneForOptin(params.phone);
  const rec: MessageOptinRecord = {
    id: makeId("opt"),
    shopId: params.shopId,
    phoneHash,
    bookingId: params.bookingId || null,
    optedInAt: new Date().toISOString(),
    optedOutAt: null,
  };
  state.messageOptins.push(rec);
  return rec;
}

export function optOutMessage(state: DatabaseState, shopId: string, phone: string): boolean {
  const phoneHash = hashPhoneForOptin(phone);
  let changed = false;
  for (const r of state.messageOptins || []) {
    if (r.shopId === shopId && r.phoneHash === phoneHash && !r.optedOutAt) {
      r.optedOutAt = new Date().toISOString();
      changed = true;
    }
  }
  return changed;
}

export function hasActiveOptin(state: DatabaseState, shopId: string, phone: string): boolean {
  const phoneHash = hashPhoneForOptin(phone);
  return (state.messageOptins || []).some(
    (r) => r.shopId === shopId && r.phoneHash === phoneHash && !r.optedOutAt
  );
}

/**
 * Sends a single transactional WhatsApp message via the shop's own Cloud API account.
 * Refuses if customer has not opted in (or opted out). Falls back to wa.me URL on API failure.
 */
export async function sendShopWhatsappMessage(
  state: DatabaseState,
  params: {
    shopId: string;
    toPhone: string;
    text: string;
    templateName?: string;
    fetcher?: typeof fetch;
  }
): Promise<
  | { ok: true; via: "cloud_api" }
  | { ok: false; reason: "NO_OPTIN" | "NOT_CONNECTED" | "API_ERROR"; fallbackWaUrl: string }
> {
  const cleanPhone = params.toPhone.replace(/\D/g, "");
  const fallbackWaUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(params.text)}`;

  if (!hasActiveOptin(state, params.shopId, params.toPhone)) {
    return { ok: false, reason: "NO_OPTIN", fallbackWaUrl };
  }

  const cfg = (state.shopWhatsappConfigs || []).find((c) => c.shopId === params.shopId);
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
