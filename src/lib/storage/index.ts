import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const SUPABASE_PRIVATE_BUCKET = "shop-documents";
export const SUPABASE_PUBLIC_BUCKET = "shop-public";

/**
 * Pluggable private & public file storage interface.
 * - `local`: .data/private-docs/ (local demo/tests only)
 * - `supabase`: Supabase Storage private bucket `shop-documents` (`{shop_id}/{document_id}.{ext}`)
 *   served via short-lived signed URLs, and public bucket `shop-public` for shop photos & QR images.
 */
export interface PrivateStorageProvider {
  name: string;
  save(params: {
    namespace: string;
    originalFileName: string;
    bytes: Uint8Array;
    bucket?: "private" | "public";
    objectKey?: string;
  }): Promise<{
    key: string;
    mimeType: string;
  }>;
  read(key: string): Promise<Buffer | null>;
  createSignedUrl(key: string, expiresInSeconds?: number): Promise<string | null>;
  remove(key: string): Promise<void>;
}

const LOCAL_ROOT = path.join(process.cwd(), ".data", "private-docs");
const ALLOWED_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".pdf", ".csv"]);

function inferMime(ext: string): string {
  const map: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
    ".csv": "text/csv; charset=utf-8",
  };
  return map[ext] || "application/octet-stream";
}

export const localPrivateStorage: PrivateStorageProvider = {
  name: "local",
  async save({ namespace, originalFileName, bytes }) {
    const ext = path.extname(originalFileName || "").toLowerCase();
    const safeExt = ALLOWED_EXT.has(ext) ? ext : ".bin";
    const safeNs = namespace.replace(/[^a-zA-Z0-9_-]/g, "_");
    const key = `${safeNs}_${crypto.randomUUID().slice(0, 12)}${safeExt}`;
    fs.mkdirSync(LOCAL_ROOT, { recursive: true });
    fs.writeFileSync(path.join(LOCAL_ROOT, key), Buffer.from(bytes));
    return { key, mimeType: inferMime(safeExt) };
  },
  async read(key) {
    const safe = path.basename(key);
    const full = path.join(LOCAL_ROOT, safe);
    if (!full.startsWith(LOCAL_ROOT) || !fs.existsSync(full)) return null;
    return fs.readFileSync(full);
  },
  async createSignedUrl() {
    return null;
  },
  async remove(key) {
    const safe = path.basename(key);
    const full = path.join(LOCAL_ROOT, safe);
    if (full.startsWith(LOCAL_ROOT) && fs.existsSync(full)) {
      fs.unlinkSync(full);
    }
  },
};

function getSupabaseStorageEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    throw new Error("Supabase Storage requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  }
  return { url, serviceKey };
}

export const supabaseStorageProvider: PrivateStorageProvider = {
  name: "supabase",
  async save({ namespace, originalFileName, bytes, bucket = "private", objectKey }) {
    const { url, serviceKey } = getSupabaseStorageEnv();
    const ext = path.extname(originalFileName || "").toLowerCase();
    const safeExt = ALLOWED_EXT.has(ext) ? ext : ".bin";
    const mimeType = inferMime(safeExt);
    const safeNs = namespace.replace(/[^a-zA-Z0-9_-]/g, "_");
    const bucketName = bucket === "public" ? SUPABASE_PUBLIC_BUCKET : SUPABASE_PRIVATE_BUCKET;
    const key = objectKey || `${safeNs}/${crypto.randomUUID()}${safeExt}`;

    const res = await fetch(`${url}/storage/v1/object/${bucketName}/${key}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        "Content-Type": mimeType,
        "x-upsert": "true",
      },
      body: Buffer.from(bytes),
    });
    if (!res.ok) {
      throw new Error(`Supabase storage upload failed (${res.status})`);
    }
    return { key, mimeType };
  },
  async read(key) {
    const { url, serviceKey } = getSupabaseStorageEnv();
    const res = await fetch(`${url}/storage/v1/object/${SUPABASE_PRIVATE_BUCKET}/${key}`, {
      headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey },
    });
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return Buffer.from(arr);
  },
  async createSignedUrl(key, expiresInSeconds = 120) {
    const { url, serviceKey } = getSupabaseStorageEnv();
    const res = await fetch(`${url}/storage/v1/object/sign/${SUPABASE_PRIVATE_BUCKET}/${key}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ expiresIn: expiresInSeconds }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { signedURL?: string };
    return data.signedURL ? `${url}/storage/v1${data.signedURL}` : null;
  },
  async remove(key) {
    const { url, serviceKey } = getSupabaseStorageEnv();
    await fetch(`${url}/storage/v1/object/${SUPABASE_PRIVATE_BUCKET}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prefixes: [key] }),
    });
  },
};

export function getPrivateStorage(): PrivateStorageProvider {
  const backend = (process.env.DATA_BACKEND || "json").toLowerCase();
  const provider = (process.env.STORAGE_PROVIDER || (backend === "supabase" ? "supabase" : "local")).toLowerCase();
  if (provider === "supabase") {
    return supabaseStorageProvider;
  }
  return localPrivateStorage;
}
