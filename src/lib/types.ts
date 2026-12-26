import type { ShopPlanStatus, PharmacyType, FssaiType } from "./compliance";

export type SizeUnit = "g" | "kg" | "ml" | "l" | "pcs";
export type StockSource = "voice" | "bill" | "admin";
export type PaymentMethod = "cash" | "upi" | "card" | "khata";
export type KhataDirection = "debit" | "credit";
export type RateSource = "voice" | "photo" | "admin";
export type OrderStatus = "sent" | "accepted" | "rejected" | "delivered";
export type ShopStatus = "onboarding" | "active" | "paused" | "deleted" | "unclaimed";
export type AdminRole = "admin" | "ops" | "field_agent" | "owner" | "reviewer";
export type AdPlacement = "home_banner" | "search_results" | "assistant_tip" | "shop_banner";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface CatalogItem {
  id: string;
  barcode: string | null;
  brand: string;
  nameHi: string;
  nameEn: string;
  category: string;
  sizeValue: number;
  sizeUnit: SizeUnit;
  mrp: number | null;
  imageUrl: string | null;
  imageSource?: string | null;
  imageLicense?: string | null;
  isLoose: boolean;
  hsn?: string | null;
  gstRate?: number;
  scheduleType?: "none" | "H" | "H1" | "X";
  itemKind?: "retail" | "raw_material";
  aliases: string[];
  createdAt: string;
  updatedAt: string;
}

export interface OnboardingChecklist {
  created: boolean;
  consent: boolean;
  fastMovers: boolean;
  firstStockUpdate: boolean;
  qrPrinted: boolean;
}

export interface HospitalMedicinePrice {
  manufacturer: string;
  brandName: string;
  genericName: string;
  ptr: number; // Purchase rate to retailer
  mrp: number; // Selling price / PTC
  inStock: boolean;
}

