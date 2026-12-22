-- Medical — Shared Booking Engine & Verified Reviews
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor.

BEGIN;

-- 1. public.shop_booking (privacy-minimal: no symptoms, illness, diagnosis, reports, prescription, age, gender, aadhaar, photo, or house address)
CREATE TABLE IF NOT EXISTS public.shop_booking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN (
    'appointment',
    'service_visit',
    'salon_slot',
    'trial',
    'demo_class',
    'table',
    'sample_collection',
    'quote'
  )),
  mode TEXT NOT NULL CHECK (mode IN ('slot', 'window', 'none')),
  resource_id TEXT,
  resource_name_snapshot TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  booking_date DATE,
  slot_start TIME,
  window_label TEXT,
  contact_name TEXT NOT NULL CHECK (char_length(contact_name) BETWEEN 2 AND 80),
  contact_phone TEXT NOT NULL,
  booked_for TEXT CHECK (booked_for IS NULL OR booked_for IN ('self', 'family')),
  locality TEXT CHECK (locality IS NULL OR char_length(locality) <= 80),
  landmark TEXT CHECK (landmark IS NULL OR char_length(landmark) <= 120),
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN (
    'requested',
    'confirmed',
    'rescheduled',
    'cancelled_by_shop',
    'cancelled_by_customer',
    'completed',
    'no_show'
  )),
  proposed_date DATE,
  proposed_slot TIME,
  proposed_window TEXT,
  shop_note TEXT CHECK (shop_note IS NULL OR char_length(shop_note) <= 120),
  consent_version TEXT NOT NULL,
  consent_at TIMESTAMPTZ NOT NULL,
  status_token_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  purge_after DATE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shop_booking_shop_date
  ON public.shop_booking (shop_id, booking_date);

CREATE INDEX IF NOT EXISTS idx_shop_booking_slot_lookup
  ON public.shop_booking (shop_id, resource_id, booking_date, slot_start);

ALTER TABLE public.shop_booking ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shop_booking FROM anon, authenticated;

-- 2. public.shop_review (verified reviews tied 1:1 to a completed booking)
CREATE TABLE IF NOT EXISTS public.shop_review (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL UNIQUE REFERENCES public.shop_booking(id) ON DELETE CASCADE,
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 200),
  hidden BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shop_review_shop_visible
  ON public.shop_review (shop_id, hidden, created_at DESC);

ALTER TABLE public.shop_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shop_review FROM anon, authenticated;

-- 3. Retention cleanup function: deletes bookings past purge_after and cancelled rows older than 7 days
CREATE OR REPLACE FUNCTION public.purge_old_bookings()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.shop_booking
  WHERE purge_after < CURRENT_DATE
     OR (
       status IN ('cancelled_by_shop', 'cancelled_by_customer')
       AND updated_at < now() - interval '7 days'
     );
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_old_bookings() FROM PUBLIC, anon, authenticated;

-- How to schedule in Supabase (pg_cron):
-- SELECT cron.schedule('purge-old-bookings', '15 3 * * *', $$SELECT public.purge_old_bookings();$$);

COMMIT;
