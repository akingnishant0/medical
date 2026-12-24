import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/store";
import {
  checkRateLimitDistributed,
  RATE_LIMIT_POLICIES,
  createSessionToken,
  normalizeClientIp,
  requireAdminSession,
  safeEqualString,
  verifyPassword,
} from "@/lib/security";
import type { AdminRole } from "@/lib/types";

const loginSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(1).max(200),
});

interface EnvAdminAccount {
  userId: string;
  email: string;
  name: string;
  role: AdminRole;
  password: string;
}

function getEnvAdminAccounts(): EnvAdminAccount[] {
  const accounts: EnvAdminAccount[] = [];
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    accounts.push({
      userId: "adm_env_admin",
      email: process.env.ADMIN_EMAIL.trim().toLowerCase(),
      name: "मुख्य एडमिन (Admin)",
      role: "admin",
      password: process.env.ADMIN_PASSWORD,
    });
  }
  if (process.env.OPS_EMAIL && process.env.OPS_PASSWORD) {
    accounts.push({
      userId: "adm_env_ops",
      email: process.env.OPS_EMAIL.trim().toLowerCase(),
      name: "ऑप्स टीम (Ops)",
      role: "ops",
      password: process.env.OPS_PASSWORD,
    });
  }
  if (process.env.FIELD_AGENT_EMAIL && process.env.FIELD_AGENT_PASSWORD) {
    accounts.push({
      userId: "adm_env_agent",
      email: process.env.FIELD_AGENT_EMAIL.trim().toLowerCase(),
      name: "फ़ील्ड एजेंट",
      role: "field_agent",
      password: process.env.FIELD_AGENT_PASSWORD,
    });
  }
  return accounts;
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get("dy_admin_session")?.value;
  try {
    const session = requireAdminSession(token);
    if (!session) {
      return NextResponse.json({ authenticated: false }, { status: 200 });
    }
    return NextResponse.json({ authenticated: true, user: session });
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const ip = normalizeClientIp(req.headers);
  const ipRl = await checkRateLimitDistributed(
    `admin_login_ip:${ip}`,
    RATE_LIMIT_POLICIES.adminLoginIp.limit,
    RATE_LIMIT_POLICIES.adminLoginIp.windowMs
  );
  if (!ipRl.allowed) {
    return NextResponse.json(
      { error: "बहुत ज़्यादा गलत प्रयास — कृपया 10 मिनट बाद प्रयास करें।" },
      { status: 429 }
    );
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "ईमेल और पासवर्ड ज़रूरी हैं" }, { status: 400 });
  }
  const { email, password } = parsed.data;
  const cleanEmail = email.toLowerCase().trim();
  const emailRl = await checkRateLimitDistributed(
    `admin_login_email:${cleanEmail}`,
    RATE_LIMIT_POLICIES.adminLoginEmail.limit,
    RATE_LIMIT_POLICIES.adminLoginEmail.windowMs
  );
  if (!emailRl.allowed) {
    return NextResponse.json(
      { error: "बहुत ज़्यादा गलत प्रयास — कृपया 10 मिनट बाद प्रयास करें।" },
      { status: 429 }
    );
  }

  // Check env-configured accounts first
  const envAccounts = getEnvAdminAccounts();
  let matchedUser: { userId: string; email: string; name: string; role: AdminRole } | null = null;

  const envMatch = envAccounts.find((u) => u.email === cleanEmail);
  if (envMatch && safeEqualString(password, envMatch.password)) {
    matchedUser = {
      userId: envMatch.userId,
      email: envMatch.email,
      name: envMatch.name,
      role: envMatch.role,
    };
  }

  // Also check any DB/store admin users with scrypt hashes
  if (!matchedUser) {
    const state = getStore();
    const dbUser = state.adminUsers.find((u) => u.email.toLowerCase() === cleanEmail);
    if (dbUser && verifyPassword(password, dbUser.passwordHash)) {
      matchedUser = {
        userId: dbUser.id,
        email: dbUser.email,
        name: dbUser.name,
        role: dbUser.role,
      };
    }
  }

  if (!matchedUser) {
    if (envAccounts.length === 0 && getStore().adminUsers.length === 0) {
      return NextResponse.json(
        { error: "एडमिन अकाउंट .env में सेट नहीं है (ADMIN_EMAIL / ADMIN_PASSWORD)।" },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: "गलत ईमेल या पासवर्ड" }, { status: 401 });
  }

  let token: string;
  try {
    token = createSessionToken(matchedUser);
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: "ADMIN_SESSION_SECRET सेट नहीं है।" },
      { status: 500 }
    );
  }

  const res = NextResponse.json({
    ok: true,
    user: matchedUser,
  });
  res.cookies.set("dy_admin_session", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete("dy_admin_session");
  return res;
}
