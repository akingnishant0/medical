import {
  Home,
  Bot,
  MessageSquare,
  UserCircle,
  Clock,
  Image as ImageIcon,
  FileCheck2,
  QrCode,
  CreditCard,
  Settings,
  Boxes,
  PlusCircle,
  Receipt,
  ClipboardList,
  Truck,
  Store,
  Wrench,
  Stethoscope,
  BedDouble,
  Siren,
  Ambulance,
  Shield,
  Megaphone,
  SlidersHorizontal,
} from "lucide-react";
import type { ModuleId } from "@/config/categories";
import { isFeatureEnabled, type PilotFeatureFlags } from "@/lib/features";
import type { ModuleDefinition } from "./types";
import { AajHomePanel } from "./shared/AajHomePanel";
import { InquiriesPanel } from "./shared/InquiriesPanel";
import { BookingsPanel } from "./shared/BookingsPanel";
import { AppointmentsPanel } from "./shared/AppointmentsPanel";
import {
  TimingsPanel,
  NoticesPanel,
  GalleryPanel,
  ProfileSummaryPanel,
  makeLegacyModulePanel,
} from "./shared/BasePanels";
import {
  OpdDoctorsPanel,
  FacilitiesBedsPanel,
  EmergencyPanel,
  FleetPanel,
} from "./shared/CategoryPanels";
import { PlanPanel } from "./shared/PlanPanel";
import { ShopApiPanel } from "./shared/ShopApiPanel";
import { WhatsappConnectPanel } from "./shared/WhatsappConnectPanel";
import { ModuleHubPanel } from "./shared/ModuleHubPanel";

export * from "./types";

export const MODULE_REGISTRY: Record<ModuleId, ModuleDefinition> = {
  aaj: { id: "aaj", labelHi: "आज", icon: Home, Panel: AajHomePanel },
  assistant: { id: "assistant", labelHi: "बोलकर लिखें", icon: Bot, Panel: makeLegacyModulePanel("chat"), legacyTab: "chat" },
  appointments: { id: "appointments", labelHi: "अपॉइंटमेंट", icon: Stethoscope, Panel: AppointmentsPanel },
  bookings: { id: "bookings", labelHi: "अपॉइंटमेंट / बुकिंग", icon: ClipboardList, Panel: BookingsPanel },
  inquiries: { id: "inquiries", labelHi: "पूछताछ", icon: MessageSquare, Panel: InquiriesPanel },
  profile: { id: "profile", labelHi: "प्रोफ़ाइल", icon: UserCircle, Panel: ProfileSummaryPanel },
  timings: { id: "timings", labelHi: "समय", icon: Clock, Panel: TimingsPanel },
  gallery: { id: "gallery", labelHi: "गैलरी", icon: ImageIcon, Panel: GalleryPanel },
  documents: { id: "documents", labelHi: "दस्तावेज़", icon: FileCheck2, Panel: makeLegacyModulePanel("documents"), legacyTab: "documents" },
  qr_page: { id: "qr_page", labelHi: "QR व पेज", icon: QrCode, Panel: makeLegacyModulePanel("qr_page"), legacyTab: "qr_page" },
  plan: { id: "plan", labelHi: "प्लान", icon: CreditCard, Panel: PlanPanel },
  settings: { id: "settings", labelHi: "सेटिंग्स", icon: Settings, Panel: makeLegacyModulePanel("settings"), legacyTab: "settings" },

  // Existing retail/medical modules
  stock: { id: "stock", labelHi: "स्टॉक", icon: Boxes, Panel: makeLegacyModulePanel("stock"), legacyTab: "stock" },
  add_items: { id: "add_items", labelHi: "सामान जोड़ें", icon: PlusCircle, Panel: makeLegacyModulePanel("add"), legacyTab: "add" },
  billing: { id: "billing", labelHi: "बिल / फ़ार्मेसी", icon: Receipt, Panel: makeLegacyModulePanel("pharmacy"), legacyTab: "pharmacy" },
  customer_lists: { id: "customer_lists", labelHi: "ग्राहक लिस्ट", icon: ClipboardList, Panel: makeLegacyModulePanel("customerLists"), legacyTab: "customerLists" },
  orders: { id: "orders", labelHi: "ऑर्डर", icon: Truck, Panel: makeLegacyModulePanel("orders"), legacyTab: "orders" },
  wholesalers: { id: "wholesalers", labelHi: "थोक भाव", icon: Store, Panel: makeLegacyModulePanel("wholesalers"), legacyTab: "wholesalers" },
  rate_card: { id: "rate_card", labelHi: "सेवा व रेट", icon: Wrench, Panel: makeLegacyModulePanel("services"), legacyTab: "services" },

  // New category modules
  opd_doctors: { id: "opd_doctors", labelHi: "OPD डॉक्टर", icon: Stethoscope, Panel: OpdDoctorsPanel },
  facilities_beds: { id: "facilities_beds", labelHi: "बेड व सुविधाएँ", icon: BedDouble, Panel: FacilitiesBedsPanel },
  emergency: { id: "emergency", labelHi: "इमरजेंसी", icon: Siren, Panel: EmergencyPanel },
  fleet: { id: "fleet", labelHi: "गाड़ियाँ", icon: Ambulance, Panel: FleetPanel },
  notices: { id: "notices", labelHi: "नोटिस", icon: Megaphone, Panel: NoticesPanel },
  shop_api: { id: "shop_api", labelHi: "API और वेबहुक", icon: Shield, Panel: ShopApiPanel, featureFlag: "FEATURE_SHOP_API" },
  whatsapp_api: { id: "whatsapp_api", labelHi: "WhatsApp जोड़ें", icon: MessageSquare, Panel: WhatsappConnectPanel, featureFlag: "FEATURE_WHATSAPP_API" },
  module_hub: { id: "module_hub", labelHi: "मॉड्यूल और सेटिंग", icon: SlidersHorizontal, Panel: ModuleHubPanel },
};

