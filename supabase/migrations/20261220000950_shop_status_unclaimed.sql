-- Allow 'unclaimed' in public.shop status CHECK constraint for OSM directory rows.
-- Idempotent: looks up any existing CHECK constraint on public.shop referencing 'status', drops it, and adds shop_status_check.

DO $$
DECLARE
  con_name text;
BEGIN
  FOR con_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.shop'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
      AND pg_get_constraintdef(oid) ILIKE '%onboarding%'
  LOOP
    EXECUTE format('ALTER TABLE public.shop DROP CONSTRAINT IF EXISTS %I', con_name);
  END LOOP;
END $$;

ALTER TABLE public.shop
  DROP CONSTRAINT IF EXISTS shop_status_check;

ALTER TABLE public.shop
  ADD CONSTRAINT shop_status_check
  CHECK (status IN ('onboarding', 'active', 'paused', 'deleted', 'unclaimed'));
