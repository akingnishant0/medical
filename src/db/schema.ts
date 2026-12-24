import {
  pgTable,
  uuid,
  text,
  numeric,
  boolean,
  integer,
  timestamp,
  date,
  jsonb,
  uniqueIndex,
  geometry,
} from "drizzle-orm/pg-core";

export const catalogItem = pgTable("catalog_item", {
  id: uuid("id").defaultRandom().primaryKey(),
  barcode: text("barcode").unique(),
  brand: text("brand").notNull().default(""),
  nameHi: text("name_hi").notNull(),
  nameEn: text("name_en").notNull(),
  category: text("category").notNull(),
  sizeValue: numeric("size_value", { precision: 10, scale: 2 }).notNull().default("1"),
  sizeUnit: text("size_unit").notNull(),
  mrp: numeric("mrp", { precision: 10, scale: 2 }),
  imageUrl: text("image_url"),
  imageSource: text("image_source"),
  imageLicense: text("image_license"),
  isLoose: boolean("is_loose").notNull().default(false),
  hsn: text("hsn"),
  gstRate: numeric("gst_rate", { precision: 5, scale: 2 }).notNull().default("0"),
  scheduleType: text("schedule_type").notNull().default("none"),
  itemKind: text("item_kind").notNull().default("retail"),
  aliases: text("aliases").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const shop = pgTable("shop", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  ownerName: text("owner_name").notNull(),
  phone: text("phone").notNull().unique(),
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  category: text("category").notNull().default("Kirana"),
  categoryId: text("category_id").notNull().default("other"),
  profile: jsonb("profile").notNull().default({}),
  liveStatus: jsonb("live_status").notNull().default({}),
  liveStatusUpdatedAt: timestamp("live_status_updated_at", { withTimezone: true }),
  address: text("address").notNull(),
  area: text("area").notNull(),
  pincode: text("pincode"),
  location: geometry("location", { type: "point", mode: "xy", srid: 4326 }).notNull(),
  openingHours: text("opening_hours").notNull().default("08:00-22:00"),
  homeDelivery: boolean("home_delivery").notNull().default(false),
  deliveryRadiusKm: numeric("delivery_radius_km", { precision: 5, scale: 2 }).notNull().default("0"),
  status: text("status").notNull().default("onboarding"),
  onboardingChecklist: jsonb("onboarding_checklist").notNull(),
  morningCheckinTime: text("morning_checkin_time").notNull().default("08:30"),
  lowStockThreshold: integer("low_stock_threshold").notNull().default(5),
  qrOnboardingShown: boolean("qr_onboarding_shown").notNull().default(false),
  customDomain: text("custom_domain").unique(),
  domainStatus: text("domain_status").notNull().default("none"),
  planStatus: text("plan_status").notNull().default("pending_verification"),
  verificationRejectionReason: text("verification_rejection_reason"),
  paidUntil: date("paid_until"),
  pharmacyType: text("pharmacy_type"),
  pharmacistName: text("pharmacist_name"),
  pharmacistRegNo: text("pharmacist_reg_no"),
  pharmacistPhotoPath: text("pharmacist_photo_path"),
  lastStockAuditAt: timestamp("last_stock_audit_at", { withTimezone: true }),
  gstin: text("gstin"),
  state: text("state").notNull().default("Uttar Pradesh"),
  invoicePrefix: text("invoice_prefix").notNull().default("DY"),
  consentAt: timestamp("consent_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const shopStock = pgTable(
  "shop_stock",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shop.id, { onDelete: "cascade" }),
    catalogItemId: uuid("catalog_item_id")
      .notNull()
      .references(() => catalogItem.id, { onDelete: "cascade" }),
    quantity: integer("quantity"), // null = in stock, count unknown
    price: numeric("price", { precision: 10, scale: 2 }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    source: text("source").notNull().default("voice"),
  },
  (t) => [uniqueIndex("shop_stock_shop_item_idx").on(t.shopId, t.catalogItemId)]
);

export const fastMovers = pgTable(
  "fast_movers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shop.id, { onDelete: "cascade" }),
    catalogItemId: uuid("catalog_item_id")
      .notNull()
      .references(() => catalogItem.id, { onDelete: "cascade" }),
    rank: integer("rank").notNull(),
  },
  (t) => [uniqueIndex("fast_movers_shop_item_idx").on(t.shopId, t.catalogItemId)]
);

export const bill = pgTable("bill", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  invoiceNo: text("invoice_no"),
  status: text("status").notNull().default("completed"),
  customerName: text("customer_name"),
  customerPhone: text("customer_phone"),
  customerState: text("customer_state"),
  subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
  cgstTotal: numeric("cgst_total", { precision: 12, scale: 2 }).notNull().default("0"),
  sgstTotal: numeric("sgst_total", { precision: 12, scale: 2 }).notNull().default("0"),
  igstTotal: numeric("igst_total", { precision: 12, scale: 2 }).notNull().default("0"),
  serviceCharge: numeric("service_charge", { precision: 12, scale: 2 }).notNull().default("0"),
  discountAmount: numeric("discount_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  splitGroupId: text("split_group_id"),
  isDayClosed: boolean("is_day_closed").notNull().default(false),
  cancelledBy: text("cancelled_by"),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  cancelReason: text("cancel_reason"),
  total: numeric("total", { precision: 12, scale: 2 }).notNull(),
  totalInWords: text("total_in_words"),
  payment: text("payment").notNull().default("cash"),
  returnedAt: timestamp("returned_at", { withTimezone: true }),
  returnReason: text("return_reason"),
  shareToken: text("share_token"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const billLine = pgTable("bill_line", {
  id: uuid("id").defaultRandom().primaryKey(),
  billId: uuid("bill_id")
    .notNull()
    .references(() => bill.id, { onDelete: "cascade" }),
  catalogItemId: uuid("catalog_item_id").references(() => catalogItem.id, {
    onDelete: "set null",
  }),
  batchId: uuid("batch_id"),
  batchNo: text("batch_no"),
  expiryDate: date("expiry_date"),
  hsn: text("hsn"),
  gstRate: numeric("gst_rate", { precision: 5, scale: 2 }).notNull().default("0"),
  cgst: numeric("cgst", { precision: 10, scale: 2 }).notNull().default("0"),
  sgst: numeric("sgst", { precision: 10, scale: 2 }).notNull().default("0"),
  igst: numeric("igst", { precision: 10, scale: 2 }).notNull().default("0"),
  purchaseRate: numeric("purchase_rate", { precision: 10, scale: 2 }),
  itemName: text("item_name").notNull(),
  quantity: numeric("quantity", { precision: 10, scale: 2 }).notNull(),
  unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull(),
  lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull(),
});

export const khataEntry = pgTable("khata_entry", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  customerName: text("customer_name").notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  direction: text("direction").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const wholesaler = pgTable("wholesaler", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  phone: text("phone").notNull().unique(),
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  area: text("area").notNull(),
  location: geometry("location", { type: "point", mode: "xy", srid: 4326 }).notNull(),
  categories: text("categories").array().notNull().default([]),
  minOrder: numeric("min_order", { precision: 12, scale: 2 }).notNull().default("0"),
  delivers: boolean("delivers").notNull().default(false),
  consentAt: timestamp("consent_at", { withTimezone: true }),
  drugLicense20b: text("drug_license_20b"),
  drugLicense21b: text("drug_license_21b"),
  drugLicenseValidTill: date("drug_license_valid_till"),
  gstin: text("gstin"),
  licenceHolderName: text("licence_holder_name"),
  pharmacistName: text("pharmacist_name"),
  pharmacistRegNo: text("pharmacist_reg_no"),
  address: text("address"),
  pincode: text("pincode"),
  vendorPhotoUrl: text("vendor_photo_url"),
  licencePhotoUrl: text("licence_photo_url"),
  complianceStatus: text("compliance_status").notNull().default("not_submitted"),
  complianceSubmittedAt: timestamp("compliance_submitted_at", { withTimezone: true }),
  complianceVerifiedAt: timestamp("compliance_verified_at", { withTimezone: true }),
  complianceRejectionReason: text("compliance_rejection_reason"),
  uiTheme: text("ui_theme"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const wholesaleRate = pgTable("wholesale_rate", {
  id: uuid("id").defaultRandom().primaryKey(),
  wholesalerId: uuid("wholesaler_id")
    .notNull()
    .references(() => wholesaler.id, { onDelete: "cascade" }),
  catalogItemId: uuid("catalog_item_id")
    .notNull()
    .references(() => catalogItem.id, { onDelete: "cascade" }),
  packSize: text("pack_size").notNull(),
  rate: numeric("rate", { precision: 12, scale: 2 }).notNull(),
  validOn: date("valid_on").notNull(),
  source: text("source").notNull().default("voice"),
  approved: boolean("approved").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const wholesaleOrder = pgTable("wholesale_order", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  wholesalerId: uuid("wholesaler_id")
    .notNull()
    .references(() => wholesaler.id, { onDelete: "cascade" }),
  lines: jsonb("lines").notNull(),
  total: numeric("total", { precision: 12, scale: 2 }).notNull(),
  status: text("status").notNull().default("sent"),
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const buyer = pgTable("buyer", {
  id: uuid("id").defaultRandom().primaryKey(),
  phone: text("phone").unique(),
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  name: text("name"),
  consentAt: timestamp("consent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const searchLog = pgTable("search_log", {
  id: uuid("id").defaultRandom().primaryKey(),
  buyerId: uuid("buyer_id").references(() => buyer.id, { onDelete: "set null" }),
  areaCell: text("area_cell").notNull(),
  rawList: text("raw_list").notNull(),
  parsedItems: jsonb("parsed_items").notNull(),
  results: jsonb("results").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const coupon = pgTable("coupon", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id").references(() => shop.id, { onDelete: "cascade" }),
  brand: text("brand"),
  title: text("title").notNull(),
  titleHi: text("title_hi"),
  discount: text("discount").notNull(),
  conditions: text("conditions").notNull().default(""),
  validTill: date("valid_till").notNull(),
  code: text("code").notNull().unique(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const couponClaim = pgTable("coupon_claim", {
  id: uuid("id").defaultRandom().primaryKey(),
  couponId: uuid("coupon_id")
    .notNull()
    .references(() => coupon.id, { onDelete: "cascade" }),
  buyerId: uuid("buyer_id").references(() => buyer.id, { onDelete: "set null" }),
  areaCell: text("area_cell"),
  claimedAt: timestamp("claimed_at", { withTimezone: true }).defaultNow().notNull(),
});

export const couponRedemption = pgTable("coupon_redemption", {
  id: uuid("id").defaultRandom().primaryKey(),
  couponId: uuid("coupon_id")
    .notNull()
    .references(() => coupon.id, { onDelete: "cascade" }),
  buyerId: uuid("buyer_id").references(() => buyer.id, { onDelete: "set null" }),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  redeemedAt: timestamp("redeemed_at", { withTimezone: true }).defaultNow().notNull(),
});

export const adSlot = pgTable("ad_slot", {
  id: uuid("id").defaultRandom().primaryKey(),
  placement: text("placement").notNull(),
  label: text("label").notNull(),
  active: boolean("active").notNull().default(true),
});

export const adCampaign = pgTable("ad_campaign", {
  id: uuid("id").defaultRandom().primaryKey(),
  adSlotId: uuid("ad_slot_id")
    .notNull()
    .references(() => adSlot.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  titleHi: text("title_hi"),
  body: text("body").notNull(),
  ctaLabel: text("cta_label").notNull().default("देखें"),
  ctaUrl: text("cta_url").notNull().default("#"),
  sponsorName: text("sponsor_name").notNull(),
  targetArea: text("target_area").notNull().default("all"),
  targetRadiusKm: numeric("target_radius_km", { precision: 6, scale: 2 }),
  targetCategory: text("target_category"),
  targetItemId: uuid("target_item_id").references(() => catalogItem.id, {
    onDelete: "set null",
  }),
  startAt: timestamp("start_at", { withTimezone: true }).notNull(),
  endAt: timestamp("end_at", { withTimezone: true }).notNull(),
  impressions: integer("impressions").notNull().default(0),
  clicks: integer("clicks").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const adminUser = pgTable("admin_user", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const adminAuditLog = pgTable("admin_audit_log", {
  id: uuid("id").defaultRandom().primaryKey(),
  adminId: text("admin_id").notNull(),
  action: text("action").notNull(),
  targetType: text("target_type").notNull(),
  targetId: text("target_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
});

export const assistantConfig = pgTable("assistant_config", {
  key: text("key").primaryKey(),
  personaPrompt: text("persona_prompt").notNull(),
  defaultCheckinTime: text("default_checkin_time").notNull().default("08:30"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const conversationState = pgTable("conversation_state", {
  phone: text("phone").primaryKey(),
  role: text("role").notNull(),
  entityId: uuid("entity_id"),
  step: text("step").notNull().default("idle"),
  pendingPayload: jsonb("pending_payload"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const whatsappMessage = pgTable("whatsapp_message", {
  id: uuid("id").defaultRandom().primaryKey(),
  phone: text("phone").notNull(),
  direction: text("direction").notNull(),
  messageType: text("message_type").notNull().default("text"),
  body: text("body").notNull(),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const fieldStockCheck = pgTable("field_stock_check", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  catalogItemId: uuid("catalog_item_id")
    .notNull()
    .references(() => catalogItem.id, { onDelete: "cascade" }),
  wasCorrect: boolean("was_correct").notNull(),
  checkedBy: text("checked_by").notNull(),
  checkedAt: timestamp("checked_at", { withTimezone: true }).defaultNow().notNull(),
});

export const editorialCard = pgTable("editorial_card", {
  id: uuid("id").defaultRandom().primaryKey(),
  kind: text("kind").notNull(),
  titleHi: text("title_hi").notNull(),
  titleEn: text("title_en").notNull(),
  bodyHi: text("body_hi").notNull(),
  bodyEn: text("body_en").notNull(),
  area: text("area").notNull().default("all"),
  ctaHref: text("cta_href"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const shopDocument = pgTable("shop_document", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  docType: text("doc_type").notNull(),
  title: text("title").notNull(),
  docNumber: text("doc_number").notNull(),
  issuingAuthority: text("issuing_authority").notNull().default(""),
  issuedOn: date("issued_on"),
  validTill: date("valid_till"),
  filePath: text("file_path"),
  mimeType: text("mime_type"),
  isPublic: boolean("is_public").notNull().default(false),
  status: text("status").notNull().default("submitted"),
  verifiedBy: text("verified_by"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const otpChallenge = pgTable(
  "otp_challenge",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    phone: text("phone").notNull(),
    role: text("role").notNull(),
    otpHash: text("otp_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("otp_challenge_phone_role_idx").on(t.phone, t.role)]
);

export const otpRateLimit = pgTable("otp_rate_limit", {
  bucketKey: text("bucket_key").primaryKey(),
  timestamps: timestamp("timestamps", { withTimezone: true }).array().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const paymentSubmission = pgTable("payment_submission", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  amountInr: integer("amount_inr").notNull().default(99),
  upiUtr: text("upi_utr").notNull().unique(),
  screenshotPath: text("screenshot_path"),
  status: text("status").notNull().default("submitted"),
  reviewedBy: text("reviewed_by"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const catalogSubmission = pgTable("catalog_submission", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  nameHi: text("name_hi").notNull(),
  nameEn: text("name_en").notNull(),
  brand: text("brand").notNull().default(""),
  category: text("category").notNull().default("General"),
  sizeValue: numeric("size_value", { precision: 10, scale: 2 }).notNull().default("1"),
  sizeUnit: text("size_unit").notNull().default("pcs"),
  mrp: numeric("mrp", { precision: 10, scale: 2 }),
  barcode: text("barcode"),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const serviceRequest = pgTable("service_request", {
  id: uuid("id").defaultRandom().primaryKey(),
  serviceId: text("service_id").notNull(),
  providerId: text("provider_id"),
  customerName: text("customer_name").notNull(),
  customerPhone: text("customer_phone").notNull(),
  district: text("district").notNull(),
  locality: text("locality").notNull(),
  preferredTime: text("preferred_time").notNull().default(""),
  notes: text("notes").notNull().default(""),
  status: text("status").notNull().default("requested"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const customerListOrder = pgTable("customer_list_order", {
  id: uuid("id").defaultRandom().primaryKey(),
  buyerId: uuid("buyer_id")
    .notNull()
    .references(() => buyer.id, { onDelete: "cascade" }),
  buyerName: text("buyer_name").notNull(),
  buyerPhone: text("buyer_phone").notNull(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  rawList: text("raw_list").notNull(),
  items: jsonb("items").notNull().default([]),
  fulfillment: text("fulfillment").notNull().default("pickup"),
  eta: text("eta").notNull().default(""),
  note: text("note").notNull().default(""),
  status: text("status").notNull().default("sent"),
  shopNote: text("shop_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const deletionRequest = pgTable("deletion_request", {
  id: uuid("id").defaultRandom().primaryKey(),
  userType: text("user_type").notNull(),
  identifier: text("identifier").notNull(),
  status: text("status").notNull().default("completed"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const stockBatch = pgTable(
  "stock_batch",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shop.id, { onDelete: "cascade" }),
    catalogItemId: uuid("catalog_item_id")
      .notNull()
      .references(() => catalogItem.id, { onDelete: "cascade" }),
    batchNo: text("batch_no").notNull(),
    expiryDate: date("expiry_date").notNull(),
    quantity: integer("quantity").notNull().default(0),
    purchaseRate: numeric("purchase_rate", { precision: 10, scale: 2 }).notNull().default("0"),
    mrp: numeric("mrp", { precision: 10, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("stock_batch_shop_item_batch_idx").on(t.shopId, t.catalogItemId, t.batchNo)]
);

export const stockMovement = pgTable("stock_movement", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  catalogItemId: uuid("catalog_item_id")
    .notNull()
    .references(() => catalogItem.id, { onDelete: "cascade" }),
  batchId: uuid("batch_id").references(() => stockBatch.id, { onDelete: "set null" }),
  change: integer("change").notNull(),
  reason: text("reason").notNull(),
  refId: text("ref_id"),
  overrideReason: text("override_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const purchaseInvoice = pgTable("purchase_invoice", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  supplierName: text("supplier_name").notNull(),
  invoiceNo: text("invoice_no").notNull(),
  invoiceDate: date("invoice_date").notNull(),
  lines: jsonb("lines").notNull().default([]),
  totalCost: numeric("total_cost", { precision: 12, scale: 2 }).notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const doctorClinic = pgTable("doctor_clinic", {
  id: uuid("id").defaultRandom().primaryKey(),
  doctorName: text("doctor_name").notNull(),
  qualification: text("qualification").notNull(),
  registrationNo: text("registration_no").notNull(),
  councilName: text("council_name").notNull(),
  clinicName: text("clinic_name").notNull().default(""),
  clinicAddress: text("clinic_address").notNull(),
  district: text("district").notNull(),
  state: text("state").notNull().default("Uttar Pradesh"),
  timings: text("timings").notNull().default("10:00-14:00, 17:00-20:00"),
  feesInr: integer("fees_inr"),
  establishmentRegNo: text("establishment_reg_no"),
  verificationStatus: text("verification_status").notNull().default("pending"),
  verifiedBy: text("verified_by"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const prescriptionUpload = pgTable("prescription_upload", {
  id: uuid("id").defaultRandom().primaryKey(),
  buyerId: uuid("buyer_id").references(() => buyer.id, { onDelete: "set null" }),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  patientName: text("patient_name").notNull(),
  consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
  filePath: text("file_path").notNull(),
  mimeType: text("mime_type").notNull().default("application/octet-stream"),
  pharmacyConfirmedAt: timestamp("pharmacy_confirmed_at", { withTimezone: true }),
  pharmacyConfirmedBy: text("pharmacy_confirmed_by"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const prescriptionAccessLog = pgTable("prescription_access_log", {
  id: uuid("id").defaultRandom().primaryKey(),
  prescriptionId: uuid("prescription_id")
    .notNull()
    .references(() => prescriptionUpload.id, { onDelete: "cascade" }),
  viewerRole: text("viewer_role").notNull(),
  viewerId: text("viewer_id").notNull(),
  action: text("action").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const scheduleH1Register = pgTable("schedule_h1_register", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  billId: uuid("bill_id")
    .notNull()
    .references(() => bill.id, { onDelete: "cascade" }),
  catalogItemId: uuid("catalog_item_id").references(() => catalogItem.id, { onDelete: "set null" }),
  medicineName: text("medicine_name").notNull(),
  patientName: text("patient_name").notNull(),
  doctorName: text("doctor_name").notNull(),
  doctorRegNo: text("doctor_reg_no").notNull(),
  quantity: numeric("quantity", { precision: 10, scale: 2 }).notNull(),
  dispensedOn: timestamp("dispensed_on", { withTimezone: true }).defaultNow().notNull(),
  retainUntil: timestamp("retain_until", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const shopInquiry = pgTable("shop_inquiry", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  contactName: text("contact_name").notNull(),
  contactPhone: text("contact_phone").notNull(),
  preferredTime: text("preferred_time"),
  note: text("note"),
  status: text("status").notNull().default("new"),
  stage: text("stage").notNull().default("new"),
  source: text("source").notNull().default("page"),
  interest: text("interest"),
  nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
  assignedTo: text("assigned_to"),
  lastContactedAt: timestamp("last_contacted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
});

export const inquiryActivity = pgTable("inquiry_activity", {
  id: uuid("id").defaultRandom().primaryKey(),
  inquiryId: uuid("inquiry_id")
    .notNull()
    .references(() => shopInquiry.id, { onDelete: "cascade" }),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  note: text("note"),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const shopBooking = pgTable("shop_booking", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  mode: text("mode").notNull(),
  resourceId: text("resource_id"),
  resourceNameSnapshot: text("resource_name_snapshot"),
  items: jsonb("items").notNull().default([]),
  bookingDate: date("booking_date"),
  slotStart: text("slot_start"),
  windowLabel: text("window_label"),
  contactName: text("contact_name").notNull(),
  contactPhone: text("contact_phone").notNull(),
  bookedFor: text("booked_for"),
  locality: text("locality"),
  landmark: text("landmark"),
  status: text("status").notNull().default("requested"),
  proposedDate: date("proposed_date"),
  proposedSlot: text("proposed_slot"),
  proposedWindow: text("proposed_window"),
  shopNote: text("shop_note"),
  consentVersion: text("consent_version").notNull(),
  consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
  statusTokenHash: text("status_token_hash").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  purgeAfter: date("purge_after").notNull(),
});

export const shopReview = pgTable("shop_review", {
  id: uuid("id").defaultRandom().primaryKey(),
  bookingId: uuid("booking_id")
    .notNull()
    .unique()
    .references(() => shopBooking.id, { onDelete: "cascade" }),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
  comment: text("comment"),
  hidden: boolean("hidden").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const shopAppointment = pgTable("shop_appointment", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  doctorId: text("doctor_id").notNull(),
  doctorNameSnapshot: text("doctor_name_snapshot"),
  department: text("department"),
  apptDate: date("appt_date").notNull(),
  slotStart: text("slot_start").notNull(),
  slotMinutes: integer("slot_minutes").notNull(),
  contactName: text("contact_name").notNull(),
  contactPhone: text("contact_phone").notNull(),
  bookedFor: text("booked_for"),
  status: text("status").notNull().default("requested"),
  proposedDate: date("proposed_date"),
  proposedSlot: text("proposed_slot"),
  hospitalNote: text("hospital_note"),
  consentVersion: text("consent_version").notNull(),
  consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
  statusTokenHash: text("status_token_hash").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  purgeAfter: date("purge_after").notNull(),
});

export const shopPlan = pgTable("shop_plan", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id")
    .notNull()
    .references(() => shop.id, { onDelete: "cascade" }),
  planId: text("plan_id").notNull(),
  period: text("period").notNull().default("monthly"),
  amountInr: integer("amount_inr").notNull(),
  status: text("status").notNull().default("pending_payment"),
  utr: text("utr"),
  paidUntil: timestamp("paid_until", { withTimezone: true }),
  verifiedBy: text("verified_by"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  adminReason: text("admin_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Admin controls (20261221000800_admin_controls.sql)
export const planOverride = pgTable(
  "plan_override",
  {
    categoryId: text("category_id").notNull(),
    planId: text("plan_id").notNull(),
    monthlyInr: integer("monthly_inr"),
    yearlyInr: integer("yearly_inr"),
    active: boolean("active").notNull().default(true),
    modules: jsonb("modules").$type<string[] | null>(),
    updatedBy: text("updated_by").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("plan_override_cat_plan_idx").on(t.categoryId, t.planId)]
);

export const shopModuleState = pgTable(
  "shop_module_state",
  {
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shop.id, { onDelete: "cascade" }),
    moduleId: text("module_id").notNull(),
    enabled: boolean("enabled").notNull(),
    setBy: text("set_by").notNull(),
    reason: text("reason"),
    changedBy: text("changed_by").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("shop_module_state_shop_module_idx").on(t.shopId, t.moduleId)]
);

export const shopApiKey = pgTable("shop_api_key", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id").notNull().references(() => shop.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  prefix: text("prefix").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  scopes: text("scopes").array().notNull().default([]),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

export const shopWebhook = pgTable("shop_webhook", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id").notNull().references(() => shop.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  events: text("events").array().notNull().default([]),
  secretEnc: text("secret_enc").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const webhookDelivery = pgTable("webhook_delivery", {
  id: uuid("id").defaultRandom().primaryKey(),
  webhookId: uuid("webhook_id").notNull().references(() => shopWebhook.id, { onDelete: "cascade" }),
  event: text("event").notNull(),
  statusCode: integer("status_code"),
  attempt: integer("attempt").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const shopWhatsapp = pgTable("shop_whatsapp", {
  shopId: uuid("shop_id").primaryKey().references(() => shop.id, { onDelete: "cascade" }),
  phoneNumberId: text("phone_number_id").notNull(),
  wabaId: text("waba_id").notNull(),
  tokenEnc: text("token_enc").notNull(),
  status: text("status").notNull().default("connected"),
  connectedAt: timestamp("connected_at", { withTimezone: true }).defaultNow().notNull(),
});

export const messageOptin = pgTable("message_optin", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopId: uuid("shop_id").notNull().references(() => shop.id, { onDelete: "cascade" }),
  phoneHash: text("phone_hash").notNull(),
  bookingId: uuid("booking_id").references(() => shopBooking.id, { onDelete: "set null" }),
  optedInAt: timestamp("opted_in_at", { withTimezone: true }).defaultNow().notNull(),
  optedOutAt: timestamp("opted_out_at", { withTimezone: true }),
});