/**
 * Resolves the visible modules for a shop using its DB categoryId, profile, and feature flags.
 */
export function getVisibleModulesForCategory(
  moduleIds: ModuleId[],
  categoryId: string,
  profile: Record<string, unknown> | undefined,
  flags?: Partial<PilotFeatureFlags>,
  /** Modules switched off for this shop (by the shop or an admin); hidden from the nav. */
  offModuleIds?: ReadonlyArray<ModuleId>
): ModuleDefinition[] {
  const isLab = categoryId === "health" && profile?.facilityType === "lab";
  const withShared: ModuleId[] = [...moduleIds];
  if (!withShared.includes("shop_api")) withShared.push("shop_api");
  if (!withShared.includes("whatsapp_api")) withShared.push("whatsapp_api");
  if (!withShared.includes("module_hub")) withShared.push("module_hub");
  const off = new Set(offModuleIds || []);

  return withShared
    .map((id) => {
      const mod = MODULE_REGISTRY[id];
      if (!mod) return null;
      if (isLab && mod.id === "bookings") {
        return { ...mod, labelHi: "सैंपल कलेक्शन" };
      }
      return mod;
    })
    .filter((mod): mod is ModuleDefinition => {
      if (!mod) return false;
      if (off.has(mod.id)) return false;
      if (mod.featureFlag) {
        const enabled = flags ? Boolean(flags[mod.featureFlag]) : isFeatureEnabled(mod.featureFlag);
        if (!enabled) return false;
      }
      if (categoryId === "health") {
        if (isLab && mod.id === "appointments") return false;
        if (!isLab && mod.id === "bookings") return false;
        if (mod.id === "emergency" && (profile?.facilityType === "clinic" || isLab)) {
          return false;
        }
      }
      return true;
    });
}
