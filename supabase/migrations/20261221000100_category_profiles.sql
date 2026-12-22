-- Medical — Category Profiles, Live Status & Shop Inquiries
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor.

BEGIN;

-- 1. Extend public.shop with category_id, profile, live_status, live_status_updated_at
ALTER TABLE public.shop
  ADD COLUMN IF NOT EXISTS category_id TEXT NOT NULL DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS live_status JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS live_status_updated_at TIMESTAMPTZ;

-- 2. Backfill category_id from lower(category) using the same alias rules
UPDATE public.shop
SET category_id = CASE
  WHEN lower(category) LIKE '%medical%' OR lower(category) LIKE '%pharmacy%' OR lower(category) LIKE '%chemist%' THEN 'medical'
  WHEN lower(category) LIKE '%ambulance%' THEN 'ambulance'
  WHEN lower(category) LIKE '%hospital%' OR lower(category) LIKE '%clinic%' OR lower(category) LIKE '%doctor%' OR lower(category) LIKE '%nursing%' OR lower(category) LIKE '%dentist%' THEN 'health'
  ELSE 'other'
END
WHERE category_id = 'other';

-- 3. Copy onboarding_checklist->'serviceProfile' into profile->'serviceProfile' (preserving old key)
UPDATE public.shop
SET profile = jsonb_set(
  COALESCE(profile, '{}'::jsonb),
  '{serviceProfile}',
  onboarding_checklist->'serviceProfile',
  true
)
WHERE onboarding_checklist ? 'serviceProfile'
  AND NOT (COALESCE(profile, '{}'::jsonb) ? 'serviceProfile');

-- 4. Create public.shop_inquiry table
CREATE TABLE IF NOT EXISTS public.shop_inquiry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('callback', 'appointment', 'admission', 'membership', 'booking', 'general')),
  contact_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  preferred_time TEXT,
  note TEXT CHECK (char_length(note) <= 200),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_shop_inquiry_shop_created
  ON public.shop_inquiry (shop_id, created_at DESC);

ALTER TABLE public.shop_inquiry ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shop_inquiry FROM anon, authenticated;

-- 5. Retention cleanup function: deletes closed inquiries older than 90 days
CREATE OR REPLACE FUNCTION public.cleanup_old_closed_inquiries()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.shop_inquiry
  WHERE status = 'closed'
    AND closed_at IS NOT NULL
    AND closed_at < now() - interval '90 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_old_closed_inquiries() FROM PUBLIC, anon, authenticated;

-- How to schedule in Supabase (pg_cron):
-- SELECT cron.schedule('cleanup-closed-inquiries', '0 3 * * *', $$SELECT public.cleanup_old_closed_inquiries();$$);

COMMIT;
