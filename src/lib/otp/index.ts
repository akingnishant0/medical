import crypto from "node:crypto";
import { normalizePhone, checkRateLimit, checkRateLimitDistributed } from "../security";
import { msg91OtpProvider, noneOtpProvider, getMobileOtpStatus } from "./provider";

export { msg91OtpProvider, noneOtpProvider, getMobileOtpStatus };

/**
 * Pluggable OTP provider interface.
 * Mock OTP is strictly limited to local development and tests.
 * Production must fail closed until a real, configured provider adapter exists.
 */
export interface OtpProvider {
  name: string;
  sendOtp(params: { phone: string; otp: string; purpose: string }): Promise<{
    sent: boolean;
    devPreviewOtp?: string;
  }>;
}

export interface AdminTestOtpEntry {
  id: string;
  phone: string;
  purpose: string;
  otp: string;
  expiresAt: string;
  createdAt: string;
}

const ADMIN_TEST_OTP_BUFFER: AdminTestOtpEntry[] = [];

export function isAdminTestOtpEnabled(): boolean {
  if (process.env.NODE_ENV === "production") {
    if (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === "production") {
      return false;
    }
    return process.env.VERCEL_ENV === "preview" && process.env.ENABLE_ADMIN_TEST_OTP === "true";
  }
  return true;
}

export function recordAdminTestOtp(params: {
  phone: string;
  purpose: string;
  otp: string;
  ttlMs?: number;
}): void {
  if (!isAdminTestOtpEnabled()) return;
  const now = Date.now();
  for (let i = ADMIN_TEST_OTP_BUFFER.length - 1; i >= 0; i--) {
    if (new Date(ADMIN_TEST_OTP_BUFFER[i].expiresAt).getTime() <= now) {
      ADMIN_TEST_OTP_BUFFER.splice(i, 1);
    }
  }
  ADMIN_TEST_OTP_BUFFER.unshift({
    id: crypto.randomUUID().slice(0, 12),
    phone: normalizePhone(params.phone),
    purpose: params.purpose,
    otp: params.otp,
    expiresAt: new Date(now + (params.ttlMs ?? OTP_CONFIG.ttlMs)).toISOString(),
    createdAt: new Date(now).toISOString(),
  });
  if (ADMIN_TEST_OTP_BUFFER.length > 25) {
    ADMIN_TEST_OTP_BUFFER.length = 25;
  }
}

export function listAdminTestOtps(): AdminTestOtpEntry[] {
  if (!isAdminTestOtpEnabled()) return [];
  const now = Date.now();
  return ADMIN_TEST_OTP_BUFFER.filter((e) => new Date(e.expiresAt).getTime() > now);
}

export const mockOtpProvider: OtpProvider = {
  name: "mock",
  async sendOtp({ phone, otp, purpose }) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Mock OTP provider is disabled in production.");
    }
    recordAdminTestOtp({ phone, otp, purpose });
    if (process.env.NODE_ENV !== "test") {
      console.log(`[DEV MOCK OTP] ${phone}: ${otp} (valid 5 min)`);
    }
    return {
      sent: true,
      devPreviewOtp: otp,
    };
  },
};

export const adminTestOtpProvider: OtpProvider = {
  name: "admin_test",
  async sendOtp({ phone, otp, purpose }) {
    if (!isAdminTestOtpEnabled()) {
      throw new Error("Admin Test OTP is disabled. Set ENABLE_ADMIN_TEST_OTP=true to enable.");
    }
    recordAdminTestOtp({ phone, otp, purpose });
    return {
      sent: true,
      devPreviewOtp: undefined, // Never expose OTP on public main-site API responses
    };
  },
};

export const whatsappOtpProvider: OtpProvider = {
  name: "whatsapp",
  async sendOtp({ phone, otp }) {
    const token = process.env.WHATSAPP_TOKEN?.trim();
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    if (!token || !phoneNumberId) {
      throw new Error("WhatsApp OTP requires WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID.");
    }

    const templateName = process.env.WHATSAPP_OTP_TEMPLATE_NAME?.trim() || "medical_app_otp";
    const languageCode = process.env.WHATSAPP_OTP_TEMPLATE_LANG?.trim() || "hi";
    const components: Array<Record<string, unknown>> = [
      {
        type: "body",
        parameters: [{ type: "text", text: otp }],
      },
    ];
    if (process.env.WHATSAPP_OTP_INCLUDE_BUTTON === "true") {
      components.push({
        type: "button",
        sub_type: "url",
        index: "0",
        parameters: [{ type: "text", text: otp }],
      });
    }

    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: normalizePhone(phone),
        type: "template",
        template: {
          name: templateName,
          language: { code: languageCode },
          components,
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`WhatsApp Cloud API error (${res.status}): ${errBody.slice(0, 200)}`);
    }

    return {
      sent: true,
      devPreviewOtp: undefined,
    };
  },
};

