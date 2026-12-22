-- Medical — Education & Shared Inquiry Pipeline (Part 3B)
-- Children's data protection: NO child_name, dob, photo, aadhaar, marks, or school_records columns.
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor.

BEGIN;

-- 1. Extend public.shop_inquiry with pipeline stage, source, interest, follow-up, assignment
ALTER TABLE public.shop_inquiry
  ADD COLUMN IF NOT EXISTS stage TEXT NOT NULL DEFAULT 'new'
    CHECK (stage IN ('new', 'contacted', 'counselling', 'visit_booked', 'applied', 'admitted', 'closed_lost')),
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'page'
    CHECK (source IN ('page', 'qr', 'walk_in', 'phone', 'referral', 'other')),
  ADD COLUMN IF NOT EXISTS interest TEXT CHECK (interest IS NULL OR char_length(interest) <= 60),
  ADD COLUMN IF NOT EXISTS next_follow_up_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS assigned_to TEXT,
  ADD COLUMN IF NOT EXISTS last_contacted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_shop_inquiry_shop_stage ON public.shop_inquiry (shop_id, stage);
CREATE INDEX IF NOT EXISTS idx_shop_inquiry_followup ON public.shop_inquiry (shop_id, next_follow_up_at);

-- 2. Inquiry activity log
CREATE TABLE IF NOT EXISTS public.inquiry_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_id UUID NOT NULL REFERENCES public.shop_inquiry(id) ON DELETE CASCADE,
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('call', 'whatsapp', 'visit', 'note')),
  note TEXT CHECK (note IS NULL OR char_length(note) <= 200),
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inquiry_activity_inquiry ON public.inquiry_activity (inquiry_id, created_at DESC);

ALTER TABLE public.inquiry_activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inquiry_activity FROM anon, authenticated;

-- 3. Purge closed/admitted enquiries (and their cascaded activity) 90 days after closing
CREATE OR REPLACE FUNCTION public.cleanup_expired_inquiries()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.shop_inquiry
  WHERE stage IN ('admitted', 'closed_lost')
    AND closed_at IS NOT NULL
    AND closed_at < now() - INTERVAL '90 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_expired_inquiries() FROM PUBLIC;

COMMIT;
