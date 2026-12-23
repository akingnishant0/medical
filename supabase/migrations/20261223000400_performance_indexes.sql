-- Performance indexes for high-traffic foreign keys and query filters
-- (Excludes indexes already covered by earlier migrations:
--  idx_customer_list_shop, idx_customer_list_buyer, idx_prescription_shop, idx_h1_register_shop)
CREATE INDEX IF NOT EXISTS bill_shop_created_idx ON public.bill (shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bill_line_bill_idx ON public.bill_line (bill_id);
CREATE INDEX IF NOT EXISTS wholesale_order_shop_idx ON public.wholesale_order (shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wholesale_order_wholesaler_idx ON public.wholesale_order (wholesaler_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wholesale_rate_wholesaler_idx ON public.wholesale_rate (wholesaler_id);
CREATE INDEX IF NOT EXISTS search_log_buyer_idx ON public.search_log (buyer_id);
CREATE INDEX IF NOT EXISTS coupon_claim_coupon_idx ON public.coupon_claim (coupon_id);
CREATE INDEX IF NOT EXISTS coupon_claim_buyer_idx ON public.coupon_claim (buyer_id);
CREATE INDEX IF NOT EXISTS coupon_redemption_shop_idx ON public.coupon_redemption (shop_id);
CREATE INDEX IF NOT EXISTS coupon_redemption_coupon_idx ON public.coupon_redemption (coupon_id);
CREATE INDEX IF NOT EXISTS payment_submission_shop_idx ON public.payment_submission (shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS catalog_submission_shop_idx ON public.catalog_submission (shop_id);
CREATE INDEX IF NOT EXISTS prescription_upload_buyer_idx ON public.prescription_upload (buyer_id);
CREATE INDEX IF NOT EXISTS schedule_h1_register_bill_idx ON public.schedule_h1_register (bill_id);
CREATE INDEX IF NOT EXISTS webhook_delivery_webhook_idx ON public.webhook_delivery (webhook_id, created_at DESC);
