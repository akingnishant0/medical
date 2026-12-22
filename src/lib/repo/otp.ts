import { getDataBackend, getPool } from "@/db";
import { getStore, saveStore, makeId } from "@/lib/store";
import { normalizePhone } from "@/lib/security";
import type { OtpChallenge } from "@/lib/types";

export async function checkAndRecordOtpRateLimit(params: {
  phone: string;
  ip: string;
  rateLimitPerPhone: number;
  rateLimitPerIp: number;
  windowMs: number;
}): Promise<{ allowed: boolean; reason?: string }> {
  const phoneKey = `otp:phone:${normalizePhone(params.phone)}`;
  const ipKey = `otp:ip:${params.ip}`;

  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const cutoff = new Date(Date.now() - params.windowMs).toISOString();

      for (const [key, limit, errMsg] of [
        [phoneKey, params.rateLimitPerPhone, "इस नंबर पर बहुत बार OTP भेजा गया। कृपया थोड़ी देर बाद कोशिश करें।"],
        [ipKey, params.rateLimitPerIp, "बहुत ज़्यादा OTP अनुरोध। कृपया 10 मिनट बाद कोशिश करें।"],
      ] as const) {
        const res = await client.query<{ timestamps: Date[] }>(
          `SELECT timestamps FROM public.otp_rate_limit WHERE bucket_key = $1 FOR UPDATE`,
          [key]
        );
        const recent = (res.rows[0]?.timestamps || []).filter(
          (ts) => new Date(ts).getTime() > new Date(cutoff).getTime()
        );
        if (recent.length >= limit) {
          await client.query(
            `INSERT INTO public.otp_rate_limit (bucket_key, timestamps, updated_at)
             VALUES ($1, $2::timestamptz[], NOW())
             ON CONFLICT (bucket_key) DO UPDATE SET timestamps = EXCLUDED.timestamps, updated_at = NOW()`,
            [key, recent.map((d) => new Date(d).toISOString())]
          );
          await client.query("COMMIT");
          return { allowed: false, reason: errMsg };
        }
        recent.push(new Date());
        await client.query(
          `INSERT INTO public.otp_rate_limit (bucket_key, timestamps, updated_at)
           VALUES ($1, $2::timestamptz[], NOW())
           ON CONFLICT (bucket_key) DO UPDATE SET timestamps = EXCLUDED.timestamps, updated_at = NOW()`,
          [key, recent.map((d) => new Date(d).toISOString())]
        );
      }
      await client.query("COMMIT");
      return { allowed: true };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  const state = getStore();
  if (!state.otpRateLimits) state.otpRateLimits = {};
  const now = Date.now();

  const checkBucket = (key: string, limit: number) => {
    const recent = (state.otpRateLimits![key] || []).filter((ts) => now - ts < params.windowMs);
    if (recent.length >= limit) {
      state.otpRateLimits![key] = recent;
      return false;
    }
    recent.push(now);
    state.otpRateLimits![key] = recent;
    return true;
  };

  if (!checkBucket(phoneKey, params.rateLimitPerPhone)) {
    saveStore(state);
    return { allowed: false, reason: "इस नंबर पर बहुत बार OTP भेजा गया। कृपया थोड़ी देर बाद कोशिश करें।" };
  }
  if (!checkBucket(ipKey, params.rateLimitPerIp)) {
    saveStore(state);
    return { allowed: false, reason: "बहुत ज़्यादा OTP अनुरोध। कृपया 10 मिनट बाद कोशिश करें।" };
  }
  saveStore(state);
  return { allowed: true };
}

export async function getActiveChallengeLock(
  phone: string,
  role: OtpChallenge["role"]
): Promise<OtpChallenge | null> {
  const norm = normalizePhone(phone);
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      phone: string;
      role: OtpChallenge["role"];
      otp_hash: string;
      expires_at: Date;
      attempts: number;
      locked_until: Date | null;
      created_at: Date;
    }>(
      `SELECT * FROM public.otp_challenge
       WHERE phone = $1 AND role = $2 AND locked_until IS NOT NULL AND locked_until > NOW()
       LIMIT 1`,
      [norm, role]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      phone: row.phone,
      role: row.role,
      otpHash: row.otp_hash,
      expiresAt: row.expires_at.toISOString(),
      attempts: row.attempts,
      lockedUntil: row.locked_until ? row.locked_until.toISOString() : null,
      createdAt: row.created_at.toISOString(),
    };
  }

  const state = getStore();
  return (
    (state.otpChallenges || []).find(
      (c) =>
        c.phone === norm &&
        c.role === role &&
        c.lockedUntil &&
        new Date(c.lockedUntil).getTime() > Date.now()
    ) || null
  );
}

