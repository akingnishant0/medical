-- Wholesaler medical compliance: drug licence (Form 20B / 21B), GSTIN,
-- licence holder, shop address, vendor/licence photos, admin verification.
-- Safe to run more than once.

ALTER TABLE public.wholesaler
  ADD COLUMN IF NOT EXISTS drug_license_20b TEXT,
  ADD COLUMN IF NOT EXISTS drug_license_21b TEXT,
  ADD COLUMN IF NOT EXISTS drug_license_valid_till DATE,
  ADD COLUMN IF NOT EXISTS gstin TEXT,
  ADD COLUMN IF NOT EXISTS licence_holder_name TEXT,
  ADD COLUMN IF NOT EXISTS pharmacist_name TEXT,
  ADD COLUMN IF NOT EXISTS pharmacist_reg_no TEXT,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS pincode TEXT,
  ADD COLUMN IF NOT EXISTS vendor_photo_url TEXT,
  ADD COLUMN IF NOT EXISTS licence_photo_url TEXT,
  ADD COLUMN IF NOT EXISTS compliance_status TEXT NOT NULL DEFAULT 'not_submitted',
  ADD COLUMN IF NOT EXISTS compliance_submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS compliance_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS compliance_rejection_reason TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wholesaler_compliance_status_check') THEN
    ALTER TABLE public.wholesaler ADD CONSTRAINT wholesaler_compliance_status_check
      CHECK (compliance_status IN ('not_submitted', 'submitted', 'verified', 'rejected'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wholesaler_gstin_format_check') THEN
    ALTER TABLE public.wholesaler ADD CONSTRAINT wholesaler_gstin_format_check
      CHECK (gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]Z[0-9A-Z]$');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_wholesaler_compliance_status ON public.wholesaler (compliance_status);

-- A wholesaler can never mark itself verified, and any change to licence
-- details sends it back to the admin queue.
CREATE OR REPLACE FUNCTION public.dy_wholesaler_compliance_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF COALESCE(public.dy_role(), '') = 'wholesaler' THEN
    IF NEW.compliance_status IN ('verified', 'rejected')
       AND NEW.compliance_status IS DISTINCT FROM OLD.compliance_status THEN
      RAISE EXCEPTION 'only admin can verify or reject wholesaler compliance';
    END IF;
    IF NEW.compliance_verified_at IS DISTINCT FROM OLD.compliance_verified_at THEN
      RAISE EXCEPTION 'only admin can set compliance_verified_at';
    END IF;
  END IF;

  IF OLD.compliance_status = 'verified' AND NEW.compliance_status = 'verified' AND (
       NEW.drug_license_20b IS DISTINCT FROM OLD.drug_license_20b OR
       NEW.drug_license_21b IS DISTINCT FROM OLD.drug_license_21b OR
       NEW.gstin IS DISTINCT FROM OLD.gstin OR
       NEW.licence_holder_name IS DISTINCT FROM OLD.licence_holder_name OR
       NEW.licence_photo_url IS DISTINCT FROM OLD.licence_photo_url OR
       NEW.vendor_photo_url IS DISTINCT FROM OLD.vendor_photo_url) THEN
    NEW.compliance_status := 'submitted';
    NEW.compliance_verified_at := NULL;
    NEW.compliance_submitted_at := NOW();
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_wholesaler_compliance_guard ON public.wholesaler;
CREATE TRIGGER trg_wholesaler_compliance_guard
  BEFORE UPDATE ON public.wholesaler
  FOR EACH ROW EXECUTE FUNCTION public.dy_wholesaler_compliance_guard();

-- Check (expected: 15 | 2 | 1 | 1 | 0)
-- SELECT
--   (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='wholesaler'
--      AND column_name IN ('drug_license_20b','drug_license_21b','drug_license_valid_till','gstin','licence_holder_name',
--        'pharmacist_name','pharmacist_reg_no','address','pincode','vendor_photo_url','licence_photo_url',
--        'compliance_status','compliance_submitted_at','compliance_verified_at','compliance_rejection_reason')) AS new_columns,
--   (SELECT count(*) FROM pg_constraint WHERE conname IN ('wholesaler_compliance_status_check','wholesaler_gstin_format_check')) AS checks,
--   (SELECT count(*) FROM pg_trigger WHERE tgname='trg_wholesaler_compliance_guard') AS guard_trigger,
--   (SELECT relrowsecurity::int FROM pg_class WHERE oid='public.wholesaler'::regclass) AS rls_on,
--   (SELECT count(*) FROM public.wholesaler WHERE compliance_status='verified') AS verified_now;
