-- OpenStreetMap UP-wide unclaimed shop directory columns, unique index, RLS & nearby_shops ranking

ALTER TABLE public.shop
  ALTER COLUMN phone DROP NOT NULL;

ALTER TABLE public.shop
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS osm_type TEXT,
  ADD COLUMN IF NOT EXISTS osm_id BIGINT,
  ADD COLUMN IF NOT EXISTS name_hi TEXT,
  ADD COLUMN IF NOT EXISTS district TEXT,
  ADD COLUMN IF NOT EXISTS website TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS shop_osm_type_id_unique
  ON public.shop (osm_type, osm_id)
  WHERE osm_type IS NOT NULL AND osm_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS shop_source_status_idx
  ON public.shop (source, status, plan_status);

CREATE INDEX IF NOT EXISTS shop_district_idx
  ON public.shop (district);

-- Update public read RLS policy so unclaimed OSM shops appear in directory/search
-- while only safe public columns remain granted to anon/authenticated.
DROP POLICY IF EXISTS shop_public_read ON public.shop;
CREATE POLICY shop_public_read ON public.shop
  FOR SELECT TO anon, authenticated
  USING (
    (status = 'active' AND plan_status = 'active')
    OR (source = 'osm' AND status = 'unclaimed')
  );

GRANT SELECT (
  id, slug, name, name_hi, category, address, area, district, pincode,
  location, opening_hours, home_delivery, delivery_radius_km, custom_domain,
  website, source, status, plan_status, pharmacy_type, pharmacist_name,
  pharmacist_reg_no, created_at
) ON public.shop TO anon, authenticated;

-- Update nearby_shops to include unclaimed OSM shops and rank active paid/verified shops first
CREATE OR REPLACE FUNCTION public.nearby_shops(
  q_lat DOUBLE PRECISION, q_lng DOUBLE PRECISION, radius_km DOUBLE PRECISION DEFAULT 10)
RETURNS TABLE (shop_id UUID, distance_km DOUBLE PRECISION)
LANGUAGE SQL STABLE SECURITY INVOKER SET search_path = public, extensions AS $$
  SELECT s.id, ST_Distance(s.location, ST_SetSRID(ST_MakePoint(q_lng, q_lat), 4326)::geography) / 1000.0
  FROM public.shop s
  WHERE (
      (s.status = 'active' AND s.plan_status = 'active')
      OR (s.source = 'osm' AND s.status = 'unclaimed')
    )
    AND ST_DWithin(
      s.location,
      ST_SetSRID(ST_MakePoint(q_lng, q_lat), 4326)::geography,
      LEAST(radius_km, 50) * 1000.0
    )
  ORDER BY
    (CASE WHEN s.status = 'active' AND s.plan_status = 'active' THEN 0 ELSE 1 END),
    2
  LIMIT 200;
$$;
