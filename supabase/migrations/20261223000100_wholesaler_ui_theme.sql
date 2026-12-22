-- Medical — public page template for wholesalers (5 templates: care, clinic, trust, minimal, night)
-- Shops keep their template in shop.onboarding_checklist->>'uiTheme' (no change needed there).
-- Idempotent: safe to run more than once in the Supabase SQL Editor.

BEGIN;

ALTER TABLE public.wholesaler
  ADD COLUMN IF NOT EXISTS ui_theme TEXT;

ALTER TABLE public.wholesaler
  DROP CONSTRAINT IF EXISTS wholesaler_ui_theme_check;

ALTER TABLE public.wholesaler
  ADD CONSTRAINT wholesaler_ui_theme_check
  CHECK (ui_theme IS NULL OR ui_theme IN ('care', 'clinic', 'trust', 'minimal', 'night'));

COMMIT;

-- Check (should return 1 row: ui_theme | text):
-- SELECT column_name, data_type FROM information_schema.columns
--  WHERE table_schema = 'public' AND table_name = 'wholesaler' AND column_name = 'ui_theme';
