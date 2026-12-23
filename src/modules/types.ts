import type React from "react";
import type { LucideIcon } from "lucide-react";
import type { CategoryConfig, ModuleId } from "@/config/categories";
import type { FeatureFlagKey, PilotFeatureFlags } from "@/lib/features";

export interface DashboardShopState {
  id: string;
  slug: string;
  name: string;
  category: string;
  categoryId: string;
  address?: string;
  area: string;
  pincode?: string | null;
  location?: { lat: number; lng: number };
  planStatus?: string;
  openingHours?: string;
  homeDelivery?: boolean;
  publicShopUrl: string;
  permanentQrUrl: string;
  profile: Record<string, unknown>;
  liveStatus: Record<string, unknown>;
  liveStatusUpdatedAt?: string | null;
}

export interface ModulePanelProps {
  shop: DashboardShopState;
  categoryConfig: CategoryConfig;
  featureFlags: Partial<PilotFeatureFlags>;
  stockSummary?: {
    outCount: number;
    lowCount: number;
    totalCount: number;
    pendingListsCount: number;
    expiringCount?: number;
  };
  inquiriesCount?: number;
  saving?: boolean;
  onUpdateProfile: (
    profilePatch: Record<string, unknown>,
    extra?: { openingHours?: string; homeDelivery?: boolean }
  ) => Promise<boolean>;
  onUpdateLiveStatus: (livePatch: Record<string, unknown>) => Promise<boolean>;
  onNavigateModule: (moduleId: ModuleId) => void;
  onToast: (msg: string, tone?: "success" | "error") => void;
  /** Called by the 'मॉड्यूल और सेटिंग' hub after a module is switched on/off. */
  onModulesChanged?: () => void;
  renderLegacyTab?: (legacyTab: string) => React.ReactNode;
}

export interface ModuleDefinition {
  id: ModuleId;
  labelHi: string;
  labelEn?: string;
  icon: LucideIcon;
  Panel: React.ComponentType<ModulePanelProps>;
  featureFlag?: FeatureFlagKey;
  /** Optional legacy tab id if this module wraps an existing shopkeeper tab. */
  legacyTab?: string;
}

export function formatMinutesAgoHi(iso?: string | null): string {
  if (!iso) return "अभी तक अपडेट नहीं";
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return "अभी अपडेट";
  if (diffMin < 60) return `${diffMin} मिनट पहले अपडेट`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} घंटे पहले अपडेट`;
  return `${Math.floor(diffHr / 24)} दिन पहले अपडेट`;
}
