import { z } from "zod";
import type { ShopUiTheme } from "@/lib/shop-themes";
import type { FeatureFlagKey } from "@/lib/features";
import type { ShopBookingKind, ShopBookingMode } from "@/lib/types";

export type CategoryId =
  | "medical"
  | "health"
  | "ambulance"
  | "other";

export type CategoryGroup =
  | "shop"
  | "health"
  | "emergency"
  | "education"
  | "religious"
  | "fitness"
  | "food"
  | "fuel"
  | "service"
  | "property"
  | "other";

export type WidgetId =
  | "kirana_lists"
  | "low_stock"
  | "expiry_alerts"
  | "ambulance_fleet_switch"
  | "health_emergency_beds"
  | "health_opd_today"
  | "inquiries_summary"
  | "quick_timings";

export type ModuleId =
  | "aaj"
  | "assistant"
  | "appointments"
  | "bookings"
  | "inquiries"
  | "profile"
  | "timings"
  | "gallery"
  | "documents"
  | "qr_page"
  | "plan"
  | "settings"
  | "stock"
  | "add_items"
  | "billing"
  | "customer_lists"
  | "orders"
  | "wholesalers"
  | "rate_card"
  | "opd_doctors"
  | "facilities_beds"
  | "emergency"
  | "fleet"
  | "notices"
  | "shop_api"
  | "whatsapp_api"
  | "module_hub";

export type PublicSectionId =
  | "emergency_108_banner"
  | "offers"
  | "items"
  | "delivery"
  | "timings"
  | "map"
  | "licences"
  | "doctors_opd"
  | "departments"
  | "facilities"
  | "empanelments"
  | "beds"
  | "vehicles"
  | "coverage"
  | "rates"
  | "notices"
  | "gallery"
  | "about"
  | "services"
  | "contact";

export type PublicCtaType = "call" | "whatsapp" | "directions" | "inquiry" | "menu";

export interface CategoryAccent {
  gradientFrom: string;
  gradientTo: string;
  text: string;
  soft: string;
  cssVars: Record<string, string>;
}

export interface CategoryQuickAction {
  id: string;
  labelHi: string;
  moduleId?: ModuleId;
  action?: string;
}

export interface CategoryBookingSpec {
  kind: ShopBookingKind;
  mode: ShopBookingMode;
  resourceLabelHi: "डॉक्टर" | "स्टाइलिस्ट" | "ट्रेनर" | "टेबल" | null;
  needsLocality: boolean;
  showItems: boolean;
  flag: FeatureFlagKey;
  extraGates?: Array<"establishment_verified" | "lab_reg_verified">;
  dashboardLabelHi: string;
}

export interface CategoryListingCardSpec {
  fields: string[];
  badgeField?: string;
}

export interface CategoryConfig {
  id: CategoryId;
  labelHi: string;
  labelEn: string;
  emoji: string;
  group: CategoryGroup;
  defaultTheme: ShopUiTheme;
  /** Lowercase aliases for resolveCategoryId(). Must be unique across categories. */
  aliases: string[];
  accent: CategoryAccent;
  dashboard: {
    titleHi: string;
    homeWidgets: WidgetId[];
    /** Order = nav order; first 2 go into the mobile bottom nav after 'aaj'. */
    modules: ModuleId[];
    quickActions: CategoryQuickAction[];
    assistantPromptsHi: string[];
  };
  publicPage: {
    primaryCta: PublicCtaType;
    secondaryCtas: PublicCtaType[];
    sections: PublicSectionId[];
    emergencyBanner?: boolean;
    noTracking?: boolean;
  };
  /** Required field keys shown in the /vendor signup step 2. */
  requiredOnboardingFields: string[];
  inquiryKind?: "callback" | "appointment" | "admission" | "membership" | "booking" | "general";
  bookingSpec?: CategoryBookingSpec;
  listingCard?: CategoryListingCardSpec;
  profileSchema: z.ZodObject<z.ZodRawShape>;
  liveStatusSchema: z.ZodObject<z.ZodRawShape>;
  /** Keys inside profile or shop that must never be returned on public endpoints. */
  privateFields: string[];
  compliance: {
    docTypes: string[];
    verifiedBadges: string[];
    blockedWords?: string[];
    featureFlags?: string[];
  };
}
