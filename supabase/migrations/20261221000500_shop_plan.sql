-- Medical — Category Paid Add-On Plans (Part 7)
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor.

BEGIN;

CREATE TABLE IF NOT EXISTS public.shop_plan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shop(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL,
  period TEXT NOT NULL DEFAULT 'monthly' CHECK (period IN ('monthly', 'yearly')),
  amount_inr INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'payment_submitted', 'active', 'expired', 'rejected')),
  utr TEXT,
  paid_until TIMESTAMPTZ,
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shop_plan_shop_status ON public.shop_plan (shop_id, status, created_at DESC);

ALTER TABLE public.shop_plan ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shop_plan FROM anon, authenticated;

COMMIT;
