-- Medical — Add Email + Password (scrypt hash) auth columns for buyer, shop, wholesaler
-- Note: column-level GRANT on public.shop from 000400 excludes email & password_hash from anon/authenticated.

ALTER TABLE public.buyer
  ADD COLUMN IF NOT EXISTS email TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS password_hash TEXT;

ALTER TABLE public.shop
  ADD COLUMN IF NOT EXISTS email TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS password_hash TEXT;

ALTER TABLE public.wholesaler
  ADD COLUMN IF NOT EXISTS email TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS password_hash TEXT;
