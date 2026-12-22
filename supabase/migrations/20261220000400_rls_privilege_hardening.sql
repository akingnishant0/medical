-- Medical — Privilege & PostGIS Hardening Migration
-- Applies default-deny REVOKE on anon/authenticated, column-level GRANT on public.shop,
-- and SECURITY INVOKER + bounded radius/limit on public.nearby_shops.

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables
           WHERE schemaname = 'public' AND tablename <> 'spatial_ref_sys'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS catalog_public_read ON public.catalog_item;
CREATE POLICY catalog_public_read ON public.catalog_item
  FOR SELECT TO anon, authenticated USING (true);
GRANT SELECT ON public.catalog_item TO anon, authenticated;

DROP POLICY IF EXISTS shop_public_read ON public.shop;
CREATE POLICY shop_public_read ON public.shop
  FOR SELECT TO anon, authenticated
  USING (status = 'active' AND plan_status = 'active');
GRANT SELECT (
  id, slug, name, category, address, area, pincode, location,
  opening_hours, home_delivery, delivery_radius_km, custom_domain,
  pharmacy_type, pharmacist_name, pharmacist_reg_no, created_at
) ON public.shop TO anon, authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.nearby_shops(
  q_lat DOUBLE PRECISION, q_lng DOUBLE PRECISION, radius_km DOUBLE PRECISION DEFAULT 10
)
RETURNS TABLE (shop_id UUID, distance_km DOUBLE PRECISION)
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT
    s.id,
    ST_Distance(
      s.location,
      ST_SetSRID(ST_MakePoint(q_lng, q_lat), 4326)::geography
    ) / 1000.0
  FROM public.shop s
  WHERE s.status = 'active'
    AND s.plan_status = 'active'
    AND ST_DWithin(
      s.location,
      ST_SetSRID(ST_MakePoint(q_lng, q_lat), 4326)::geography,
      LEAST(radius_km, 50) * 1000.0
    )
  ORDER BY 2
  LIMIT 200;
$$;

INSERT INTO storage.buckets (id, name, public)
VALUES ('shop-documents', 'shop-documents', false)
ON CONFLICT (id) DO UPDATE SET public = false;

INSERT INTO storage.buckets (id, name, public)
VALUES ('shop-public', 'shop-public', true)
ON CONFLICT (id) DO NOTHING;