export async function upsertOtpChallenge(params: {
  phone: string;
  role: OtpChallenge["role"];
  otpHash: string;
  expiresAtIso: string;
}): Promise<OtpChallenge> {
  const norm = normalizePhone(params.phone);
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      phone: string;
      role: OtpChallenge["role"];
      otp_hash: string;
      expires_at: Date;
      attempts: number;
      locked_until: Date | null;
      created_at: Date;
    }>(
      `INSERT INTO public.otp_challenge (phone, role, otp_hash, expires_at, attempts, locked_until)
       VALUES ($1, $2, $3, $4::timestamptz, 0, NULL)
       ON CONFLICT (phone, role) DO UPDATE SET
         otp_hash = EXCLUDED.otp_hash,
         expires_at = EXCLUDED.expires_at,
         attempts = 0,
         locked_until = NULL,
         created_at = NOW()
       RETURNING *`,
      [norm, params.role, params.otpHash, params.expiresAtIso]
    );
    const r = res.rows[0];
    return {
      id: r.id,
      phone: r.phone,
      role: r.role,
      otpHash: r.otp_hash,
      expiresAt: r.expires_at.toISOString(),
      attempts: r.attempts,
      lockedUntil: r.locked_until ? r.locked_until.toISOString() : null,
      createdAt: r.created_at.toISOString(),
    };
  }

  const state = getStore();
  if (!state.otpChallenges) state.otpChallenges = [];
  state.otpChallenges = state.otpChallenges.filter((c) => !(c.phone === norm && c.role === params.role));
  const challenge: OtpChallenge = {
    id: makeId("otp"),
    phone: norm,
    role: params.role,
    otpHash: params.otpHash,
    expiresAt: params.expiresAtIso,
    attempts: 0,
    lockedUntil: null,
    createdAt: new Date().toISOString(),
  };
  state.otpChallenges.push(challenge);
  saveStore(state);
  return challenge;
}

export async function getOtpChallenge(
  phone: string,
  role: OtpChallenge["role"]
): Promise<OtpChallenge | null> {
  const norm = normalizePhone(phone);
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      phone: string;
      role: OtpChallenge["role"];
      otp_hash: string;
      expires_at: Date;
      attempts: number;
      locked_until: Date | null;
      created_at: Date;
    }>(`SELECT * FROM public.otp_challenge WHERE phone = $1 AND role = $2 LIMIT 1`, [norm, role]);
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      phone: r.phone,
      role: r.role,
      otpHash: r.otp_hash,
      expiresAt: r.expires_at.toISOString(),
      attempts: r.attempts,
      lockedUntil: r.locked_until ? r.locked_until.toISOString() : null,
      createdAt: r.created_at.toISOString(),
    };
  }

  const state = getStore();
  return (state.otpChallenges || []).find((c) => c.phone === norm && c.role === role) || null;
}

export async function recordFailedOtpAttempt(params: {
  challengeId: string;
  maxAttempts: number;
  lockDurationMs: number;
}): Promise<{ attempts: number; locked: boolean }> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    const lockUntilIso = new Date(Date.now() + params.lockDurationMs).toISOString();
    const res = await pool.query<{ attempts: number; locked_until: Date | null }>(
      `UPDATE public.otp_challenge
       SET
         attempts = attempts + 1,
         locked_until = CASE WHEN attempts + 1 >= $2 THEN $3::timestamptz ELSE locked_until END
       WHERE id = $1
       RETURNING attempts, locked_until`,
      [params.challengeId, params.maxAttempts, lockUntilIso]
    );
    const row = res.rows[0];
    return {
      attempts: row?.attempts ?? params.maxAttempts,
      locked: Boolean(row?.locked_until),
    };
  }

  const state = getStore();
  const ch = (state.otpChallenges || []).find((c) => c.id === params.challengeId);
  if (!ch) return { attempts: params.maxAttempts, locked: true };
  ch.attempts += 1;
  if (ch.attempts >= params.maxAttempts) {
    ch.lockedUntil = new Date(Date.now() + params.lockDurationMs).toISOString();
  }
  saveStore(state);
  return { attempts: ch.attempts, locked: Boolean(ch.lockedUntil) };
}

export async function deleteOtpChallenge(params: {
  id?: string;
  phone?: string;
  role?: OtpChallenge["role"];
}): Promise<void> {
  if (getDataBackend() === "supabase") {
    const pool = getPool();
    if (params.id) {
      await pool.query(`DELETE FROM public.otp_challenge WHERE id = $1`, [params.id]);
    } else if (params.phone && params.role) {
      await pool.query(`DELETE FROM public.otp_challenge WHERE phone = $1 AND role = $2`, [
        normalizePhone(params.phone),
        params.role,
      ]);
    }
    return;
  }

  const state = getStore();
  if (!state.otpChallenges) return;
  if (params.id) {
    state.otpChallenges = state.otpChallenges.filter((c) => c.id !== params.id);
  } else if (params.phone && params.role) {
    const norm = normalizePhone(params.phone);
    state.otpChallenges = state.otpChallenges.filter((c) => !(c.phone === norm && c.role === params.role));
  }
  saveStore(state);
}
