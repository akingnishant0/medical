-- Medical â€” Row Level Security (RLS) on ALL tables
-- Roles are read strictly from auth.jwt() -> 'app_metadata' ->> 'role' (NEVER user_metadata).

CREATE OR REPLACE FUNCTION public.dy_role() RETURNS TEXT
LANGUAGE SQL STABLE AS $$
  SELECT COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', 'anon');
$$;

CREATE OR REPLACE FUNCTION public.dy_shop_id() RETURNS UUID
LANGUAGE SQL STABLE AS $$
  SELECT NULLIF(auth.jwt() -> 'app_metadata' ->> 'shop_id', '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.dy_wholesaler_id() RETURNS UUID
LANGUAGE SQL STABLE AS $$
  SELECT NULLIF(auth.jwt() -> 'app_metadata' ->> 'wholesaler_id', '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.dy_buyer_id() RETURNS UUID
LANGUAGE SQL STABLE AS $$
  SELECT NULLIF(auth.jwt() -> 'app_metadata' ->> 'buyer_id', '')::uuid;
$$;

-- Enable RLS on EVERY table
ALTER TABLE public.catalog_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fast_movers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_line ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.khata_entry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesaler ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_rate ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_order ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.search_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_claim ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_redemption ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_slot ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_campaign ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_user ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_message ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_stock_check ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.editorial_card ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_document ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_challenge ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_rate_limit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_submission ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_submission ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_list_order ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deletion_request ENABLE ROW LEVEL SECURITY;

-- Public read-only catalog, active shops, stock, coupons, ads, editorial cards
DROP POLICY IF EXISTS catalog_public_read ON public.catalog_item;
CREATE POLICY catalog_public_read ON public.catalog_item FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS catalog_admin_all ON public.catalog_item;
CREATE POLICY catalog_admin_all ON public.catalog_item FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS shop_public_read ON public.shop;
CREATE POLICY shop_public_read ON public.shop FOR SELECT USING (status <> 'deleted' AND plan_status = 'active');
DROP POLICY IF EXISTS shop_owner_all ON public.shop;
CREATE POLICY shop_owner_all ON public.shop FOR ALL
  USING (public.dy_role() = 'shopkeeper' AND id = public.dy_shop_id())
  WITH CHECK (public.dy_role() = 'shopkeeper' AND id = public.dy_shop_id());
DROP POLICY IF EXISTS shop_admin_all ON public.shop;
CREATE POLICY shop_admin_all ON public.shop FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS shop_stock_public_read ON public.shop_stock;
CREATE POLICY shop_stock_public_read ON public.shop_stock FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.shop s WHERE s.id = shop_id AND s.status <> 'deleted' AND s.plan_status = 'active')
);
DROP POLICY IF EXISTS shop_stock_owner_all ON public.shop_stock;
CREATE POLICY shop_stock_owner_all ON public.shop_stock FOR ALL
  USING (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id())
  WITH CHECK (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id());
DROP POLICY IF EXISTS shop_stock_admin_all ON public.shop_stock;
CREATE POLICY shop_stock_admin_all ON public.shop_stock FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS fast_movers_owner ON public.fast_movers;
CREATE POLICY fast_movers_owner ON public.fast_movers FOR ALL
  USING (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id())
  WITH CHECK (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id());
DROP POLICY IF EXISTS fast_movers_admin ON public.fast_movers;
CREATE POLICY fast_movers_admin ON public.fast_movers FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS bill_owner ON public.bill;
CREATE POLICY bill_owner ON public.bill FOR ALL
  USING (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id())
  WITH CHECK (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id());
DROP POLICY IF EXISTS bill_admin ON public.bill;
CREATE POLICY bill_admin ON public.bill FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS bill_line_owner ON public.bill_line;
CREATE POLICY bill_line_owner ON public.bill_line FOR ALL
  USING (public.dy_role() = 'shopkeeper' AND EXISTS (SELECT 1 FROM public.bill b WHERE b.id = bill_id AND b.shop_id = public.dy_shop_id()))
  WITH CHECK (public.dy_role() = 'shopkeeper' AND EXISTS (SELECT 1 FROM public.bill b WHERE b.id = bill_id AND b.shop_id = public.dy_shop_id()));
DROP POLICY IF EXISTS bill_line_admin ON public.bill_line;
CREATE POLICY bill_line_admin ON public.bill_line FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS khata_owner ON public.khata_entry;
CREATE POLICY khata_owner ON public.khata_entry FOR ALL
  USING (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id())
  WITH CHECK (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id());
