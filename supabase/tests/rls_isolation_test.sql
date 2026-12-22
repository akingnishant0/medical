-- SQL RLS & Privilege Isolation Verification Script
-- Run in Supabase SQL Editor or via:
--   psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_isolation_test.sql
-- Wrapped in BEGIN ... ROLLBACK so it leaves zero test data or grant changes behind.

BEGIN;

-- Seed two isolated shops + private documents + khata entries
INSERT INTO public.shop (id, slug, name, owner_name, phone, area, address, location, status, plan_status)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'shop-a-rls', 'Shop A', 'Owner A', '919800001111', 'Sambhal', 'Addr A', ST_SetSRID(ST_MakePoint(78.57, 28.58), 4326)::geography, 'active', 'active'),
  ('22222222-2222-2222-2222-222222222222', 'shop-b-rls', 'Shop B', 'Owner B', '919800002222', 'Sambhal', 'Addr B', ST_SetSRID(ST_MakePoint(78.58, 28.59), 4326)::geography, 'active', 'active');

INSERT INTO public.shop_document (shop_id, doc_type, title, doc_number, status)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'gst', 'GST A', '09AAAAA0000A1Z5', 'verified'),
  ('22222222-2222-2222-2222-222222222222', 'gst', 'GST B', '09BBBBB0000B1Z5', 'verified');

INSERT INTO public.khata_entry (shop_id, customer_name, amount, direction)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Cust A', 100, 'debit'),
  ('22222222-2222-2222-2222-222222222222', 'Cust B', 200, 'debit');

-- Temporarily grant SELECT inside this rolled-back test so we also verify row-level policies
GRANT SELECT ON public.shop_document, public.khata_entry TO authenticated;

-- Switch to authenticated role as Shopkeeper A (app_metadata ONLY)
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object(
  'sub', 'user-shop-a',
  'app_metadata', json_build_object('role', 'shopkeeper', 'shop_id', '11111111-1111-1111-1111-111111111111'),
  'user_metadata', json_build_object('role', 'admin') -- spoofed user_metadata MUST be ignored!
)::text, true);

DO $$
DECLARE
  doc_count INT;
  other_khata_count INT;
  srv_count INT;
  phone_blocked BOOLEAN := FALSE;
BEGIN
  SELECT count(*) INTO doc_count FROM public.shop_document;
  IF doc_count <> 1 THEN
    RAISE EXCEPTION 'RLS leak: Shopkeeper A saw % documents instead of 1', doc_count;
  END IF;

  SELECT count(*) INTO other_khata_count
  FROM public.khata_entry
  WHERE shop_id = '22222222-2222-2222-2222-222222222222';
  IF other_khata_count <> 0 THEN
    RAISE EXCEPTION 'RLS leak: Shopkeeper A saw Shop B khata entries (%)', other_khata_count;
  END IF;

  -- Column-level GRANT on public.shop must block private phone column
  BEGIN
    PERFORM phone FROM public.shop LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    phone_blocked := TRUE;
  END;
  IF NOT phone_blocked THEN
    RAISE EXCEPTION 'Privilege leak: authenticated role was able to read public.shop.phone';
  END IF;

  -- Spoofed user_metadata role='admin' must NOT grant access to service_request
  BEGIN
    SELECT count(*) INTO srv_count FROM public.service_request;
    IF srv_count <> 0 THEN
      RAISE EXCEPTION 'RLS leak: spoofed user_metadata granted access to service_request';
    END IF;
  EXCEPTION WHEN insufficient_privilege THEN
    -- Expected under 000400 default-deny REVOKE ALL
    NULL;
  END;
END $$;

ROLLBACK;
