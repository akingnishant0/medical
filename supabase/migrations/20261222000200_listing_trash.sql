-- Medical — 30-day Trash / Soft-Delete for deleted shop & wholesaler listings
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor.

BEGIN;

ALTER TABLE public.shop
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE public.wholesaler
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS shop_deleted_at_idx
  ON public.shop (deleted_at)
  WHERE deleted_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS wholesaler_deleted_at_idx
  ON public.wholesaler (deleted_at)
  WHERE deleted_at IS NOT NULL;

COMMIT;
