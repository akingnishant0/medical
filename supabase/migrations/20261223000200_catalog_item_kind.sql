-- Ensure catalog_item.item_kind exists to match src/db/schema.ts
ALTER TABLE catalog_item
  ADD COLUMN IF NOT EXISTS item_kind TEXT NOT NULL DEFAULT 'retail';