export function getOtpProvider(): OtpProvider {
  const name = (process.env.OTP_PROVIDER || "mock").toLowerCase();
  if (name === "admin_test") {
    if (!isAdminTestOtpEnabled()) {
      throw new Error("Admin Test OTP is disabled. Set ENABLE_ADMIN_TEST_OTP=true to enable.");
    }
    return adminTestOtpProvider;
  }
  if (name === "whatsapp") {
    if (!process.env.WHATSAPP_TOKEN?.trim() || !process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()) {
      throw new Error("WhatsApp OTP requires WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID.");
    }
    return whatsappOtpProvider;
  }
  if (name === "msg91") {
    return msg91OtpProvider;
  }
  if (name === "none") {
    return noneOtpProvider;
  }
  if (name === "mock") {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Mock OTP provider is disabled in production. Configure an approved OTP provider.");
    }
    return mockOtpProvider;
  }
  // Do not silently fall back to mock for an unknown or not-yet-implemented provider.
  throw new Error(`OTP provider "${name}" is not implemented or configured.`);
}

export const OTP_CONFIG = {
  digits: 6,
  ttlMs: 10 * 60 * 1000,
  maxWrongAttempts: 5,
  lockDurationMs: 15 * 60 * 1000,
  rateLimitPerPhone: 5,
  rateLimitPerIp: 15,
  rateLimitWindowMs: 10 * 60 * 1000,
};

export function generateNumericOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(phone: string, otp: string): string {
  const salt = process.env.ADMIN_SESSION_SECRET?.trim() || "otp-hash-domain-sep";
  return crypto
    .createHash("sha256")
    .update(`${normalizePhone(phone)}:${otp.trim()}:${salt}`)
    .digest("hex");
}

export function verifyOtpHash(phone: string, otp: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashOtp(phone, otp), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function checkPersistedWindow(
  buckets: Record<string, number[]>,
  key: string,
  limit: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const recent = (buckets[key] || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= limit) {
    buckets[key] = recent;
    return false;
  }
  recent.push(now);
  buckets[key] = recent;
  return true;
}

/**
 * Checks OTP send rate limits for both phone and IP.
 * Uses persisted store buckets when `buckets` is passed (survives restarts on single-instance deployments).
 * NOTE: Multi-instance serverless production still requires atomic PostgreSQL/Redis rate limiting.
 */
export function checkOtpSendRateLimit(
  phone: string,
  ip: string,
  buckets?: Record<string, number[]>
): { allowed: boolean; reason?: string } {
  const phoneKey = `otp:phone:${normalizePhone(phone)}`;
  const ipKey = `otp:ip:${ip}`;

  if (buckets) {
    if (!checkPersistedWindow(buckets, phoneKey, OTP_CONFIG.rateLimitPerPhone, OTP_CONFIG.rateLimitWindowMs)) {
      return { allowed: false, reason: "इस नंबर पर बहुत बार OTP भेजा गया। कृपया थोड़ी देर बाद कोशिश करें।" };
    }
    if (!checkPersistedWindow(buckets, ipKey, OTP_CONFIG.rateLimitPerIp, OTP_CONFIG.rateLimitWindowMs)) {
      return { allowed: false, reason: "बहुत ज़्यादा OTP अनुरोध। कृपया 10 मिनट बाद कोशिश करें।" };
    }
    return { allowed: true };
  }

  const p = checkRateLimit(phoneKey, OTP_CONFIG.rateLimitPerPhone, OTP_CONFIG.rateLimitWindowMs);
  if (!p.allowed) {
    return { allowed: false, reason: "इस नंबर पर बहुत बार OTP भेजा गया। कृपया थोड़ी देर बाद कोशिश करें।" };
  }
  const ipCheck = checkRateLimit(ipKey, OTP_CONFIG.rateLimitPerIp, OTP_CONFIG.rateLimitWindowMs);
  if (!ipCheck.allowed) {
    return { allowed: false, reason: "बहुत ज़्यादा OTP अनुरोध। कृपया 10 मिनट बाद कोशिश करें।" };
  }
  return { allowed: true };
}

export async function checkOtpSendRateLimitDistributed(
  phone: string,
  ip: string
): Promise<{ allowed: boolean; reason?: string }> {
  const phoneKey = `otp:phone:${normalizePhone(phone)}`;
  const ipKey = `otp:ip:${ip}`;
  const p = await checkRateLimitDistributed(phoneKey, OTP_CONFIG.rateLimitPerPhone, OTP_CONFIG.rateLimitWindowMs);
  if (!p.allowed) {
    return { allowed: false, reason: "इस नंबर पर बहुत बार OTP भेजा गया। कृपया थोड़ी देर बाद कोशिश करें।" };
  }
  const ipCheck = await checkRateLimitDistributed(ipKey, OTP_CONFIG.rateLimitPerIp, OTP_CONFIG.rateLimitWindowMs);
  if (!ipCheck.allowed) {
    return { allowed: false, reason: "बहुत ज़्यादा OTP अनुरोध। कृपया 10 मिनट बाद कोशिश करें।" };
  }
  return { allowed: true };
}
