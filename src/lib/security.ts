import crypto from "node:crypto";
import type { AdminRole } from "./types";

let devEphemeralSecret: string | null = null;

/**
 * Resolve the session signing secret strictly from ADMIN_SESSION_SECRET.
 * In production, fail closed (throw) if missing or too short.
 * In local dev/test, use an ephemeral random per-process secret (never a hardcoded string).
 */
export function getSessionSecret(): string {
  const configured = process.env.ADMIN_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "ADMIN_SESSION_SECRET environment variable must be set (min 16 characters) in production."
    );
  }
  if (!devEphemeralSecret) {
    devEphemeralSecret = crypto.randomBytes(32).toString("hex");
  }
  return devEphemeralSecret;
}

/** Password hashing using Node built-in scrypt (zero native binary dependencies). */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexKey] = parts;
  const expected = Buffer.from(hexKey, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

/** Timing-safe plaintext secret comparison for env-configured credentials. */
export function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: AdminRole | "shopkeeper" | "wholesaler" | "buyer";
  shopId?: string;
  wholesalerId?: string;
  buyerId?: string;
  iat?: number;
  exp: number;
}

export function createSessionToken(payload: Omit<SessionPayload, "exp" | "iat">): string {
  const now = Date.now();
  const full: SessionPayload = {
    ...payload,
    iat: now,
    exp: now + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const body = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function isSessionValidForPasswordChange(
  session: SessionPayload | null,
  passwordChangedAt?: string | null
): boolean {
  if (!session) return false;
  if (!passwordChangedAt) return true;
  const changedMs = new Date(passwordChangedAt).getTime();
  if (!Number.isFinite(changedMs)) return true;
  const issuedAt = typeof session.iat === "number" ? session.iat : 0;
  return issuedAt >= changedMs;
}

export interface PasswordResetTokenPayload {
  purpose: "pwd_reset";
  role: "buyer" | "shopkeeper" | "wholesaler";
  userId: string;
  email: string;
  pwdFp: string;
  iat: number;
  exp: number;
}

/** Short SHA-256 fingerprint of the current password hash so reset tokens are strictly single-use. */
export function hashPasswordFingerprint(passwordHash: string | null | undefined): string {
  return crypto
    .createHash("sha256")
    .update(passwordHash || "none")
    .digest("hex")
    .slice(0, 16);
}

/** Creates an HMAC-signed, 15-minute, single-use password reset token. */
export function createPasswordResetToken(params: {
  role: "buyer" | "shopkeeper" | "wholesaler";
  userId: string;
  email: string;
  currentPasswordHash: string | null | undefined;
}): string {
  const now = Date.now();
  const payload: PasswordResetTokenPayload = {
    purpose: "pwd_reset",
    role: params.role,
    userId: params.userId,
    email: params.email.trim().toLowerCase(),
    pwdFp: hashPasswordFingerprint(params.currentPasswordHash),
    iat: now,
    exp: now + 15 * 60 * 1000,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifyPasswordResetToken(
  token: string | undefined | null
): PasswordResetTokenPayload | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as PasswordResetTokenPayload;
    if (payload.purpose !== "pwd_reset") return null;
    if (!payload.exp || payload.exp < Date.now()) return null;
    if (!payload.userId || !payload.email || !payload.pwdFp) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Validates Meta WhatsApp Cloud API X-Hub-Signature-256 header. */
export function verifyWhatsappSignature(rawBody: string, signatureHeader: string | null): boolean {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) {
    // In local dev without WHATSAPP_APP_SECRET configured, allow simulated requests only when not in prod.
    return process.env.NODE_ENV !== "production";
  }
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const provided = signatureHeader.slice("sha256=".length);
  const expected = crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const a = Buffer.from(provided, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Simple in-memory sliding window rate limiter with bounded TTL cleanup. */
const buckets = new Map<string, number[]>();

export const RATE_LIMIT_POLICIES = {
  adminLoginIp: { limit: 15, windowMs: 10 * 60_000 },
  adminLoginEmail: { limit: 10, windowMs: 10 * 60_000 },
  support: { limit: 20, windowMs: 60_000 },
  privacy: { limit: 30, windowMs: 60_000 },
  booking: { limit: 10, windowMs: 60 * 60_000 },
  appointment: { limit: 10, windowMs: 60 * 60_000 },
  inquiryIp: { limit: 15, windowMs: 15 * 60_000 },
  inquiryPhone: { limit: 5, windowMs: 15 * 60_000 },
} as const;

export function resetRateLimitBucketsForTests(): void {
  buckets.clear();
}

export function checkRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  if (buckets.size > 1000) {
    for (const [k, list] of buckets.entries()) {
      const fresh = list.filter((ts) => ts > cutoff);
      if (fresh.length === 0) buckets.delete(k);
      else buckets.set(k, fresh);
    }
  }
  const history = (buckets.get(key) || []).filter((ts) => ts > cutoff);
  if (history.length >= limit) {
    buckets.set(key, history);
    return { allowed: false, remaining: 0, resetAt: history[0] + windowMs };
  }
  history.push(now);
  buckets.set(key, history);
  return { allowed: true, remaining: Math.max(0, limit - history.length), resetAt: now + windowMs };
}

const REDIS_LUA_FIXED_WINDOW =
  "local c = redis.call('INCR', KEYS[1]); if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); end; local t = redis.call('PTTL', KEYS[1]); return {c, t};";

/**
 * Distributed atomic rate limiter backed by Upstash Redis REST (`EVAL`).
 * Falls back safely to in-memory `checkRateLimit` when Redis env vars are absent
 * (local dev/test) or if Redis is temporarily unreachable.
 */
export async function checkRateLimitDistributed(
  key: string,
  limit = 60,
  windowMs = 60_000
): Promise<{ allowed: boolean; remaining: number; resetAt: number; backend: "redis" | "memory" }> {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!restUrl || !restToken) {
    const local = checkRateLimit(key, limit, windowMs);
    return { ...local, backend: "memory" };
  }

  try {
    const res = await fetch(restUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["EVAL", REDIS_LUA_FIXED_WINDOW, "1", `rl:${key}`, String(windowMs)]),
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });

    if (res.ok) {
      const payload = (await res.json()) as { result?: [number, number] };
      if (Array.isArray(payload.result) && typeof payload.result[0] === "number") {
        const count = payload.result[0];
        const pttl = typeof payload.result[1] === "number" && payload.result[1] > 0 ? payload.result[1] : windowMs;
        return {
          allowed: count <= limit,
          remaining: Math.max(0, limit - count),
          resetAt: Date.now() + pttl,
          backend: "redis",
        };
      }
    }
  } catch {
    // Fail-safe fallback to in-memory limiter if Redis is unavailable
  }

  const local = checkRateLimit(key, limit, windowMs);
  return { ...local, backend: "memory" };
}

const ADMIN_ROLES = new Set(["admin", "ops", "owner", "reviewer"]);

/** Verifies `dy_admin_session` cookie AND enforces an admin/ops/owner/reviewer role. */
export function requireAdminSession(
  adminCookieValue: string | undefined | null
): SessionPayload | null {
  const session = verifySessionToken(adminCookieValue);
  if (!session || !ADMIN_ROLES.has(session.role)) return null;
  return session;
}

/** Extracts the first client IP from x-forwarded-for or x-real-ip. */
export function normalizeClientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "local";
}