export interface Shop {
  id: string;
  slug?: string;
  shortId?: string;
  name: string;
  nameHi?: string | null;
  ownerName: string;
  phone: string;
  source?: "manual" | "osm";
  osmType?: string | null;
  osmId?: number | null;
  district?: string | null;
  website?: string | null;
  email?: string | null;
  passwordHash?: string | null;
  passwordChangedAt?: string | null;
  mustChangePassword?: boolean;
  category: string;
  categoryId?: string;
  profile?: Record<string, unknown>;
  liveStatus?: Record<string, unknown>;
  liveStatusUpdatedAt?: string | null;
  listingGroup?: "shopping" | "places"; // stock applies only to "shopping"
  address: string;
  area: string;
  pincode: string | null;
  location: GeoPoint;
  openingHours: string;
  homeDelivery: boolean;
  deliveryRadiusKm: number;
  status: ShopStatus;
  planStatus?: ShopPlanStatus;
  verificationRejectionReason?: string | null;
  paidUntil?: string | null;
  sellsFood?: boolean;
  onboardingChecklist: OnboardingChecklist;
  morningCheckinTime: string;
  lowStockThreshold?: number;
  customDomain?: string | null;
  domainStatus?: "none" | "pending_dns" | "verified";
  domainVerifiedAt?: string | null;
  pharmacyType?: PharmacyType | null;
  licenceHolderName?: string | null;
  pharmacistName?: string | null;
  pharmacistRegNo?: string | null;
  pharmacistPhotoPath?: string | null;
  hospitalPriceList?: HospitalMedicinePrice[];
  qrOnboardingShown?: boolean;
  gstin?: string | null;
  state?: string;
  invoicePrefix?: string;
  consentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ShopDocument {
  id: string;
  shopId: string;
  docType: string;
  fssaiType?: FssaiType | null;
  title: string;
  docNumber: string;
  issuingAuthority: string;
  issuedOn: string | null;
  validTill: string | null;
  filePath: string | null;
  mimeType: string | null;
  isPublic: boolean;
  verifiedAt: string | null;
  verifiedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OtpChallenge {
  id: string;
  phone: string;
  role: "shopkeeper" | "wholesaler" | "buyer";
  otpHash: string;
  expiresAt: string;
  attempts: number;
  lockedUntil: string | null;
  createdAt: string;
}

export interface PaymentSubmission {
  id: string;
  shopId: string;
  amount: number;
  utr: string; // 12-digit unique transaction ID
  screenshotPath: string | null;
  screenshotMimeType: string | null;
  status: "pending" | "approved" | "rejected";
  rejectionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface CatalogSubmission {
  id: string;
  shopId: string;
  nameHi: string;
  nameEn: string;
  brand: string;
  category: string;
  sizeValue: number;
  sizeUnit: SizeUnit;
  mrp: number | null;
  barcode: string | null;
  status: "pending" | "approved" | "rejected";
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface ShopStock {
  id: string;
  shopId: string;
  catalogItemId: string;
  quantity: number | null; // null = in stock, count unknown; 0 = out of stock
  price: number | null;
  updatedAt: string;
  source: StockSource;
}

export interface FastMover {
  id: string;
  shopId: string;
  catalogItemId: string;
  rank: number;
}

export interface BillLine {
  catalogItemId: string | null;
  itemName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  batchId?: string | null;
  batchNo?: string | null;
  expiryDate?: string | null;
  hsn?: string | null;
  gstRate?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  purchaseRate?: number | null;
}

export interface Bill {
  id: string;
  shopId: string;
  invoiceNo?: string;
  status?: "completed" | "returned" | "cancelled";
  customerName: string | null;
  customerPhone: string | null;
  customerState?: string | null;
  lines: BillLine[];
  subtotal?: number;
  cgstTotal?: number;
  sgstTotal?: number;
  igstTotal?: number;
  serviceCharge?: number;
  discountAmount?: number;
  splitGroupId?: string | null;
  isDayClosed?: boolean;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  total: number;
  totalInWords?: string;
  payment: PaymentMethod;
  returnedAt?: string | null;
  returnReason?: string | null;
  shareToken?: string;
  createdAt: string;
}

export interface StockBatch {
  id: string;
  shopId: string;
  catalogItemId: string;
  batchNo: string;
  expiryDate: string; // YYYY-MM-DD
  quantity: number;
  purchaseRate: number;
  mrp: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  shopId: string;
  catalogItemId: string;
  batchId: string | null;
  change: number;
  reason: "bill" | "return" | "purchase" | "import" | "manual";
  refId: string | null;
  overrideReason?: string | null;
  createdAt: string;
}

/** Where a weekly / one-time stock update came from (Marg, Busy, Tally export, Excel, CSV or typed by hand). */
export type StockImportSource = "marg" | "busy" | "tally" | "excel" | "csv" | "manual";

/** One stock update by a shop: the latest row gives the shop's "stock last updated" date. */
export interface StockImportLog {
  id: string;
  shopId: string;
  source: StockImportSource;
  fileName: string | null;
  rowsTotal: number;
  rowsUpdated: number;
  rowsUnmatched: number;
  rowsWithIssues: number;
  createdAt: string;
}

/**
 * A shop's own stock-file layout, saved after the shop confirms the columns once:
 * the next upload uses it without asking, and stock export comes out in the same layout.
 */
export interface StockImportProfile {
  id: string;
  shopId: string;
  /** The file's column headers, in the shop's own order and spelling. */
  headers: string[];
  /** Which of those headers holds the medicine name, quantity, MRP, batch, expiry... */
  mapping: Record<string, string | undefined>;
  /** How the shop writes expiry, e.g. "MM/YY", "MM/YYYY", "DD/MM/YYYY", "MMM-YY", "YYYY-MM-DD". */
  expiryFormat: string | null;
  source: StockImportSource;
  confirmedAt: string;
  updatedAt: string;
}

export interface PurchaseInvoiceLine {
  catalogItemId: string;
  itemName: string;
  batchNo: string;
  expiryDate: string;
  quantity: number;
  purchaseRate: number;
  mrp: number | null;
}

export interface PurchaseInvoice {
  id: string;
  shopId: string;
  supplierName: string;
  invoiceNo: string;
  invoiceDate: string;
  lines: PurchaseInvoiceLine[];
  totalCost: number;
  createdAt: string;
}

export interface DoctorClinic {
  id: string;
  doctorName: string;
  qualification: string;
  registrationNo: string;
  councilName: string;
  clinicName: string;
  clinicAddress: string;
  district: string;
  state: string;
  timings: string;
  feesInr: number | null;
  establishmentRegNo: string | null;
  verificationStatus: "pending" | "verified" | "rejected";
  verifiedBy: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface PrescriptionUpload {
  id: string;
  buyerId: string | null;
  shopId: string;
  patientName: string;
  consentAt: string;
  filePath: string;
  mimeType: string;
  pharmacyConfirmedAt: string | null;
  pharmacyConfirmedBy: string | null;
  expiresAt: string;
  deletedAt: string | null;
  createdAt: string;
}

export interface PrescriptionAccessLog {
  id: string;
  prescriptionId: string;
  viewerRole: "buyer" | "shopkeeper" | "admin";
  viewerId: string;
  action: "view" | "confirm" | "download" | "delete";
  createdAt: string;
}

export interface ScheduleH1Entry {
  id: string;
  shopId: string;
  billId: string;
  catalogItemId: string | null;
  medicineName: string;
  patientName: string;
  doctorName: string;
  doctorRegNo: string;
  quantity: number;
  dispensedOn: string;
  retainUntil: string;
  createdAt: string;
}

export interface KhataEntry {
  id: string;
  shopId: string;
  customerName: string;
  amount: number;
  direction: KhataDirection;
  note: string | null;
  createdAt: string;
}

export interface Wholesaler {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  passwordHash?: string | null;
  passwordChangedAt?: string | null;
  mustChangePassword?: boolean;
  area: string;
  location: GeoPoint;
  categories: string[];
  minOrder: number;
  delivers: boolean;
  consentAt: string | null;
  createdAt: string;
  deletedAt?: string | null;
  /** Drug licence, GSTIN and photos. Shown publicly only after an admin verifies them. */
  compliance?: WholesalerCompliance;
  /** Public page template id (see src/lib/shop-themes.ts). Null = default. */
  uiTheme?: string | null;
}

export type WholesalerComplianceStatus = "not_submitted" | "submitted" | "verified" | "rejected";

export interface WholesalerCompliance {
  drugLicense20b: string | null;
  drugLicense21b: string | null;
  drugLicenseValidTill: string | null; // YYYY-MM-DD
  gstin: string | null;
  licenceHolderName: string | null;
  pharmacistName: string | null;
  pharmacistRegNo: string | null;
  address: string | null;
  pincode: string | null;
  /** Private-storage keys (not public URLs); served through /api/wholesaler/photo. */
  vendorPhotoPath: string | null;
  licencePhotoPath: string | null;
  status: WholesalerComplianceStatus;
  submittedAt: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
}

export interface WholesaleRate {
  id: string;
  wholesalerId: string;
  catalogItemId: string;
  packSize: string;
  rate: number;
  validOn: string; // YYYY-MM-DD
  source: RateSource;
  approved: boolean;
  createdAt: string;
}

export interface WholesaleOrderLine {
  catalogItemId: string;
  itemName: string;
  packSize: string;
  quantity: number;
  rate: number;
}

export interface WholesaleOrder {
  id: string;
  shopId: string;
  wholesalerId: string;
  lines: WholesaleOrderLine[];
  total: number;
  status: OrderStatus;
  rejectionReason?: string | null;
  orderMode?: "single" | "split" | "direct";
  orderGroupId?: string | null;
  createdAt: string;
}

export interface Buyer {
  id: string;
  phone: string | null;
  email?: string | null;
  passwordHash?: string | null;
  passwordChangedAt?: string | null;
  mustChangePassword?: boolean;
  name?: string | null;
  consentAt: string | null;
  createdAt: string;
}

export type CustomerListStatus =
  | "sent"
  | "accepted"
  | "packing"
  | "ready"
  | "completed"
  | "rejected";

export interface CustomerListOrder {
  id: string;
  buyerId: string;
  buyerName: string;
  buyerPhone: string;
  shopId: string;
  rawList: string;
  items: Array<{ label: string; quantity?: number | null; unit?: string | null }>;
  fulfillment: "pickup" | "delivery";
  eta: string;
  note: string;
  status: CustomerListStatus;
  shopNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SearchLog {
  id: string;
  buyerId: string | null;
  areaCell: string; // coarse area / grid cell only
  rawList: string;
  parsedItems: ParsedShoppingItem[];
  results: {
    singleShopId: string | null;
    comboShopIds: string[];
    matchedCount: number;
    totalCount: number;
  };
  createdAt: string;
}

export interface Coupon {
  id: string;
  shopId: string | null;
  brand: string | null;
  title: string;
  titleHi: string | null;
  discount: string;
  conditions: string;
  validTill: string;
  code: string;
  active: boolean;
  createdAt: string;
}

export interface CouponClaim {
  id: string;
  couponId: string;
  buyerId: string | null;
  areaCell: string;
  claimedAt: string;
}

export interface CouponRedemption {
  id: string;
  couponId: string;
  buyerId: string | null;
  shopId: string;
  redeemedAt: string;
}

export interface AdSlot {
  id: string;
  placement: AdPlacement;
  label: string;
  active: boolean;
}

export interface AdCampaign {
  id: string;
  adSlotId: string;
  placement: AdPlacement;
  title: string;
  titleHi: string | null;
  body: string;
  imageUrl?: string | null;
  ctaLabel: string;
  ctaUrl: string;
  sponsorName: string;
  targetArea: string;
  targetRadiusKm: number | null;
  targetCategory: string | null;
  targetItemId: string | null;
  startAt: string;
  endAt: string;
  impressions: number;
  clicks: number;
  active: boolean;
  createdAt: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  passwordHash: string;
  createdAt: string;
}

export interface AssistantConfig {
  key: string;
  personaPrompt: string;
  defaultCheckinTime: string;
  updatedAt: string;
}

export interface ConversationState {
  phone: string;
  role: "shopkeeper" | "wholesaler" | "buyer" | "unknown";
  entityId: string | null;
  step:
    | "idle"
    | "awaiting_consent"
    | "awaiting_fast_movers"
    | "awaiting_disambiguation"
    | "awaiting_rate_disambiguation"
    | "awaiting_wholesale_order_confirm"
    | "awaiting_rate_confirm"
    | "awaiting_delete_confirm";
  pendingPayload: Record<string, unknown> | null;
  updatedAt: string;
}

export interface WhatsappMessage {
  id: string;
  phone: string;
  direction: "inbound" | "outbound";
  messageType: "text" | "audio" | "image" | "interactive";
  body: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface FieldStockCheck {
  id: string;
  shopId: string;
  catalogItemId: string;
  wasCorrect: boolean;
  checkedBy: string;
  checkedAt: string;
}

export interface EditorialCard {
  id: string;
  kind: "new_shop" | "offer" | "festival_guide" | "tip";
  titleHi: string;
  titleEn: string;
  bodyHi: string;
  bodyEn: string;
  area: string;
  ctaHref: string | null;
  active: boolean;
  createdAt: string;
}

export interface ParsedShoppingItem {
  raw: string;
  catalogItemId: string | null;
  nameHi: string;
  nameEn: string;
  quantity: number;
  unit: string | null;
  packSize: string | null;
  priceHint: number | null;
  confidence: number;
  candidates?: Array<{ catalogItemId: string; label: string }>;
}

export interface DeletionRequest {
  id: string;
  userType: "buyer" | "shopkeeper" | "wholesaler";
  identifier: string;
  status: "completed";
  createdAt: string;
}

export interface ServiceRequestRecord {
  id: string;
  serviceId: string;
  providerId: string | null;
  customerName: string;
  customerPhone: string;
  district: string;
  locality: string;
  preferredTime: string;
  notes: string;
  status: "requested" | "assigned" | "completed" | "cancelled";
  createdAt: string;
}

export interface AdminAuditLogEntry {
  id: string;
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  createdAt: string;
  meta: Record<string, unknown>;
}

export interface DatabaseState {
  catalogItems: CatalogItem[];
  shops: Shop[];
  shopStock: ShopStock[];
  fastMovers: FastMover[];
  bills: Bill[];
  khataEntries: KhataEntry[];
  wholesalers: Wholesaler[];
  wholesaleRates: WholesaleRate[];
  wholesaleOrders: WholesaleOrder[];
  buyers: Buyer[];
  searchLogs: SearchLog[];
  coupons: Coupon[];
  couponClaims: CouponClaim[];
  couponRedemptions: CouponRedemption[];
  adSlots: AdSlot[];
  adCampaigns: AdCampaign[];
  adminUsers: AdminUser[];
  assistantConfig: AssistantConfig;
  conversationStates: ConversationState[];
  whatsappMessages: WhatsappMessage[];
  fieldStockChecks: FieldStockCheck[];
  editorialCards: EditorialCard[];
  deletionRequests: DeletionRequest[];
  shopDocuments?: ShopDocument[];
  otpChallenges?: OtpChallenge[];
  paymentSubmissions?: PaymentSubmission[];
  catalogSubmissions?: CatalogSubmission[];
  serviceRequests?: ServiceRequestRecord[];
  otpRateLimits?: Record<string, number[]>;
  customerListOrders?: CustomerListOrder[];
  adminAuditLogs?: AdminAuditLogEntry[];
  stockBatches?: StockBatch[];
  stockMovements?: StockMovement[];
  purchaseInvoices?: PurchaseInvoice[];
  doctorClinics?: DoctorClinic[];
  prescriptionUploads?: PrescriptionUpload[];
  prescriptionAccessLogs?: PrescriptionAccessLog[];
  scheduleH1Register?: ScheduleH1Entry[];
  stockImportLogs?: StockImportLog[];
  stockImportProfiles?: StockImportProfile[];
  shopInquiries?: ShopInquiry[];
  inquiryActivities?: InquiryActivityRecord[];
  shopBookings?: ShopBooking[];
  shopReviews?: ShopReview[];
  shopAppointments?: ShopAppointment[];
  shopPlans?: ShopPlanRecord[];
  shopApiKeys?: ShopApiKeyRecord[];
  shopWebhooks?: ShopWebhookRecord[];
  webhookDeliveries?: WebhookDeliveryRecord[];
  shopWhatsappConfigs?: ShopWhatsappRecord[];
  messageOptins?: MessageOptinRecord[];
  planOverrides?: PlanOverrideRecord[];
  shopModuleStates?: ShopModuleStateRecord[];
}

export type ShopAppointmentStatus =
  | "requested"
  | "confirmed"
  | "rescheduled"
  | "cancelled_by_hospital"
  | "cancelled_by_patient"
  | "visited"
  | "no_show";

export interface ShopAppointment {
  id: string;
  shopId: string;
  doctorId: string;
  doctorNameSnapshot?: string | null;
  department?: string | null;
  apptDate: string;
  slotStart: string;
  slotMinutes: number;
  contactName: string;
  contactPhone: string;
  bookedFor?: "self" | "family" | null;
  status: ShopAppointmentStatus;
  proposedDate?: string | null;
  proposedSlot?: string | null;
  hospitalNote?: string | null;
  consentVersion: string;
  consentAt: string;
  statusTokenHash: string;
  createdAt: string;
  updatedAt: string;
  purgeAfter: string;
}

export type ShopBookingKind =
  | "appointment"
  | "service_visit"
  | "salon_slot"
  | "trial"
  | "demo_class"
  | "table"
  | "sample_collection"
  | "quote"
  | "site_visit";

export type ShopBookingMode = "slot" | "window" | "none";

export type ShopBookingStatus =
  | "requested"
  | "confirmed"
  | "rescheduled"
  | "cancelled_by_shop"
  | "cancelled_by_customer"
  | "completed"
  | "no_show";

export interface ShopBookingItem {
  id: string;
  name: string;
  price?: number | null;
}

export interface ShopBooking {
  id: string;
  shopId: string;
  kind: ShopBookingKind;
  mode: ShopBookingMode;
  resourceId?: string | null;
  resourceNameSnapshot?: string | null;
  items: ShopBookingItem[];
  bookingDate?: string | null;
  slotStart?: string | null;
  windowLabel?: string | null;
  contactName: string;
  contactPhone: string;
  bookedFor?: "self" | "family" | null;
  locality?: string | null;
  landmark?: string | null;
  status: ShopBookingStatus;
  proposedDate?: string | null;
  proposedSlot?: string | null;
  proposedWindow?: string | null;
  shopNote?: string | null;
  consentVersion: string;
  consentAt: string;
  statusTokenHash: string;
  createdAt: string;
  updatedAt: string;
  purgeAfter: string;
}

export interface ShopReview {
  id: string;
  bookingId: string;
  shopId: string;
  rating: number;
  comment?: string | null;
  hidden: boolean;
  createdAt: string;
}

export type ShopInquiryKind = "callback" | "appointment" | "admission" | "membership" | "booking" | "general";
export type ShopInquiryStatus = "new" | "contacted" | "closed";
export type InquiryStage =
  | "new"
  | "contacted"
  | "counselling"
  | "visit_booked"
  | "applied"
  | "admitted"
  | "closed_lost";
export type InquirySource = "page" | "qr" | "walk_in" | "phone" | "referral" | "other";

export interface ShopInquiry {
  id: string;
  shopId: string;
  kind: ShopInquiryKind;
  contactName: string;
  contactPhone: string;
  preferredTime?: string | null;
  note?: string | null;
  status: ShopInquiryStatus;
  stage?: InquiryStage;
  source?: InquirySource;
  interest?: string | null;
  nextFollowUpAt?: string | null;
  assignedTo?: string | null;
  lastContactedAt?: string | null;
  createdAt: string;
  closedAt?: string | null;
}

export interface InquiryActivityRecord {
  id: string;
  inquiryId: string;
  shopId: string;
  type: "call" | "whatsapp" | "visit" | "note";
  note?: string | null;
  createdBy?: string | null;
  createdAt: string;
}

export type ShopPlanRecordStatus =
  | "pending_payment"
  | "payment_submitted"
  | "active"
  | "expired"
  | "rejected"
  | "suspended";

export interface ShopPlanRecord {
  id: string;
  shopId: string;
  planId: string;
  period: "monthly" | "yearly";
  amountInr: number;
  status: ShopPlanRecordStatus;
  utr?: string | null;
  paidUntil?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  /** Reason given by an admin when rejecting a UTR or suspending a plan. */
  adminReason?: string | null;
  createdAt: string;
}

/** Admin price/module override on top of the defaults in src/config/plans.ts. */
export interface PlanOverrideRecord {
  categoryId: string;
  planId: string;
  monthlyInr: number | null;
  yearlyInr: number | null;
  active: boolean;
  modules: string[] | null;
  updatedBy: string;
  updatedAt: string;
}

/** Per-shop module switch, set by the shop owner or by an admin. */
export interface ShopModuleStateRecord {
  shopId: string;
  moduleId: string;
  enabled: boolean;
  setBy: "shop" | "admin";
  reason?: string | null;
  changedBy: string;
  changedAt: string;
}

export type ApiKeyScope =
  | "leads:write"
  | "leads:read"
  | "bookings:read"
  | "menu:read"
  | "stock:read"
  | "stock:write"
  | "billing:read";

export interface ShopApiKeyRecord {
  id: string;
  shopId: string;
  name: string;
  prefix: string;
  keyHash: string;
  scopes: ApiKeyScope[];
  createdBy?: string | null;
  createdAt: string;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
}

export type WebhookEventType =
  | "lead.created"
  | "booking.created"
  | "booking.updated"
  | "order.billed";

export interface ShopWebhookRecord {
  id: string;
  shopId: string;
  url: string;
  events: WebhookEventType[];
  secretEnc: string;
  active: boolean;
  createdAt: string;
}

export interface WebhookDeliveryRecord {
  id: string;
  webhookId: string;
  event: WebhookEventType;
  statusCode: number | null;
  attempt: number;
  createdAt: string;
}

export interface ShopWhatsappRecord {
  shopId: string;
  phoneNumberId: string;
  wabaId: string;
  tokenEnc: string;
  status: string;
  connectedAt: string;
}

export interface MessageOptinRecord {
  id: string;
  shopId: string;
  phoneHash: string;
  bookingId?: string | null;
  optedInAt: string;
  optedOutAt?: string | null;
}
