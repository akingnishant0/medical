-- Medical — Supabase Storage Buckets & RLS Policies
-- Private bucket `shop-documents`: path `{shop_id}/{document_id}.{ext}`
-- Public bucket `shop-public`: shop photos & QR images only

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'shop-documents',
    'shop-documents',
    FALSE,
    10485760,
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
  ),
  (
    'shop-public',
    'shop-public',
    TRUE,
    5242880,
    ARRAY['image/png', 'image/jpeg', 'image/webp']
  )
ON CONFLICT (id) DO NOTHING;

-- Private bucket policies (shop-documents): ONLY owning shopkeeper or admin
DROP POLICY IF EXISTS "shop_documents_select_owner_or_admin" ON storage.objects;
CREATE POLICY "shop_documents_select_owner_or_admin"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'shop-documents'
  AND (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'shopkeeper'
      AND (storage.foldername(name))[1] = (auth.jwt() -> 'app_metadata' ->> 'shop_id')
    )
  )
);

DROP POLICY IF EXISTS "shop_documents_insert_owner_or_admin" ON storage.objects;
CREATE POLICY "shop_documents_insert_owner_or_admin"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'shop-documents'
  AND (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'shopkeeper'
      AND (storage.foldername(name))[1] = (auth.jwt() -> 'app_metadata' ->> 'shop_id')
    )
  )
);

DROP POLICY IF EXISTS "shop_documents_delete_owner_or_admin" ON storage.objects;
CREATE POLICY "shop_documents_delete_owner_or_admin"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'shop-documents'
  AND (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'shopkeeper'
      AND (storage.foldername(name))[1] = (auth.jwt() -> 'app_metadata' ->> 'shop_id')
    )
  )
);

-- Public bucket policies (shop-public): public read, owner/admin write
DROP POLICY IF EXISTS "shop_public_read_all" ON storage.objects;
CREATE POLICY "shop_public_read_all"
ON storage.objects FOR SELECT
USING (bucket_id = 'shop-public');

DROP POLICY IF EXISTS "shop_public_write_owner_or_admin" ON storage.objects;
CREATE POLICY "shop_public_write_owner_or_admin"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'shop-public'
  AND (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'shopkeeper'
      AND (storage.foldername(name))[1] = (auth.jwt() -> 'app_metadata' ->> 'shop_id')
    )
  )
);
