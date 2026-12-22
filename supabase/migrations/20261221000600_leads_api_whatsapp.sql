-- Medical — Shared Leads, Shop API Keys & Webhooks, and Per-Shop WhatsApp Cloud API (Part 8)
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor.

BEGIN;

CREATE TABLE IF NOT EXISTS public.shop_api_key (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  scopes TEXT[] NOT NULL DEFAULT '{}',
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_shop_api_key_shop ON public.shop_api_key (shop_id);

CREATE TABLE IF NOT EXISTS public.shop_webhook (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  events TEXT[] NOT NULL DEFAULT '{}',
  secret_enc TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shop_webhook_shop ON public.shop_webhook (shop_id);

CREATE TABLE IF NOT EXISTS public.webhook_delivery (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id UUID NOT NULL REFERENCES public.shop_webhook(id) ON DELETE CASCADE,
  event TEXT NOT NULL,
  status_code INTEGER,
  attempt INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_webhook_delivery_created ON public.webhook_delivery (created_at);

CREATE TABLE IF NOT EXISTS public.shop_whatsapp (
  shop_id UUID PRIMARY KEY REFERENCES public.shop(id) ON DELETE CASCADE,
  phone_number_id TEXT NOT NULL,
  waba_id TEXT NOT NULL,
  token_enc TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'connected',
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.message_optin (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  phone_hash TEXT NOT NULL,
  booking_id UUID REFERENCES public.shop_booking(id) ON DELETE SET NULL,
  opted_in_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  opted_out_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_message_optin_shop_phone ON public.message_optin (shop_id, phone_hash);

-- Purge webhook deliveries older than 30 days
CREATE OR REPLACE FUNCTION public.cleanup_old_webhook_deliveries()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.webhook_delivery
  WHERE created_at < now() - INTERVAL '30 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_old_webhook_deliveries() FROM PUBLIC;

-- RLS & Privilege Hardening (server routes via service_role only)
ALTER TABLE public.shop_api_key ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_webhook ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_delivery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_whatsapp ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_optin ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.shop_api_key FROM anon, authenticated;
REVOKE ALL ON public.shop_webhook FROM anon, authenticated;
REVOKE ALL ON public.webhook_delivery FROM anon, authenticated;
REVOKE ALL ON public.shop_whatsapp FROM anon, authenticated;
REVOKE ALL ON public.message_optin FROM anon, authenticated;

COMMIT;
