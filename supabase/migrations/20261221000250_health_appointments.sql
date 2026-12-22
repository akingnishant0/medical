-- Medical — Hospital Appointment Booking (health category only)
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor.

BEGIN;

-- 1. public.shop_appointment (strictly minimal fields; no clinical or sensitive patient data)
CREATE TABLE IF NOT EXISTS public.shop_appointment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  doctor_id TEXT NOT NULL,
  doctor_name_snapshot TEXT,
  department TEXT,
  appt_date DATE NOT NULL,
  slot_start TIME NOT NULL,
  slot_minutes INTEGER NOT NULL,
  contact_name TEXT NOT NULL CHECK (char_length(contact_name) BETWEEN 2 AND 80),
  contact_phone TEXT NOT NULL,
  booked_for TEXT CHECK (booked_for IS NULL OR booked_for IN ('self', 'family')),
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN (
    'requested',
    'confirmed',
    'rescheduled',
    'cancelled_by_hospital',
    'cancelled_by_patient',
    'visited',
    'no_show'
  )),
  proposed_date DATE,
  proposed_slot TIME,
  hospital_note TEXT CHECK (hospital_note IS NULL OR char_length(hospital_note) <= 120),
  consent_version TEXT NOT NULL,
  consent_at TIMESTAMPTZ NOT NULL,
  status_token_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  purge_after DATE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shop_appointment_shop_date
  ON public.shop_appointment (shop_id, appt_date);

CREATE INDEX IF NOT EXISTS idx_shop_appointment_slot_lookup
  ON public.shop_appointment (shop_id, doctor_id, appt_date, slot_start);

ALTER TABLE public.shop_appointment ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shop_appointment FROM anon, authenticated;

-- 2. Retention cleanup function: deletes rows past purge_after and cancelled rows older than 7 days
CREATE OR REPLACE FUNCTION public.purge_old_appointments()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.shop_appointment
  WHERE purge_after < CURRENT_DATE
     OR (
       status IN ('cancelled_by_hospital', 'cancelled_by_patient')
       AND updated_at < now() - interval '7 days'
     );
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_old_appointments() FROM PUBLIC, anon, authenticated;

-- How to schedule in Supabase (pg_cron):
-- SELECT cron.schedule('purge-old-appointments', '20 3 * * *', $$SELECT public.purge_old_appointments();$$);

COMMIT;
