-- Medical (मेडिकल) PostgreSQL + PostGIS Initial Migration
-- Run on a PostgreSQL database with PostGIS enabled (e.g., Supabase, Neon, RDS).

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Catalog Item
CREATE TABLE IF NOT EXISTS catalog_item (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  barcode TEXT UNIQUE,
  brand TEXT NOT NULL DEFAULT '',
  name_hi TEXT NOT NULL,
  name_en TEXT NOT NULL,
  category TEXT NOT NULL,
  size_value NUMERIC(10, 2) NOT NULL DEFAULT 1,
  size_unit TEXT NOT NULL CHECK (size_unit IN ('g', 'kg', 'ml', 'l', 'pcs')),
  mrp NUMERIC(10, 2) NOT NULL,
  image_url TEXT,
  is_loose BOOLEAN NOT NULL DEFAULT FALSE,
  aliases TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_catalog_item_category ON catalog_item (category);
CREATE INDEX IF NOT EXISTS idx_catalog_item_aliases ON catalog_item USING GIN (aliases);

-- 2. Shop
CREATE TABLE IF NOT EXISTS shop (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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
  consent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shop_location ON shop USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_shop_area ON shop (area);

-- 3. Shop Stock
CREATE TABLE IF NOT EXISTS shop_stock (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shop(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES catalog_item(id) ON DELETE CASCADE,
  quantity INT, -- NULL = in stock, count unknown; 0 = out of stock
  price NUMERIC(10, 2),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL DEFAULT 'voice' CHECK (source IN ('voice', 'bill', 'admin')),
  UNIQUE (shop_id, catalog_item_id)
);
CREATE INDEX IF NOT EXISTS idx_shop_stock_shop ON shop_stock (shop_id);
CREATE INDEX IF NOT EXISTS idx_shop_stock_item ON shop_stock (catalog_item_id);

-- 4. Fast Movers (top 20-30 items per shop)
CREATE TABLE IF NOT EXISTS fast_movers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shop(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES catalog_item(id) ON DELETE CASCADE,
  rank INT NOT NULL,
  UNIQUE (shop_id, catalog_item_id)
);

-- 5. Bills & Bill Lines
CREATE TABLE IF NOT EXISTS bill (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shop(id) ON DELETE CASCADE,
  customer_name TEXT,
  customer_phone TEXT,
  total NUMERIC(12, 2) NOT NULL,
  payment TEXT NOT NULL DEFAULT 'cash' CHECK (payment IN ('cash', 'upi', 'khata')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bill_line (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES bill(id) ON DELETE CASCADE,
  catalog_item_id UUID REFERENCES catalog_item(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL,
  unit_price NUMERIC(10, 2) NOT NULL,
  line_total NUMERIC(12, 2) NOT NULL
);

-- 6. Khata Entry
CREATE TABLE IF NOT EXISTS khata_entry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shop(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('debit', 'credit')), -- debit = customer owes shop, credit = payment received
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_khata_shop ON khata_entry (shop_id);

-- 7. Wholesaler
CREATE TABLE IF NOT EXISTS wholesaler (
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
CREATE INDEX IF NOT EXISTS idx_wholesaler_location ON wholesaler USING GIST (location);

-- 8. Wholesale Rate (rates older than 2 days treated as stale and hidden)
CREATE TABLE IF NOT EXISTS wholesale_rate (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wholesaler_id UUID NOT NULL REFERENCES wholesaler(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES catalog_item(id) ON DELETE CASCADE,
  pack_size TEXT NOT NULL,
  rate NUMERIC(12, 2) NOT NULL,
  valid_on DATE NOT NULL DEFAULT CURRENT_DATE,
  source TEXT NOT NULL DEFAULT 'voice' CHECK (source IN ('voice', 'photo', 'admin')),
  approved BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wholesale_rate_item_date ON wholesale_rate (catalog_item_id, valid_on DESC);

-- 9. Wholesale Order
CREATE TABLE IF NOT EXISTS wholesale_order (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shop(id) ON DELETE CASCADE,
  wholesaler_id UUID NOT NULL REFERENCES wholesaler(id) ON DELETE CASCADE,
  lines JSONB NOT NULL, -- [{ catalogItemId, itemName, packSize, quantity, rate }]
  total NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'accepted', 'delivered')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Buyer & Search Log (coarse area / grid cell only, no exact location stored)
CREATE TABLE IF NOT EXISTS buyer (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT UNIQUE,
  consent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS search_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID REFERENCES buyer(id) ON DELETE SET NULL,
  area_cell TEXT NOT NULL, -- coarse area name or grid cell (e.g., "Indiranagar-560038")
  raw_list TEXT NOT NULL,
  parsed_items JSONB NOT NULL,
  results JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Coupons & Redemptions
CREATE TABLE IF NOT EXISTS coupon (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID REFERENCES shop(id) ON DELETE CASCADE,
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

CREATE TABLE IF NOT EXISTS coupon_claim (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES coupon(id) ON DELETE CASCADE,
  buyer_id UUID REFERENCES buyer(id) ON DELETE SET NULL,
  area_cell TEXT,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS coupon_redemption (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES coupon(id) ON DELETE CASCADE,
  buyer_id UUID REFERENCES buyer(id) ON DELETE SET NULL,
  shop_id UUID NOT NULL REFERENCES shop(id) ON DELETE CASCADE,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Ad Slots & Campaigns
CREATE TABLE IF NOT EXISTS ad_slot (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  placement TEXT NOT NULL CHECK (placement IN ('home_banner', 'search_results', 'assistant_tip')),
  label TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS ad_campaign (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_slot_id UUID NOT NULL REFERENCES ad_slot(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  title_hi TEXT,
  body TEXT NOT NULL,
  cta_label TEXT NOT NULL DEFAULT 'देखें',
  cta_url TEXT NOT NULL DEFAULT '#',
  sponsor_name TEXT NOT NULL,
  target_area TEXT NOT NULL DEFAULT 'all',
  target_radius_km NUMERIC(6, 2),
  target_category TEXT,
  target_item_id UUID REFERENCES catalog_item(id) ON DELETE SET NULL,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  impressions INT NOT NULL DEFAULT 0,
  clicks INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Admin Users
CREATE TABLE IF NOT EXISTS admin_user (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'ops', 'field_agent')),
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Operational Tables (Persona config, WhatsApp sessions, Field checks, Editorial cards)
CREATE TABLE IF NOT EXISTS assistant_config (
  key TEXT PRIMARY KEY,
  persona_prompt TEXT NOT NULL,
  default_checkin_time TEXT NOT NULL DEFAULT '08:30',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS conversation_state (
  phone TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('shopkeeper', 'wholesaler', 'buyer', 'unknown')),
  entity_id UUID,
  step TEXT NOT NULL DEFAULT 'idle',
  pending_payload JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS whatsapp_message (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  message_type TEXT NOT NULL DEFAULT 'text',
  body TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_whatsapp_msg_phone ON whatsapp_message (phone, created_at DESC);

CREATE TABLE IF NOT EXISTS field_stock_check (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shop(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES catalog_item(id) ON DELETE CASCADE,
  was_correct BOOLEAN NOT NULL,
  checked_by TEXT NOT NULL,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS editorial_card (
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