/** Blocks loopback, link-local (metadata), and RFC1918 private hosts for SSRF protection. */
export function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h === "::1" ||
    h === "0.0.0.0" ||
    h.startsWith("fe80:") ||
    h.startsWith("fc") ||
    h.startsWith("fd")
  ) {
    return true;
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function sanitizeText(value: string, maxLen = 500): string {
  return value.replace(/\0/g, "").trim().slice(0, maxLen);
}

/**
 * Returns a safe, secret-free Hindi diagnostic message for server/DB config failures.
 */
export function describeServerConfigError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || "");
  const code = (err as { code?: string })?.code || "";

  if (msg.includes("ADMIN_SESSION_SECRET")) {
    return "सर्वर कॉन्फ़िगरेशन अधूरा है (ADMIN_SESSION_SECRET Vercel में सेट नहीं है)।";
  }
  if (msg.includes("DATA_BACKEND=json is disabled")) {
    return "सर्वर कॉन्फ़िगरेशन अधूरा है (Vercel में DATA_BACKEND=supabase सेट करें)।";
  }
  if (msg.includes("DATABASE_URL is required")) {
    return "सर्वर कॉन्फ़िगरेशन अधूरा है (Vercel में DATABASE_URL सेट नहीं है)।";
  }
  if (
    code === "ENOTFOUND" ||
    code === "ECONNREFUSED" ||
    code === "ETIMEDOUT" ||
    code === "ENETUNREACH" ||
    msg.includes("ENOTFOUND") ||
    msg.includes("ECONNREFUSED") ||
    msg.includes("ENETUNREACH")
  ) {
    return "डेटाबेस से कनेक्ट नहीं हो पा रहा — Vercel में DATABASE_URL (पोर्ट 6543 Transaction Pooler) जाँचें।";
  }
  if (code === "28P01" || msg.includes("password authentication") || msg.includes("SASL") || msg.includes("URI")) {
    return "DATABASE_URL पासवर्ड त्रुटि — पासवर्ड के @ को %40 और # को %23 में बदलकर सेव करें।";
  }
  if (code === "42P01" || code === "42703") {
    return "डेटाबेस टेबल या कॉलम अधूरा है — Supabase SQL माइग्रेशन जाँचें।";
  }
  return `सर्वर त्रुटि (${code || "DB/ENV"}) — कृपया Vercel Environment Variables जाँचें।`;
}