DROP POLICY IF EXISTS khata_admin ON public.khata_entry;
CREATE POLICY khata_admin ON public.khata_entry FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

-- Wholesaler
DROP POLICY IF EXISTS wholesaler_owner ON public.wholesaler;
CREATE POLICY wholesaler_owner ON public.wholesaler FOR ALL
  USING (public.dy_role() = 'wholesaler' AND id = public.dy_wholesaler_id())
  WITH CHECK (public.dy_role() = 'wholesaler' AND id = public.dy_wholesaler_id());
DROP POLICY IF EXISTS wholesaler_admin ON public.wholesaler;
CREATE POLICY wholesaler_admin ON public.wholesaler FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS wholesale_rate_read ON public.wholesale_rate;
CREATE POLICY wholesale_rate_read ON public.wholesale_rate FOR SELECT
  USING (public.dy_role() IN ('shopkeeper', 'wholesaler', 'admin'));
DROP POLICY IF EXISTS wholesale_rate_owner ON public.wholesale_rate;
CREATE POLICY wholesale_rate_owner ON public.wholesale_rate FOR ALL
  USING (public.dy_role() = 'wholesaler' AND wholesaler_id = public.dy_wholesaler_id())
  WITH CHECK (public.dy_role() = 'wholesaler' AND wholesaler_id = public.dy_wholesaler_id());
DROP POLICY IF EXISTS wholesale_rate_admin ON public.wholesale_rate;
CREATE POLICY wholesale_rate_admin ON public.wholesale_rate FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS wholesale_order_shop ON public.wholesale_order;
CREATE POLICY wholesale_order_shop ON public.wholesale_order FOR ALL
  USING (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id())
  WITH CHECK (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id());
DROP POLICY IF EXISTS wholesale_order_ws ON public.wholesale_order;
CREATE POLICY wholesale_order_ws ON public.wholesale_order FOR ALL
  USING (public.dy_role() = 'wholesaler' AND wholesaler_id = public.dy_wholesaler_id())
  WITH CHECK (public.dy_role() = 'wholesaler' AND wholesaler_id = public.dy_wholesaler_id());
DROP POLICY IF EXISTS wholesale_order_admin ON public.wholesale_order;
CREATE POLICY wholesale_order_admin ON public.wholesale_order FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

-- Buyer
DROP POLICY IF EXISTS buyer_self ON public.buyer;
CREATE POLICY buyer_self ON public.buyer FOR ALL
  USING (public.dy_role() = 'buyer' AND id = public.dy_buyer_id())
  WITH CHECK (public.dy_role() = 'buyer' AND id = public.dy_buyer_id());
DROP POLICY IF EXISTS buyer_admin ON public.buyer;
CREATE POLICY buyer_admin ON public.buyer FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS search_log_buyer ON public.search_log;
CREATE POLICY search_log_buyer ON public.search_log FOR SELECT
  USING (public.dy_role() = 'buyer' AND buyer_id = public.dy_buyer_id());
DROP POLICY IF EXISTS search_log_admin ON public.search_log;
CREATE POLICY search_log_admin ON public.search_log FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

-- Coupons & Ads
DROP POLICY IF EXISTS coupon_public_read ON public.coupon;
CREATE POLICY coupon_public_read ON public.coupon FOR SELECT USING (active = TRUE);
DROP POLICY IF EXISTS coupon_admin ON public.coupon;
CREATE POLICY coupon_admin ON public.coupon FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS coupon_claim_buyer ON public.coupon_claim;
CREATE POLICY coupon_claim_buyer ON public.coupon_claim FOR ALL
  USING (public.dy_role() = 'buyer' AND buyer_id = public.dy_buyer_id())
  WITH CHECK (public.dy_role() = 'buyer' AND buyer_id = public.dy_buyer_id());
DROP POLICY IF EXISTS coupon_claim_admin ON public.coupon_claim;
CREATE POLICY coupon_claim_admin ON public.coupon_claim FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS coupon_redemption_shop ON public.coupon_redemption;
CREATE POLICY coupon_redemption_shop ON public.coupon_redemption FOR ALL
  USING (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id())
  WITH CHECK (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id());
