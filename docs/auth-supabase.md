# Future Migration Note: Supabase Auth Phone Login + Send SMS Hook

> **Status:** Design note only — **not implemented yet**. Medical currently uses its own fail-closed OTP engine (`src/lib/otp/index.ts` + `otp_challenge` / `otp_rate_limit` tables in Postgres).

## Why keep the app OTP engine for now
- Avoids coupling vendor onboarding (`shopkeeper` vs `wholesaler` vs `buyer` roles) and multi-step chat state to Supabase Auth user creation before a paid SMS/WhatsApp provider is approved.
- Supports pluggable `mock` (local dev/tests only) and `whatsapp` (Meta Cloud API) without SMS DLT registration.

## Target Architecture (When Migrating Later)
1. **Enable Phone Auth in Supabase Dashboard** (`Authentication → Providers → Phone`).
2. **Configure a Supabase Auth `Send SMS` Hook** (Edge Function or Next.js route signed with `SEND_SMS_HOOK_SECRET`):
   - Intercepts Supabase's `{ user, sms: { otp } }` webhook payload.
   - Dispatches the 6-digit OTP via **Meta WhatsApp Cloud API** (or approved DLT SMS provider like MSG91/Twilio) so Medical keeps zero-DLT WhatsApp OTP or switches SMS providers without touching app code.
3. **Role Claims via `app_metadata` (never `user_metadata`):**
   - An Auth `Custom Access Token` Hook (or admin service-role function after shop/wholesaler onboarding) sets `app_metadata`:
     ```json
     { "role": "shopkeeper", "shop_id": "<uuid>" }
     ```
   - Existing RLS policies in `supabase/migrations/20261220000300_rls_policies.sql` already read `auth.jwt() -> 'app_metadata' ->> 'role'`, so migrating to Supabase Auth JWTs will work seamlessly with zero RLS rewrites.
4. **Session Cookie Bridge:**
   - Replace `dy_buyer_session` / `dy_shop_session` / `dy_wholesaler_session` HMAC cookies with `@supabase/ssr` server-side cookie sessions.
