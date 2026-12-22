import type { ShopUiTheme } from "@/lib/shop-themes";
import {
  getCategoryConfig,
  REGISTRY_VENDOR_CATEGORY_OPTIONS,
  type CategoryId,
} from "@/config/categories";

export type BusinessArchetype = "pharmacy" | "retail" | "service" | "clinic" | "wellness";

export type DashboardTabId =
  | "chat"
  | "services"
  | "pharmacy"
  | "customerLists"
  | "stock"
  | "orders"
  | "wholesalers"
  | "documents"
  | "add"
  | "settings";

export interface ServiceRateItem {
  id: string;
  name: string;
  rate: string;
  note?: string;
}

export interface ShopServiceProfile {
  visitingFee: number | null;
  experienceYears: string;
  serviceAreas: string;
  specialization: string;
  servicesList: ServiceRateItem[];
}

export interface BusinessProfileConfig {
  categoryId: CategoryId;
  archetype: BusinessArchetype;
  defaultTheme: ShopUiTheme;
  dashboardTitleHi: string;
  servicesTabLabelHi: string;
  publicSectionTitleHi: string;
  publicSectionTitleEn: string;
  feeLabelHi: string;
  feeLabelEn: string;
  tabs: DashboardTabId[];
  quickPromptsHi: string[];
}

export const VENDOR_CATEGORY_OPTIONS = REGISTRY_VENDOR_CATEGORY_OPTIONS;

const ARCHETYPE_BY_CATEGORY: Record<CategoryId, BusinessArchetype> = {
  medical: "pharmacy",
  health: "clinic",
  ambulance: "service",
  other: "retail",
};

/**
 * Thin wrapper over CATEGORY_REGISTRY so existing callers continue working seamlessly.
 */
export function getBusinessProfile(category: string | null | undefined): BusinessProfileConfig {
  const cfg = getCategoryConfig(category);
  const archetype = ARCHETYPE_BY_CATEGORY[cfg.id] || "retail";

  const tabsByArchetype: Record<BusinessArchetype, DashboardTabId[]> = {
    pharmacy: ["chat", "pharmacy", "customerLists", "stock", "orders", "wholesalers", "documents", "add", "settings"],
    retail: ["chat", "pharmacy", "customerLists", "stock", "orders", "wholesalers", "documents", "add", "settings"],
    service: ["chat", "services", "customerLists", "documents", "settings"],
    clinic: ["chat", "services", "customerLists", "documents", "settings"],
    wellness: ["chat", "services", "customerLists", "documents", "settings"],
  };

  const labelsByArchetype: Record<
    BusinessArchetype,
    { servicesTabLabelHi: string; publicSectionTitleHi: string; publicSectionTitleEn: string; feeLabelHi: string; feeLabelEn: string }
  > = {
    pharmacy: {
      servicesTabLabelHi: "सेवाएँ",
      publicSectionTitleHi: "उपलब्ध दवाइयाँ व सामान",
      publicSectionTitleEn: "Available Medicines & Items",
      feeLabelHi: "फ़ार्मेसी परामर्श",
      feeLabelEn: "Consultation",
    },
    retail: {
      servicesTabLabelHi: "सेवाएँ",
      publicSectionTitleHi: "उपलब्ध सामान",
      publicSectionTitleEn: "Available Items",
      feeLabelHi: "डिलीवरी शुल्क",
      feeLabelEn: "Delivery Fee",
    },
    service: {
      servicesTabLabelHi: "मेरी सेवाएँ व रेट",
      publicSectionTitleHi: "सेवाएँ व विज़िटिंग चार्ज",
      publicSectionTitleEn: "Services & Rate Card",
      feeLabelHi: "विज़िटिंग चार्ज",
      feeLabelEn: "Visiting Fee",
    },
    clinic: {
      servicesTabLabelHi: "डॉक्टर व फीस",
      publicSectionTitleHi: "परामर्श, समय व सेवाएँ",
      publicSectionTitleEn: "Consultation, Timings & Services",
      feeLabelHi: "OPD / परामर्श शुल्क",
      feeLabelEn: "Consultation Fee",
    },
    wellness: {
      servicesTabLabelHi: "प्लान व पैकेज",
      publicSectionTitleHi: "मेंबरशिप प्लान व पैकेज",
      publicSectionTitleEn: "Plans & Packages",
      feeLabelHi: "शुरुआती पैकेज / फ़ीस",
      feeLabelEn: "Starting Fee",
    },
  };

  return {
    categoryId: cfg.id,
    archetype,
    defaultTheme: cfg.defaultTheme,
    dashboardTitleHi: cfg.dashboard.titleHi,
    ...labelsByArchetype[archetype],
    tabs: tabsByArchetype[archetype],
    quickPromptsHi: cfg.dashboard.assistantPromptsHi,
  };
}