DROP POLICY IF EXISTS coupon_redemption_admin ON public.coupon_redemption;
CREATE POLICY coupon_redemption_admin ON public.coupon_redemption FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS ad_slot_read ON public.ad_slot;
CREATE POLICY ad_slot_read ON public.ad_slot FOR SELECT USING (active = TRUE);
DROP POLICY IF EXISTS ad_slot_admin ON public.ad_slot;
CREATE POLICY ad_slot_admin ON public.ad_slot FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');
DROP POLICY IF EXISTS ad_campaign_read ON public.ad_campaign;
CREATE POLICY ad_campaign_read ON public.ad_campaign FOR SELECT USING (active = TRUE);
DROP POLICY IF EXISTS ad_campaign_admin ON public.ad_campaign;
CREATE POLICY ad_campaign_admin ON public.ad_campaign FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS editorial_public_read ON public.editorial_card;
CREATE POLICY editorial_public_read ON public.editorial_card FOR SELECT USING (active = TRUE);
DROP POLICY IF EXISTS editorial_admin ON public.editorial_card;
CREATE POLICY editorial_admin ON public.editorial_card FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

-- Documents, Payments, Catalog Submissions (strictly shopkeeper-own or admin)
DROP POLICY IF EXISTS shop_doc_owner ON public.shop_document;
CREATE POLICY shop_doc_owner ON public.shop_document FOR ALL
  USING (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id())
  WITH CHECK (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id());
DROP POLICY IF EXISTS shop_doc_admin ON public.shop_document;
CREATE POLICY shop_doc_admin ON public.shop_document FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS payment_owner ON public.payment_submission;
CREATE POLICY payment_owner ON public.payment_submission FOR ALL
  USING (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id())
  WITH CHECK (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id());
DROP POLICY IF EXISTS payment_admin ON public.payment_submission;
CREATE POLICY payment_admin ON public.payment_submission FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

DROP POLICY IF EXISTS catalog_sub_owner ON public.catalog_submission;
CREATE POLICY catalog_sub_owner ON public.catalog_submission FOR ALL
  USING (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id())
  WITH CHECK (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id());
DROP POLICY IF EXISTS catalog_sub_admin ON public.catalog_submission;
CREATE POLICY catalog_sub_admin ON public.catalog_submission FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

-- Customer List Orders (buyer sees own, shopkeeper sees orders for their shop)
DROP POLICY IF EXISTS list_order_buyer ON public.customer_list_order;
CREATE POLICY list_order_buyer ON public.customer_list_order FOR ALL
  USING (public.dy_role() = 'buyer' AND buyer_id = public.dy_buyer_id())
  WITH CHECK (public.dy_role() = 'buyer' AND buyer_id = public.dy_buyer_id());
DROP POLICY IF EXISTS list_order_shop ON public.customer_list_order;
CREATE POLICY list_order_shop ON public.customer_list_order FOR ALL
  USING (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id())
  WITH CHECK (public.dy_role() = 'shopkeeper' AND shop_id = public.dy_shop_id());
DROP POLICY IF EXISTS list_order_admin ON public.customer_list_order;
CREATE POLICY list_order_admin ON public.customer_list_order FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');

-- Admin-only / service-role-only internal tables (no anon/buyer/shopkeeper/wholesaler access)
DROP POLICY IF EXISTS admin_user_admin ON public.admin_user;
CREATE POLICY admin_user_admin ON public.admin_user FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');
DROP POLICY IF EXISTS assistant_cfg_admin ON public.assistant_config;
CREATE POLICY assistant_cfg_admin ON public.assistant_config FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');
DROP POLICY IF EXISTS conv_state_admin ON public.conversation_state;
CREATE POLICY conv_state_admin ON public.conversation_state FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');
DROP POLICY IF EXISTS wa_msg_admin ON public.whatsapp_message;
CREATE POLICY wa_msg_admin ON public.whatsapp_message FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');
DROP POLICY IF EXISTS field_check_admin ON public.field_stock_check;
CREATE POLICY field_check_admin ON public.field_stock_check FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');
DROP POLICY IF EXISTS otp_challenge_admin ON public.otp_challenge;
CREATE POLICY otp_challenge_admin ON public.otp_challenge FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');
DROP POLICY IF EXISTS otp_rate_admin ON public.otp_rate_limit;
CREATE POLICY otp_rate_admin ON public.otp_rate_limit FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');
DROP POLICY IF EXISTS service_req_admin ON public.service_request;
CREATE POLICY service_req_admin ON public.service_request FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');
DROP POLICY IF EXISTS deletion_req_admin ON public.deletion_request;
CREATE POLICY deletion_req_admin ON public.deletion_request FOR ALL USING (public.dy_role() = 'admin') WITH CHECK (public.dy_role() = 'admin');
