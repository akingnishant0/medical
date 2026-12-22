import crypto from "node:crypto";

const DEV_FALLBACK_ENC_KEY = "dev-only-app-enc-key-32bytes-pad";
const DEV_FALLBACK_PEPPER = "dev-only-api-key-pepper";

function getEncryptionKeyBytes(): Buffer {
  const raw = process.env.APP_ENC_KEY;
  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("APP_ENC_KEY is required in production");
    }
    return crypto.createHash("sha256").update(DEV_FALLBACK_ENC_KEY).digest();
  }
  return crypto.createHash("sha256").update(raw).digest();
}

export function getApiKeyPepper(): string {
  const raw = process.env.API_KEY_PEPPER;
  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("API_KEY_PEPPER is required in production");
    }
    return DEV_FALLBACK_PEPPER;
  }
  return raw;
}

export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKeyBytes();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${enc.toString("base64url")}`;
}

export function decryptSecret(encoded: string): string {
  const parts = encoded.split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted payload");
  const [ivStr, tagStr, dataStr] = parts;
  const key = getEncryptionKeyBytes();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivStr, "base64url"));
  decipher.setAuthTag(Buffer.from(tagStr, "base64url"));
  const dec = Buffer.concat([decipher.update(Buffer.from(dataStr, "base64url")), decipher.final()]);
  return dec.toString("utf8");
}

export function hashApiKey(rawKey: string): string {
  return crypto
    .createHash("sha256")
    .update(`${getApiKeyPepper()}:${rawKey}`)
    .digest("hex");
}

export function hashPhoneForOptin(phone: string): string {
  const clean = phone.replace(/\D/g, "");
  return crypto.createHash("sha256").update(`${getApiKeyPepper()}:${clean}`).digest("hex");
}

export function signWebhookPayload(secret: string, bodyJson: string): string {
  return crypto.createHmac("sha256", secret).update(bodyJson).digest("hex");
}

export function verifyWebhookSignature(secret: string, bodyJson: string, sigHex: string): boolean {
  const expected = signWebhookPayload(secret, bodyJson);
  const a = Buffer.from(sigHex, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function maskSecret(raw: string): string {
  if (!raw || raw.length < 6) return "••••••";
  return `${raw.slice(0, 4)}••••${raw.slice(-2)}`;
}
