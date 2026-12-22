-- Medical — Drop hardcoded default 'Sambhal' on public.doctor_clinic.district
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor.

BEGIN;

ALTER TABLE public.doctor_clinic
  ALTER COLUMN district DROP DEFAULT;

COMMIT;
