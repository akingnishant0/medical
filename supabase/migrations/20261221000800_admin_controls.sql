-- Medical — Admin controls (feat/admin-controls)
-- Idempotent: safe to run more than once in the Supabase SQL Editor.
-- Needs 20261221000500_shop_plan.sql to have run first (adds to shop_plan).
-- All tables: RLS on, no access for anon/authenticated; only server routes
-- using the service key read or write them.

BEGIN;

-- 1. Admin roles: 'owner' (everything) and 'reviewer' (verify + moderate).
--    Old values stay valid: 'admin' acts as owner, 'ops' as reviewer.
ALTER TABLE public.admin_user DROP CONSTRAINT IF EXISTS admin_user_role_check;
ALTER TABLE public.admin_user
  ADD CONSTRAINT admin_user_role_check
  CHECK (role IN ('owner', 'reviewer', 'admin', 'ops', 'field_agent'));

-- 2. Plan price/module overrides on top of src/config/plans.ts.
CREATE TABLE IF NOT EXISTS public.plan_override (
  category_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  monthly_inr INTEGER CHECK (monthly_inr IS NULL OR monthly_inr >= 0),
  yearly_inr INTEGER CHECK (yearly_inr IS NULL OR yearly_inr >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  modules JSONB,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (category_id, plan_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS plan_override_cat_plan_idx ON public.plan_override (category_id, plan_id);
ALTER TABLE public.plan_override ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plan_override FROM anon, authenticated;

-- 3. Per-shop module switches (by the shop owner or by an admin).
CREATE TABLE IF NOT EXISTS public.shop_module_state (
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  module_id TEXT NOT NULL,
  enabled BOOLEAN NOT NULL,
  set_by TEXT NOT NULL CHECK (set_by IN ('shop', 'admin')),
  reason TEXT CHECK (reason IS NULL OR char_length(reason) <= 300),
  changed_by TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (shop_id, module_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS shop_module_state_shop_module_idx ON public.shop_module_state (shop_id, module_id);
ALTER TABLE public.shop_module_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shop_module_state FROM anon, authenticated;

-- 4. shop_plan: admin reason for reject/suspend, and the 'suspended' status.
ALTER TABLE public.shop_plan ADD COLUMN IF NOT EXISTS admin_reason TEXT;
-- Drop EVERY status CHECK on shop_plan, not only the one named shop_plan_status_check:
-- when shop_plan was created, public.shop already had a constraint named
-- shop_plan_status_check (on shop.plan_status), so Postgres named the inline check
-- shop_plan_status_check1. Dropping by name alone would leave that old check behind
-- and block the 'suspended' status.
DO $$
DECLARE c TEXT;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.shop_plan'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.shop_plan DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE public.shop_plan
  ADD CONSTRAINT shop_plan_status_check
  CHECK (status IN ('pending_payment', 'payment_submitted', 'active', 'expired', 'rejected', 'suspended'));

COMMIT;

-- Check (run after): expect 2 | 2 | 1 | 0
-- SELECT
--   (SELECT count(*) FROM pg_tables WHERE schemaname = 'public'
--      AND tablename IN ('plan_override', 'shop_module_state') AND rowsecurity) AS tables_with_rls,
--   (SELECT count(*) FROM pg_constraint WHERE contype = 'c' AND (
--      (conrelid = 'public.admin_user'::regclass AND conname = 'admin_user_role_check')
--      OR (conrelid = 'public.shop_plan'::regclass AND pg_get_constraintdef(oid) ILIKE '%status%'))) AS checks,
--   (SELECT count(*) FROM information_schema.columns
--      WHERE table_schema = 'public' AND table_name = 'shop_plan' AND column_name = 'admin_reason') AS admin_reason_col,
--   (SELECT count(*) FROM information_schema.role_table_grants
--      WHERE table_schema = 'public' AND table_name IN ('plan_override', 'shop_module_state')
--      AND grantee IN ('anon', 'authenticated')) AS public_grants;
