-- Medical: allow all 10 public page designs for wholesalers.
-- Adds: herbal, pulse, rx, bento, editorial (next to care, clinic, trust, minimal, night).
-- Idempotent: safe to run more than once in the Supabase SQL Editor.

BEGIN;

ALTER TABLE public.wholesaler
  ADD COLUMN IF NOT EXISTS ui_theme TEXT;

ALTER TABLE public.wholesaler
  DROP CONSTRAINT IF EXISTS wholesaler_ui_theme_check;

ALTER TABLE public.wholesaler
  ADD CONSTRAINT wholesaler_ui_theme_check
  CHECK (ui_theme IS NULL OR ui_theme IN (
    'care', 'clinic', 'trust', 'minimal', 'night',
    'herbal', 'pulse', 'rx', 'bento', 'editorial'
  ));

COMMIT;

-- Check (should list all 10 names):
-- SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'wholesaler_ui_theme_check';
