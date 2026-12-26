-- MediList: remember each shop's own stock-file layout (Marg / Busy / Excel columns).
-- After a shop confirms the columns once, the next upload with the same columns asks nothing,
-- and stock export comes out in the same columns. One row per shop.
-- Safe to run more than once. Until this is run, stock import still works; only the layout is not remembered.

BEGIN;

CREATE TABLE IF NOT EXISTS public.stock_import_profile (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL UNIQUE REFERENCES public.shop(id) ON DELETE CASCADE,
  headers JSONB NOT NULL DEFAULT '[]'::jsonb,
  mapping JSONB NOT NULL DEFAULT '{}'::jsonb,
  expiry_format TEXT,
  source TEXT NOT NULL DEFAULT 'excel' CHECK (source IN ('marg', 'busy', 'tally', 'excel', 'csv', 'manual')),
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Server-only table: row security on, no direct access for the browser keys.
ALTER TABLE public.stock_import_profile ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.stock_import_profile FROM anon, authenticated;

COMMIT;

-- Check (run after; expected one row: 1 | 1 | 1):
-- SELECT
--   (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'stock_import_profile') AS profile_table,
--   (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
--      WHERE n.nspname = 'public' AND c.relname = 'stock_import_profile' AND c.relrowsecurity) AS profile_rls,
--   (SELECT count(*) FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'stock_import_profile' AND indexdef ILIKE '%(shop_id)%') AS one_per_shop;
