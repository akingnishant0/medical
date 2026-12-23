import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

let poolInstance: Pool | null = null;

export type DataBackend = "json" | "supabase";

/**
 * Resolves the active data backend (`json` | `supabase`).
 * In production runtime, refuses to start with `DATA_BACKEND=json` (fail-closed).
 */
export function getDataBackend(): DataBackend {
  const raw = (process.env.DATA_BACKEND || "json").trim().toLowerCase();
  const backend: DataBackend = raw === "supabase" ? "supabase" : "json";

  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
  if (process.env.NODE_ENV === "production" && !isBuildPhase && backend === "json") {
    throw new Error(
      "DATA_BACKEND=json is disabled in production. Set DATA_BACKEND=supabase and configure DATABASE_URL."
    );
  }
  return backend;
}

export function isPostgresConfigured(): boolean {
  return getDataBackend() === "supabase" || (Boolean(process.env.DATABASE_URL) && process.env.DEMO_MODE !== "true");
}

export function getPool(): Pool {
  const conn = process.env.DATABASE_URL?.trim();
  if (!conn) {
    throw new Error("DATABASE_URL is required when DATA_BACKEND=supabase.");
  }
  if (!poolInstance) {
    poolInstance = new Pool({
      connectionString: conn,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      // Supabase pooler (port 6543) & Postgres require TLS in production
      ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined,
    });
  }
  return poolInstance;
}

export function getDb() {
  return drizzle(getPool(), { schema });
}
