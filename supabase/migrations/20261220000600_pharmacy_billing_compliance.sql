-- Medical — Pharmacy-grade Billing, Stock Batches, Movements, GST, Purchases,
-- Doctor/Clinic Compliance, Prescription Privacy, and Schedule H/H1 Registers.

-- 1. Catalog Item additions (HSN, GST %, Schedule H/H1/X marking)
ALTER TABLE public.catalog_item
  ADD COLUMN IF NOT EXISTS hsn TEXT,
  ADD COLUMN IF NOT EXISTS gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS schedule_type TEXT NOT NULL DEFAULT 'none'
    CHECK (schedule_type IN ('none', 'H', 'H1', 'X'));

-- 2. Shop additions (GSTIN, State, Invoice Prefix)
ALTER TABLE public.shop
  ADD COLUMN IF NOT EXISTS gstin TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'Uttar Pradesh',
  ADD COLUMN IF NOT EXISTS invoice_prefix TEXT NOT NULL DEFAULT 'DY';

-- 3. Bill & Bill Line additions (invoice_no, GST split, return tracking, batch tracking)
ALTER TABLE public.bill
  ADD COLUMN IF NOT EXISTS invoice_no TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'returned', 'cancelled')),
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
  ADD COLUMN IF NOT EXISTS purchase_rate NUMERIC(10, 2);

-- 4. Stock Batch (FEFO + Expiry Alerts)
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

-- 5. Stock Movement Audit Log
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

-- 6. Purchase Invoice (Supplier Bill Entry + Profit Report)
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

-- 7. Doctor / Clinic Listings (verification_status='verified' ONLY after admin check)
CREATE TABLE IF NOT EXISTS public.doctor_clinic (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_name TEXT NOT NULL,
  qualification TEXT NOT NULL,
  registration_no TEXT NOT NULL,
  council_name TEXT NOT NULL,
  clinic_name TEXT NOT NULL DEFAULT '',
  clinic_address TEXT NOT NULL,
  district TEXT NOT NULL DEFAULT 'Sambhal',
  state TEXT NOT NULL DEFAULT 'Uttar Pradesh',
  timings TEXT NOT NULL DEFAULT '10:00-14:00, 17:00-20:00',
  fees_inr INT,
  establishment_reg_no TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Prescription Uploads & DPDP Access Logs (stored in private `shop-documents` bucket)
CREATE TABLE IF NOT EXISTS public.prescription_upload (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID REFERENCES public.buyer(id) ON DELETE SET NULL,
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  patient_name TEXT NOT NULL,
  consent_at TIMESTAMPTZ NOT NULL,
  file_path TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  pharmacy_confirmed_at TIMESTAMPTZ,
  pharmacy_confirmed_by TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_prescription_shop ON public.prescription_upload (shop_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.prescription_access_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id UUID NOT NULL REFERENCES public.prescription_upload(id) ON DELETE CASCADE,
  viewer_role TEXT NOT NULL,
  viewer_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('view', 'confirm', 'download', 'delete')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Schedule H1 Legal Register (default 3-year retention)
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

-- Enable RLS & REVOKE ALL from anon, authenticated on ALL new tables (server uses service role)
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'stock_batch',
    'stock_movement',
    'purchase_invoice',
    'doctor_clinic',
    'prescription_upload',
    'prescription_access_log',
    'schedule_h1_register'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', tbl);
  END LOOP;
END $$;
