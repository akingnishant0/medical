-- MediList: pharmacy billing, batches (FEFO), purchases, Schedule H1 register and weekly stock import on Supabase.
-- Safe to run more than once (everything is IF NOT EXISTS or replaced). Runs in one transaction:
-- if any line fails, nothing is changed.
-- Most pharmacy tables already exist from 20261220000600_pharmacy_billing_compliance.sql; they are
-- repeated here with IF NOT EXISTS so this file also works on a database where that one was missed.

BEGIN;

-- 1. Catalog: HSN, GST %, Schedule H/H1/X
ALTER TABLE public.catalog_item
  ADD COLUMN IF NOT EXISTS hsn TEXT,
  ADD COLUMN IF NOT EXISTS gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS schedule_type TEXT NOT NULL DEFAULT 'none';

-- 2. Shop: GSTIN, state, invoice prefix
ALTER TABLE public.shop
  ADD COLUMN IF NOT EXISTS gstin TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'Uttar Pradesh',
  ADD COLUMN IF NOT EXISTS invoice_prefix TEXT NOT NULL DEFAULT 'DY';

-- 3. Bill and bill line: invoice number, GST split, return, batch, line order
ALTER TABLE public.bill
  ADD COLUMN IF NOT EXISTS invoice_no TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS customer_state TEXT,
  ADD COLUMN IF NOT EXISTS subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cgst_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS igst_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_in_words TEXT,
  ADD COLUMN IF NOT EXISTS returned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS return_reason TEXT,
  ADD COLUMN IF NOT EXISTS share_token TEXT;

ALTER TABLE public.bill_line
  ADD COLUMN IF NOT EXISTS batch_id UUID,
  ADD COLUMN IF NOT EXISTS batch_no TEXT,
  ADD COLUMN IF NOT EXISTS expiry_date DATE,
  ADD COLUMN IF NOT EXISTS hsn TEXT,
  ADD COLUMN IF NOT EXISTS gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cgst NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS igst NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS purchase_rate NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS line_no INT;

-- Bills may be paid by card too (the app offers cash / UPI / card / khata)
DO $$
DECLARE c text;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.bill'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%payment%'
  LOOP
    EXECUTE format('ALTER TABLE public.bill DROP CONSTRAINT %I', c);
  END LOOP;
  ALTER TABLE public.bill ADD CONSTRAINT bill_payment_check CHECK (payment IN ('cash', 'upi', 'card', 'khata'));
END $$;

-- 4. Stock batches (FEFO and expiry alerts)
CREATE TABLE IF NOT EXISTS public.stock_batch (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES public.catalog_item(id) ON DELETE CASCADE,
  batch_no TEXT NOT NULL,
  expiry_date DATE NOT NULL,
  quantity INT NOT NULL DEFAULT 0,
  purchase_rate NUMERIC(10, 2) NOT NULL DEFAULT 0,
  mrp NUMERIC(10, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_id, catalog_item_id, batch_no)
);
CREATE INDEX IF NOT EXISTS idx_stock_batch_fefo ON public.stock_batch (shop_id, catalog_item_id, expiry_date ASC);

-- 5. Stock movement log
CREATE TABLE IF NOT EXISTS public.stock_movement (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES public.catalog_item(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES public.stock_batch(id) ON DELETE SET NULL,
  change INT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('bill', 'return', 'purchase', 'import', 'manual')),
  ref_id TEXT,
  override_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stock_movement_shop ON public.stock_movement (shop_id, created_at DESC);

-- 6. Supplier purchase bills
CREATE TABLE IF NOT EXISTS public.purchase_invoice (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  supplier_name TEXT NOT NULL,
  invoice_no TEXT NOT NULL,
  invoice_date DATE NOT NULL,
  lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_purchase_invoice_shop ON public.purchase_invoice (shop_id, invoice_date DESC);

-- 7. Schedule H1 register (kept 3 years by default)
CREATE TABLE IF NOT EXISTS public.schedule_h1_register (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  bill_id UUID NOT NULL REFERENCES public.bill(id) ON DELETE CASCADE,
  catalog_item_id UUID REFERENCES public.catalog_item(id) ON DELETE SET NULL,
  medicine_name TEXT NOT NULL,
  patient_name TEXT NOT NULL,
  doctor_name TEXT NOT NULL,
  doctor_reg_no TEXT NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL,
  dispensed_on TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  retain_until TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_h1_register_shop ON public.schedule_h1_register (shop_id, dispensed_on DESC);

-- 8. NEW: stock import log (weekly stock from Marg / Busy / Tally / Excel / CSV / by hand).
-- The newest row per shop is the shop's "stock last updated" date.
CREATE TABLE IF NOT EXISTS public.stock_import_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('marg', 'busy', 'tally', 'excel', 'csv', 'manual')),
  file_name TEXT,
  rows_total INT NOT NULL DEFAULT 0,
  rows_updated INT NOT NULL DEFAULT 0,
  rows_unmatched INT NOT NULL DEFAULT 0,
  rows_with_issues INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stock_import_log_shop ON public.stock_import_log (shop_id, created_at DESC);

-- 9. Server-only tables: row security on, and no direct access for anon / logged-in browser keys
-- (the app talks to these tables only from the server).
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['stock_batch', 'stock_movement', 'purchase_invoice', 'schedule_h1_register', 'stock_import_log']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', tbl);
  END LOOP;
  FOREACH tbl IN ARRAY ARRAY['bill', 'bill_line', 'khata_entry', 'shop_stock', 'catalog_submission']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
  END LOOP;
END $$;

COMMIT;

-- Check (run after; expected one row: 5 | 1 | 1 | 3 | 3 | 1):
-- SELECT
--   (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'
--      AND table_name IN ('stock_batch','stock_movement','purchase_invoice','schedule_h1_register','stock_import_log')) AS pharmacy_tables,
--   (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'bill_line' AND column_name = 'line_no') AS bill_line_order,
--   (SELECT count(*) FROM pg_constraint WHERE conname = 'bill_payment_check') AS card_payment_ok,
--   (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'catalog_item'
--      AND column_name IN ('hsn','gst_rate','schedule_type')) AS catalog_gst_h1_columns,
--   (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'shop'
--      AND column_name IN ('gstin','state','invoice_prefix')) AS shop_gst_columns,
--   (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
--      WHERE n.nspname = 'public' AND c.relname = 'stock_import_log' AND c.relrowsecurity) AS import_log_rls;
