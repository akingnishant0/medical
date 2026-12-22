import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { adminAuditLog, adminUser, assistantConfig } from "@/db/schema";
import { getStore, saveStore } from "@/lib/store";
import type { AdminAuditLogEntry, AdminUser, AssistantConfig } from "@/lib/types";

export async function findAdminUserByEmailRepo(email: string): Promise<AdminUser | null> {
  const norm = email.trim().toLowerCase();
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [r] = await db.select().from(adminUser).where(eq(adminUser.email, norm)).limit(1);
    if (!r) return null;
    return {
      id: r.id,
      email: r.email,
      name: r.name,
      role: r.role as AdminUser["role"],
      passwordHash: r.passwordHash,
      createdAt: r.createdAt.toISOString(),
    };
  }
  return getStore().adminUsers.find((u) => u.email.toLowerCase() === norm) || null;
}

export async function getAssistantConfigRepo(): Promise<AssistantConfig> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [r] = await db
      .select()
      .from(assistantConfig)
      .where(eq(assistantConfig.key, "default"))
      .limit(1);
    if (r) {
      return {
        key: "default",
        personaPrompt: r.personaPrompt,
        defaultCheckinTime: r.defaultCheckinTime,
        updatedAt: r.updatedAt.toISOString(),
      };
    }
  }
  return getStore().assistantConfig;
}

export async function updateAssistantConfigRepo(
  personaPrompt: string,
  defaultCheckinTime?: string
): Promise<AssistantConfig> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const existing = await getAssistantConfigRepo();
    const nextTime = defaultCheckinTime || existing.defaultCheckinTime;
    const [r] = await db
      .insert(assistantConfig)
      .values({
        key: "default",
        personaPrompt,
        defaultCheckinTime: nextTime,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: assistantConfig.key,
        set: { personaPrompt, defaultCheckinTime: nextTime, updatedAt: new Date() },
      })
      .returning();
    return {
      key: "default",
      personaPrompt: r.personaPrompt,
      defaultCheckinTime: r.defaultCheckinTime,
      updatedAt: r.updatedAt.toISOString(),
    };
  }
  const state = getStore();
  state.assistantConfig.personaPrompt = personaPrompt;
  if (defaultCheckinTime) state.assistantConfig.defaultCheckinTime = defaultCheckinTime;
  state.assistantConfig.updatedAt = new Date().toISOString();
  saveStore(state);
  return state.assistantConfig;
}

export async function recordAdminAuditLogRepo(params: {
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  meta?: Record<string, unknown>;
}): Promise<AdminAuditLogEntry> {
  const meta = params.meta || {};
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [row] = await db
      .insert(adminAuditLog)
      .values({
        adminId: params.adminId,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        meta,
      })
      .returning();
    return {
      id: row.id,
      adminId: row.adminId,
      action: row.action,
      targetType: row.targetType,
      targetId: row.targetId,
      createdAt: row.createdAt.toISOString(),
      meta: (row.meta || {}) as Record<string, unknown>,
    };
  }
  const state = getStore();
  state.adminAuditLogs = state.adminAuditLogs || [];
  const entry: AdminAuditLogEntry = {
    id: crypto.randomUUID(),
    adminId: params.adminId,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    createdAt: new Date().toISOString(),
    meta,
  };
  state.adminAuditLogs.unshift(entry);
  if (state.adminAuditLogs.length > 500) {
    state.adminAuditLogs = state.adminAuditLogs.slice(0, 500);
  }
  saveStore(state);
  return entry;
}

export async function listAdminAuditLogsRepo(limit = 100): Promise<AdminAuditLogEntry[]> {
  const safeLimit = Math.max(1, Math.min(limit, 200));
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const rows = await db
      .select()
      .from(adminAuditLog)
      .orderBy(desc(adminAuditLog.createdAt))
      .limit(safeLimit);
    return rows.map((r) => ({
      id: r.id,
      adminId: r.adminId,
      action: r.action,
      targetType: r.targetType,
      targetId: r.targetId,
      createdAt: r.createdAt.toISOString(),
      meta: (r.meta || {}) as Record<string, unknown>,
    }));
  }
  const state = getStore();
  const list = [...(state.adminAuditLogs || [])];
  list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return list.slice(0, safeLimit);
}
