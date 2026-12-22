-- Medical (मेडिकल) — Supabase PostgreSQL + PostGIS Schema Migration
-- Compatible with Supabase CLI (`supabase db push`) and `psql "$DIRECT_URL"`.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Catalog Item
CREATE TABLE IF NOT EXISTS public.catalog_item (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  barcode TEXT UNIQUE,
  brand TEXT NOT NULL DEFAULT '',
  name_hi TEXT NOT NULL,
  name_en TEXT NOT NULL,
  category TEXT NOT NULL,
  size_value NUMERIC(10, 2) NOT NULL DEFAULT 1,
  size_unit TEXT NOT NULL CHECK (size_unit IN ('g', 'kg', 'ml', 'l', 'pcs')),
  mrp NUMERIC(10, 2),
  image_url TEXT,
  image_source TEXT,
  image_license TEXT,
  is_loose BOOLEAN NOT NULL DEFAULT FALSE,
  aliases TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_catalog_item_category ON public.catalog_item (category);
CREATE INDEX IF NOT EXISTS idx_catalog_item_aliases ON public.catalog_item USING GIN (aliases);

-- 2. Shop (with PostGIS geography(Point, 4326) + GIST index)
CREATE TABLE IF NOT EXISTS public.shop (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'Kirana',
  address TEXT NOT NULL,
  area TEXT NOT NULL,
  pincode TEXT,
  location geography(Point, 4326) NOT NULL,
  opening_hours TEXT NOT NULL DEFAULT '08:00-22:00',
  home_delivery BOOLEAN NOT NULL DEFAULT FALSE,
  delivery_radius_km NUMERIC(5, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'onboarding' CHECK (status IN ('onboarding', 'active', 'paused', 'deleted')),
  onboarding_checklist JSONB NOT NULL DEFAULT '{"created":true,"consent":false,"fastMovers":false,"firstStockUpdate":false,"qrPrinted":false}'::jsonb,
  morning_checkin_time TEXT NOT NULL DEFAULT '08:30',
  low_stock_threshold INT NOT NULL DEFAULT 5,
  qr_onboarding_shown BOOLEAN NOT NULL DEFAULT FALSE,
  custom_domain TEXT UNIQUE,
  domain_status TEXT NOT NULL DEFAULT 'none' CHECK (domain_status IN ('none', 'pending_dns', 'verified')),
  plan_status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (plan_status IN ('pending_verification', 'rejected', 'verified_awaiting_payment', 'payment_submitted', 'active', 'expired')),
  verification_rejection_reason TEXT,
  paid_until DATE,
  pharmacy_type TEXT CHECK (pharmacy_type IN ('retail', 'hospital')),
  pharmacist_name TEXT,
  pharmacist_reg_no TEXT,
  pharmacist_photo_path TEXT,
  last_stock_audit_at TIMESTAMPTZ,
  consent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shop_location ON public.shop USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_shop_area ON public.shop (area);
CREATE INDEX IF NOT EXISTS idx_shop_plan_status ON public.shop (plan_status);

-- Nearby shop search using PostGIS ST_DWithin / ST_Distance
CREATE OR REPLACE FUNCTION public.nearby_shops(
  q_lat DOUBLE PRECISION,
  q_lng DOUBLE PRECISION,
  radius_km DOUBLE PRECISION DEFAULT 10
)
RETURNS TABLE (
  shop_id UUID,
  distance_km DOUBLE PRECISION
)
LANGUAGE SQL
STABLE
AS $$
  SELECT
    s.id AS shop_id,
    ST_Distance(
      s.location,
      ST_SetSRID(ST_MakePoint(q_lng, q_lat), 4326)::geography
    ) / 1000.0 AS distance_km
  FROM public.shop s
  WHERE s.status <> 'deleted'
    AND ST_DWithin(
      s.location,
      ST_SetSRID(ST_MakePoint(q_lng, q_lat), 4326)::geography,
      radius_km * 1000.0
    )
  ORDER BY distance_km ASC;
$$;

-- 3. Shop Stock
CREATE TABLE IF NOT EXISTS public.shop_stock (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES public.catalog_item(id) ON DELETE CASCADE,
  quantity INT,
  price NUMERIC(10, 2),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL DEFAULT 'voice' CHECK (source IN ('voice', 'bill', 'admin')),
  UNIQUE (shop_id, catalog_item_id)
);
CREATE INDEX IF NOT EXISTS idx_shop_stock_shop ON public.shop_stock (shop_id);
CREATE INDEX IF NOT EXISTS idx_shop_stock_item ON public.shop_stock (catalog_item_id);

-- 4. Fast Movers
CREATE TABLE IF NOT EXISTS public.fast_movers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES public.catalog_item(id) ON DELETE CASCADE,
  rank INT NOT NULL,
  UNIQUE (shop_id, catalog_item_id)
);

-- 5. Bills & Bill Lines
CREATE TABLE IF NOT EXISTS public.bill (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  customer_name TEXT,
  customer_phone TEXT,
  total NUMERIC(12, 2) NOT NULL,
  payment TEXT NOT NULL DEFAULT 'cash' CHECK (payment IN ('cash', 'upi', 'khata')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bill_line (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES public.bill(id) ON DELETE CASCADE,
  catalog_item_id UUID REFERENCES public.catalog_item(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL,
  unit_price NUMERIC(10, 2) NOT NULL,
  line_total NUMERIC(12, 2) NOT NULL
);

-- 6. Khata Entry
CREATE TABLE IF NOT EXISTS public.khata_entry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_khata_shop ON public.khata_entry (shop_id);

-- 7. Wholesaler
CREATE TABLE IF NOT EXISTS public.wholesaler (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  area TEXT NOT NULL,
  location geography(Point, 4326) NOT NULL,
  categories TEXT[] NOT NULL DEFAULT '{}',
  min_order NUMERIC(12, 2) NOT NULL DEFAULT 0,
  delivers BOOLEAN NOT NULL DEFAULT FALSE,
  consent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wholesaler_location ON public.wholesaler USING GIST (location);

-- 8. Wholesale Rate
CREATE TABLE IF NOT EXISTS public.wholesale_rate (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wholesaler_id UUID NOT NULL REFERENCES public.wholesaler(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES public.catalog_item(id) ON DELETE CASCADE,
  pack_size TEXT NOT NULL,
  rate NUMERIC(12, 2) NOT NULL,
  valid_on DATE NOT NULL DEFAULT CURRENT_DATE,
  source TEXT NOT NULL DEFAULT 'voice' CHECK (source IN ('voice', 'photo', 'admin')),
  approved BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wholesale_rate_item_date ON public.wholesale_rate (catalog_item_id, valid_on DESC);

-- 9. Wholesale Order
CREATE TABLE IF NOT EXISTS public.wholesale_order (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  wholesaler_id UUID NOT NULL REFERENCES public.wholesaler(id) ON DELETE CASCADE,
  lines JSONB NOT NULL,
  total NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'accepted', 'rejected', 'delivered')),
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Buyer & Search Log
CREATE TABLE IF NOT EXISTS public.buyer (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT UNIQUE,
  name TEXT,
  consent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.search_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID REFERENCES public.buyer(id) ON DELETE SET NULL,
  area_cell TEXT NOT NULL,
  raw_list TEXT NOT NULL,
  parsed_items JSONB NOT NULL,
  results JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Coupons, Claims & Redemptions
CREATE TABLE IF NOT EXISTS public.coupon (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID REFERENCES public.shop(id) ON DELETE CASCADE,
  brand TEXT,
  title TEXT NOT NULL,
  title_hi TEXT,
  discount TEXT NOT NULL,
  conditions TEXT NOT NULL DEFAULT '',
  valid_till DATE NOT NULL,
  code TEXT NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.coupon_claim (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES public.coupon(id) ON DELETE CASCADE,
  buyer_id UUID REFERENCES public.buyer(id) ON DELETE SET NULL,
  area_cell TEXT,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.coupon_redemption (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES public.coupon(id) ON DELETE CASCADE,
  buyer_id UUID REFERENCES public.buyer(id) ON DELETE SET NULL,
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Ad Slots & Campaigns
CREATE TABLE IF NOT EXISTS public.ad_slot (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  placement TEXT NOT NULL CHECK (placement IN ('home_banner', 'search_results', 'assistant_tip')),
  label TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.ad_campaign (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_slot_id UUID NOT NULL REFERENCES public.ad_slot(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  title_hi TEXT,
  body TEXT NOT NULL,
  cta_label TEXT NOT NULL DEFAULT 'देखें',
  cta_url TEXT NOT NULL DEFAULT '#',
  sponsor_name TEXT NOT NULL,
  target_area TEXT NOT NULL DEFAULT 'all',
  target_radius_km NUMERIC(6, 2),
  target_category TEXT,
  target_item_id UUID REFERENCES public.catalog_item(id) ON DELETE SET NULL,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  impressions INT NOT NULL DEFAULT 0,
  clicks INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Admin Users
CREATE TABLE IF NOT EXISTS public.admin_user (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'ops', 'field_agent')),
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Operational Tables
CREATE TABLE IF NOT EXISTS public.assistant_config (
  key TEXT PRIMARY KEY,
  persona_prompt TEXT NOT NULL,
  default_checkin_time TEXT NOT NULL DEFAULT '08:30',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.conversation_state (
  phone TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('shopkeeper', 'wholesaler', 'buyer', 'unknown')),
  entity_id UUID,
  step TEXT NOT NULL DEFAULT 'idle',
  pending_payload JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_message (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  message_type TEXT NOT NULL DEFAULT 'text',
  body TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_whatsapp_msg_phone ON public.whatsapp_message (phone, created_at DESC);

CREATE TABLE IF NOT EXISTS public.field_stock_check (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES public.catalog_item(id) ON DELETE CASCADE,
  was_correct BOOLEAN NOT NULL,
  checked_by TEXT NOT NULL,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.editorial_card (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL CHECK (kind IN ('new_shop', 'offer', 'festival_guide', 'tip')),
  title_hi TEXT NOT NULL,
  title_en TEXT NOT NULL,
  body_hi TEXT NOT NULL,
  body_en TEXT NOT NULL,
  area TEXT NOT NULL DEFAULT 'all',
  cta_href TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Shop Documents (compliance & licences stored in private bucket)
CREATE TABLE IF NOT EXISTS public.shop_document (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  title TEXT NOT NULL,
  doc_number TEXT NOT NULL,
  issuing_authority TEXT NOT NULL DEFAULT '',
  issued_on DATE,
  valid_till DATE,
  file_path TEXT,
  mime_type TEXT,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'verified', 'rejected')),
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shop_document_shop ON public.shop_document (shop_id);

-- 16. Atomic OTP Challenges & Rate Limits (works across serverless instances)
CREATE TABLE IF NOT EXISTS public.otp_challenge (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('shopkeeper', 'wholesaler', 'buyer')),
  otp_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (phone, role)
);

CREATE TABLE IF NOT EXISTS public.otp_rate_limit (
  bucket_key TEXT PRIMARY KEY,
  timestamps TIMESTAMPTZ[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Manual ₹99 UPI Payment Submissions (UNIQUE constraint on upi_utr)
CREATE TABLE IF NOT EXISTS public.payment_submission (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  amount_inr INT NOT NULL DEFAULT 99,
  upi_utr TEXT NOT NULL UNIQUE,
  screenshot_path TEXT,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'approved', 'rejected')),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payment_submission_shop ON public.payment_submission (shop_id);

-- 18. Vendor-submitted Catalog Requests
CREATE TABLE IF NOT EXISTS public.catalog_submission (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  name_hi TEXT NOT NULL,
  name_en TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'General',
  size_value NUMERIC(10, 2) NOT NULL DEFAULT 1,
  size_unit TEXT NOT NULL DEFAULT 'pcs',
  mrp NUMERIC(10, 2),
  barcode TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. Local Service Booking Requests (admin/ops gated)
CREATE TABLE IF NOT EXISTS public.service_request (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id TEXT NOT NULL,
  provider_id TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  district TEXT NOT NULL,
  locality TEXT NOT NULL,
  preferred_time TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'assigned', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_service_request_phone ON public.service_request (customer_phone);

-- 20. Customer Packing List Orders
CREATE TABLE IF NOT EXISTS public.customer_list_order (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID NOT NULL REFERENCES public.buyer(id) ON DELETE CASCADE,
  buyer_name TEXT NOT NULL,
  buyer_phone TEXT NOT NULL,
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  raw_list TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  fulfillment TEXT NOT NULL DEFAULT 'pickup' CHECK (fulfillment IN ('pickup', 'delivery')),
  eta TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'accepted', 'packing', 'ready', 'completed', 'rejected')),
  shop_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_list_buyer ON public.customer_list_order (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_list_shop ON public.customer_list_order (shop_id, created_at DESC);

-- 21. DPDP Deletion Audit Log
CREATE TABLE IF NOT EXISTS public.deletion_request (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_type TEXT NOT NULL CHECK (user_type IN ('buyer', 'shopkeeper', 'wholesaler')),
  identifier TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
