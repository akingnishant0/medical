-- Medical: allow all 15 public page designs for wholesalers.
-- Adds: saffron, split, maroon, slate, token (next to the earlier 10).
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
    'herbal', 'pulse', 'rx', 'bento', 'editorial',
    'saffron', 'split', 'maroon', 'slate', 'token'
  ));

COMMIT;

-- Check (should list all 15 names):
-- SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'wholesaler_ui_theme_check';
