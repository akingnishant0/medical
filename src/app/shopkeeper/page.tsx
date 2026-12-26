"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  MessageCircle,
  Package,
  Truck,
  Store,
  Settings,
  PlusCircle,
  LogOut,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  QrCode,
  Download,
  Globe,
  ShieldCheck,
  Trash2,
  ClipboardList,
  Receipt,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { getVoiceStt, getVoiceTts } from "@/lib/voice/client";
import type { WholesaleOrderComparison } from "@/lib/wholesale";
import type { StockBriefing, ComplianceReminders } from "@/lib/store";
import { PharmacyPanel } from "@/components/PharmacyPanel";
import { filterCatalogForShopCategory, isMedicalShopCategory } from "@/lib/categories";
import { getTemplatesForCategory, type ShopUiTheme } from "@/lib/shop-themes";
import { TemplatePicker } from "@/components/storefront/TemplatePicker";
import {
  getBusinessProfile,
  type DashboardTabId,
  type ShopServiceProfile,
} from "@/config/business-profiles";
import { getCategoryConfig, type ModuleId } from "@/config/categories";
import { canUseModule } from "@/config/plans";
import { getServicePreset } from "@/config/services/presets";
import { getVisibleModulesForCategory } from "@/modules";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import type { PilotFeatureFlags } from "@/lib/features";

type TabId = DashboardTabId;

interface IncomingCustomerList {
  id: string;
  buyerName: string;
  buyerPhone: string;
  rawList: string;
  fulfillment: "pickup" | "delivery";
  eta: string;
  note: string;
  status: "sent" | "accepted" | "packing" | "ready" | "completed" | "rejected";
  shopNote: string | null;
  createdAt: string;
}

interface ShopInfo {
  id: string;
  slug: string;
  name: string;
  ownerName: string;
  phone: string;
  area: string;
  category: string;
  categoryId?: string;
  planStatus?: string;
  verificationRejectionReason?: string | null;
  paidUntil?: string | null;
  freeTrialUntil?: string | null;
  openingHours?: string;
  homeDelivery?: boolean;
  profile?: Record<string, unknown>;
  liveStatus?: Record<string, unknown>;
  liveStatusUpdatedAt?: string | null;
  morningCheckinTime: string;
  lowStockThreshold: number;
  permanentQrUrl: string;
  publicShopUrl: string;
  customDomain: string | null;
  domainStatus: "none" | "pending_dns" | "verified";
  qrOnboardingShown: boolean;
  uiTheme?: ShopUiTheme;
  serviceProfile?: ShopServiceProfile | null;
}

interface DocSuggestion {
  docType: string;
  labelHi: string;
  issuingAuthorityHi: string;
}

interface ShopDocRow {
  id: string;
  docType: string;
  title: string;
  docNumber: string;
  issuingAuthority: string;
  issuedOn: string | null;
  validTill: string | null;
  isPublic: boolean;
  isSensitivePrivate: boolean;
  verifiedAt: string | null;
  statusLabelHi: string;
  fileUrl: string | null;
}

interface DnsInstructions {
  domain: string;
  cnameHost: string;
  cnameTarget: string;
  aHost: string;
  aRecord: string;
  instructionsHi: string[];
}

interface StockRow {
  id: string;
  catalogItemId: string;
  nameHi: string;
  nameEn: string;
  brand: string;
  sizeLabel: string;
  quantity: number | null;
  price: number | null;
  mrp: number | null;
  imageUrl: string | null;
  imageSource: string | null;
  imageLicense: string | null;
}

interface OrderRow {
  id: string;
  wholesalerName: string;
  total: number;
  status: string;
  orderMode?: string;
  rejectionReason?: string | null;
  lines: Array<{ itemName: string; packSize: string; quantity: number; rate: number }>;
  createdAt: string;
}

interface WholesalerRow {
  id: string;
  name: string;
  phone: string;
  area: string;
  distanceKm: number;
  minOrder: number;
  delivers: boolean;
  freshRates: Array<{ id: string; itemName: string; packSize: string; rate: number; validOn: string }>;
}

interface CatalogRow {
  id: string;
  nameHi: string;
  nameEn: string;
  brand: string;
  category: string;
  barcode: string | null;
  sizeValue: number;
  sizeUnit: string;
  mrp: number | null;
  imageSource: string | null;
  imageLicense: string | null;
}

interface ChatMsg {
  id: string;
  from: "bot" | "shop";
  text: string;
  comparison?: WholesaleOrderComparison;
  catalogOptions?: Array<{ catalogItemId: string; label: string; quantity?: number | null }>;
  ambiguousItems?: Array<{
    raw: string;
    options: Array<{ catalogItemId: string; label: string; quantity: number }>;
  }>;
  resolvedSoFar?: Array<{ catalogItemId: string; quantity: number; nameHi: string }>;
  suggestManualAdd?: boolean;
  orderSent?: boolean;
}

/** What a not-yet-live shop should do next, in one line with one button. */
function ShopNextStepBanner({
  planStatus,
  reason,
  onGo,
}: {
  planStatus?: string;
  reason: string | null;
  onGo: (moduleId: ModuleId) => void;
}) {
  let text = "आपकी दुकान जाँच में है। जाँच पास होते ही दुकान 1 महीने के फ़्री ट्रायल पर लाइव होगी, अभी कोई भुगतान नहीं। लाइसेंस और दस्तावेज़ अपलोड करने से जाँच जल्दी होती है।";
  let button: { label: string; module: ModuleId } | null = { label: "दस्तावेज़ अपलोड करें", module: "documents" };
  let cls = "bg-slate-50 border-slate-200 text-slate-800";
  if (planStatus === "rejected") {
    text = `जाँच में दुकान लौटाई गई${reason ? `: ${reason}` : "।"} सुधार करके दस्तावेज़ दोबारा भेजें।`;
    cls = "bg-red-50 border-red-200 text-red-900";
  } else if (planStatus === "verified_awaiting_payment" || planStatus === "expired") {
    text = planStatus === "expired"
      ? "आपका प्लान खत्म हो गया है। ₹99 भुगतान करके UTR भेजें, दुकान फिर से लाइव हो जाएगी।"
      : "जाँच पूरी हो गई। आपका फ़्री महीना पहले इस्तेमाल हो चुका है, इसलिए ₹99 UPI से भुगतान करके UTR भेजें, उसके बाद दुकान लाइव होगी।";
    button = { label: "भुगतान करें", module: "plan" };
    cls = "bg-amber-50 border-amber-200 text-amber-900";
  } else if (planStatus === "payment_submitted") {
    text = "आपका UTR मिल गया है। भुगतान की जाँच होते ही दुकान लाइव हो जाएगी।";
    button = null;
  }
  return (
    <div className={`mb-4 rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm ${cls}`}>
      <p className="font-medium">{text}</p>
      {button && (
        <button
          type="button"
          onClick={() => onGo(button.module)}
          className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-bold cursor-pointer"
        >
          {button.label}
        </button>
      )}
    </div>
  );
}

/** For a live shop: free-month or renewal reminder, shown only when it matters. */
function LivePlanBanner({
  paidUntil,
  freeTrialUntil,
  onGo,
}: {
  paidUntil?: string | null;
  freeTrialUntil?: string | null;
  onGo: (moduleId: ModuleId) => void;
}) {
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setNowMs(Date.now()));
    return () => window.cancelAnimationFrame(id);
  }, []);
  if (!paidUntil || nowMs === null) return null;
  const day = String(paidUntil).slice(0, 10);
  const endMs = new Date(`${day}T23:59:59Z`).getTime();
  const daysLeft = Math.ceil((endMs - nowMs) / (24 * 60 * 60 * 1000));
  const inTrial = Boolean(freeTrialUntil) && String(freeTrialUntil).slice(0, 10) === day;
  const dateHi = new Date(`${day}T00:00:00Z`).toLocaleDateString("hi-IN", { day: "numeric", month: "long", timeZone: "UTC" });
  let text: string | null = null;
  let urgent = false;
  if (daysLeft < 0) {
    text = "आपका महीना खत्म हो गया है। ₹99 भुगतान करके UTR भेजें, वरना कुछ दिन में दुकान खोज से हट जाएगी।";
    urgent = true;
  } else if (inTrial) {
    text =
      daysLeft <= 7
        ? `आपका फ़्री महीना ${dateHi} को खत्म होगा। दुकान लाइव रखने के लिए ₹99/माह भुगतान करें।`
        : `आपका पहला महीना फ़्री है, ${dateHi} तक। उसके बाद ₹99/माह।`;
    urgent = daysLeft <= 7;
  } else if (daysLeft <= 3) {
    text = `आपका प्लान ${dateHi} को खत्म होगा। अगले महीने के लिए ₹99 भुगतान करें।`;
    urgent = true;
  }
  if (!text) return null;
  return (
    <div
      className={`mb-4 rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm ${
        urgent ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-emerald-50 border-emerald-200 text-emerald-900"
      }`}
    >
      <p className="font-medium">{text}</p>
      {urgent && (
        <button
          type="button"
          onClick={() => onGo("plan")}
          className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-bold cursor-pointer"
        >
          भुगतान करें
        </button>
      )}
    </div>
  );
}

export default function ShopkeeperAppPage() {
  const { lang, t } = useI18n();
  const [checkedAuth, setCheckedAuth] = useState(false);
  const [shop, setShop] = useState<ShopInfo | null>(null);
  const [loadError, setLoadError] = useState("");

  const [tab, setTab] = useState<TabId>("chat");
  const [activeModule, setActiveModule] = useState<ModuleId>("aaj");
  const [featureFlags, setFeatureFlags] = useState<Partial<PilotFeatureFlags>>({});
  const [offModuleIds, setOffModuleIds] = useState<ModuleId[]>([]);
  const [inquiriesCount, setInquiriesCount] = useState(0);
  const [appointmentsNewCount, setAppointmentsNewCount] = useState(0);
  const [bookingsNewCount, setBookingsNewCount] = useState(0);
  const [toast, setToast] = useState<{ msg: string; tone: "success" | "error" } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [stock, setStock] = useState<StockRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [customerLists, setCustomerLists] = useState<IncomingCustomerList[]>([]);
  const [wholesalers, setWholesalers] = useState<WholesalerRow[]>([]);
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [briefing, setBriefing] = useState<StockBriefing | null>(null);

  // Voice + Chat state
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const stopListenRef = useRef<(() => void) | null>(null);
  const briefedOnceRef = useRef(false);
  const lastOpeningAlertDateRef = useRef<string>("");

  // Settings form
  const [openingTime, setOpeningTime] = useState("10:00");
  const [lowThreshold, setLowThreshold] = useState(5);
  const [uiTheme, setUiTheme] = useState<ShopUiTheme>("care");
  const [savingTheme, setSavingTheme] = useState<ShopUiTheme | null>(null);
  const [svcProfile, setSvcProfile] = useState<ShopServiceProfile>({
    visitingFee: 200,
    experienceYears: "",
    serviceAreas: "",
    specialization: "",
    servicesList: [],
  });
  const [newSvcName, setNewSvcName] = useState("");
  const [newSvcRate, setNewSvcRate] = useState("");
  const [notice, setNotice] = useState("");

  // QR Onboarding + Custom Domain state
  const [showQrModal, setShowQrModal] = useState(false);
  const [wantsDomain, setWantsDomain] = useState(false);
  const [domainInput, setDomainInput] = useState("");
  const [dnsInstructions, setDnsInstructions] = useState<DnsInstructions | null>(null);
  const [domainMsg, setDomainMsg] = useState("");

  // Documents & Compliance state
  const [reminders, setReminders] = useState<ComplianceReminders | null>(null);
  const [docSuggestions, setDocSuggestions] = useState<DocSuggestion[]>([]);
  const [docs, setDocs] = useState<ShopDocRow[]>([]);
  const [isMedical, setIsMedical] = useState(false);
  const [pharmacistName, setPharmacistName] = useState("");
  const [pharmacistRegNo, setPharmacistRegNo] = useState("");
  const [pharmacistPhotoUrl, setPharmacistPhotoUrl] = useState<string | null>(null);
  const [pharmacistPhotoFile, setPharmacistPhotoFile] = useState<File | null>(null);
  const [docForm, setDocForm] = useState({
    docType: "fssai",
    title: "",
    docNumber: "",
    issuingAuthority: "",
    issuedOn: "",
    validTill: "",
    isPublic: true,
  });
  const [docFile, setDocFile] = useState<File | null>(null);

  // Manual add / catalog pick state
  const [catalogSearch, setCatalogSearch] = useState("");
  const [showAllCatalog, setShowAllCatalog] = useState(false);
  const [customItem, setCustomItem] = useState({
    nameHi: "",
    brand: "",
    category: "General",
    sizeValue: 1,
    sizeUnit: "pcs",
    mrp: "",
    barcode: "",
    quantity: "10",
    price: "",
  });

  const speak = useCallback(
    (text: string) => {
      if (!voiceEnabled) return;
      getVoiceTts().speak(text, { lang: "hi-IN" });
    },
    [voiceEnabled]
  );

  const flash = (msg: string, tone: "success" | "error" = "success") => {
    setNotice(msg);
    setToast({ msg, tone });
    setTimeout(() => {
      setNotice("");
      setToast(null);
    }, 3500);
  };

  const loadModuleStates = useCallback(async () => {
    const r = await fetch("/api/shop/modules", { cache: "no-store" }).catch(() => null);
    if (!r || !r.ok) return;
    const d = (await r.json()) as { modules?: Array<{ moduleId: ModuleId; status: string }> };
    setOffModuleIds((d.modules || []).filter((m) => m.status === "off").map((m) => m.moduleId));
  }, []);

  const loadWorkspace = useCallback(async () => {
    const res = await fetch("/api/shop/manage");
    if (res.status === 401) {
      setShop(null);
      setCheckedAuth(true);
      return;
    }
    if (!res.ok) {
      const e = (await res.json().catch(() => ({}))) as { error?: string };
      setLoadError(e.error || "डैशबोर्ड लोड नहीं हुआ, थोड़ी देर बाद फिर कोशिश करें।");
      setCheckedAuth(true);
      return;
    }
    setLoadError("");
    const d = (await res.json()) as {
      shop: ShopInfo;
      featureFlags?: Partial<PilotFeatureFlags>;
      briefing: StockBriefing;
      complianceReminders: ComplianceReminders;
      stock: StockRow[];
      orders: OrderRow[];
      wholesalers: WholesalerRow[];
      catalog: CatalogRow[];
    };
    setShop(d.shop);
    if (d.featureFlags) setFeatureFlags(d.featureFlags);
    void loadModuleStates();
    setOpeningTime(d.shop.morningCheckinTime || "10:00");
    setLowThreshold(d.shop.lowStockThreshold ?? 5);
    if (d.shop.uiTheme) setUiTheme(d.shop.uiTheme);
    if (d.shop.serviceProfile) {
      setSvcProfile(d.shop.serviceProfile);
    }
    setBriefing(d.briefing);
    setReminders(d.complianceReminders);
    setStock(d.stock);
    setOrders(d.orders);
    setWholesalers(d.wholesalers);
    setCatalog(d.catalog);
    if (isMedicalShopCategory(d.shop.category)) {
      setCustomItem((prev) => (prev.category === "General" ? { ...prev, category: "Medical" } : prev));
    }
    setDomainInput(d.shop.customDomain || "");
    setCheckedAuth(true);

    // Load incoming inquiries count
    fetch("/api/shop/inquiries", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((iq: { inquiries?: Array<{ status: string }> } | null) => {
        if (iq?.inquiries) {
          setInquiriesCount(iq.inquiries.filter((x) => x.status === "new").length);
        }
      })
      .catch(() => {});

    // Load incoming hospital appointments count
    fetch("/api/shop/appointments?view=new", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((ap: { newCount?: number } | null) => {
        if (typeof ap?.newCount === "number") {
          setAppointmentsNewCount(ap.newCount);
        }
      })
      .catch(() => {});

    // Load incoming bookings count (e.g. lab sample_collection)
    fetch("/api/shop/bookings?view=new", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((bk: { newCount?: number } | null) => {
        if (typeof bk?.newCount === "number") {
          setBookingsNewCount(bk.newCount);
        }
      })
      .catch(() => {});

    // Load incoming customer shopping lists to pack
    const listRes = await fetch("/api/shop/lists");
    if (listRes.ok) {
      const ld = (await listRes.json()) as { lists?: IncomingCustomerList[] };
      setCustomerLists(ld.lists || []);
    }

    // Load shop documents & suggestions
    const docRes = await fetch("/api/shop/documents");
    if (docRes.ok) {
      const dd = (await docRes.json()) as {
        suggestions: DocSuggestion[];
        isMedical: boolean;
        pharmacistName: string;
        pharmacistRegNo: string;
        pharmacistPhotoUrl?: string | null;
        documents: ShopDocRow[];
      };
      setDocSuggestions(dd.suggestions || []);
      setIsMedical(dd.isMedical);
      setPharmacistName(dd.pharmacistName || "");
      setPharmacistRegNo(dd.pharmacistRegNo || "");
      setPharmacistPhotoUrl(dd.pharmacistPhotoUrl || null);
      setDocs(dd.documents || []);
    }

    // Load domain DNS instructions if configured
    if (d.shop.customDomain) {
      const domRes = await fetch("/api/shop/domain");
      if (domRes.ok) {
        const dm = (await domRes.json()) as { dnsInstructions: DnsInstructions | null };
        setDnsInstructions(dm.dnsInstructions);
      }
    }

    // First-open QR showcase!
    if (!d.shop.qrOnboardingShown) {
      setShowQrModal(true);
    }

    // Every time app opens, give spoken + chat stock briefing (+ 30d expiry / 7d medical reminders)
    if (!briefedOnceRef.current) {
      briefedOnceRef.current = true;
      const firstName = (d.shop.ownerName || t("दोस्त", "Friend")).split(/\s+/)[0];
      const reminderList = d.complianceReminders?.messagesHi;
      const reminderText =
        reminderList && reminderList.length > 0
          ? `\n\n${reminderList.join("\n")}`
          : "";
      const fullOpening =
        lang === "en"
          ? `Hi ${firstName}! How can I help you today — update stock or place a wholesale order?\n\n${d.briefing.summaryEn || d.briefing.summaryHi}${reminderText}`
          : `हाय ${firstName}! क्या हो रहा है? बताइए मैं तुम्हारी क्या मदद कर सकता हूँ — अभी हम स्टॉक बनाएँ या ऑर्डर लगाएँ?\n\n${d.briefing.summaryHi}${reminderText}`;
      setMessages([
        {
          id: `brief_${Date.now()}`,
          from: "bot",
          text: fullOpening,
        },
      ]);
    }
  }, [loadModuleStates]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      // "/shopkeeper?tab=settings" (from the public page's "change design" link) opens Settings.
      if (new URLSearchParams(window.location.search).get("tab") === "settings") setTab("settings");
      void loadWorkspace();
    });
    return () => {
      window.cancelAnimationFrame(id);
      stopListenRef.current?.();
      getVoiceTts().stop();
    };
  }, [loadWorkspace]);

  // Scheduled opening-time stock briefing watcher (checks every 30s)
  useEffect(() => {
    if (!shop || !openingTime) return;
    const timer = window.setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const todayKey = now.toISOString().slice(0, 10);
      if (hhmm === openingTime && lastOpeningAlertDateRef.current !== todayKey) {
        lastOpeningAlertDateRef.current = todayKey;
        fetch("/api/shop/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "briefing" }),
        })
          .then((r) => r.json())
          .then((d: { ok?: boolean; reply?: string; briefing?: StockBriefing }) => {
            if (d.ok && d.reply) {
              if (d.briefing) setBriefing(d.briefing);
              setMessages((prev) => [
                ...prev,
                { id: `open_${Date.now()}`, from: "bot", text: `⏰ दुकान खुलने का समय (${openingTime}): ${d.reply}` },
              ]);
              speak(d.reply);
            }
          })
          .catch(() => {});
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [shop, openingTime, speak]);

  const handleLogout = async () => {
    getVoiceTts().stop();
    await fetch("/api/shop/session", { method: "DELETE" });
    setShop(null);
    setMessages([]);
    briefedOnceRef.current = false;
  };

  const sendChat = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || busy) return;
    setBusy(true);
    setInput("");
    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, from: "shop", text: clean }]);

    try {
      const res = await fetch("/api/shop/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "chat", text: clean }),
      });
      const d = (await res.json()) as {
        ok?: boolean;
        reply?: string;
        intent?: string;
        comparison?: WholesaleOrderComparison;
        catalogOptions?: ChatMsg["catalogOptions"];
        ambiguousItems?: ChatMsg["ambiguousItems"];
        resolvedSoFar?: ChatMsg["resolvedSoFar"];
        suggestManualAdd?: boolean;
      };
      const replyText = d.reply || "कुछ दिक्कत आई, दोबारा कोशिश करें।";
      setMessages((prev) => [
        ...prev,
        {
          id: `b_${Date.now()}`,
          from: "bot",
          text: replyText,
          comparison: d.comparison,
          catalogOptions: d.catalogOptions,
          ambiguousItems: d.ambiguousItems,
          resolvedSoFar: d.resolvedSoFar,
          suggestManualAdd: d.suggestManualAdd,
        },
      ]);
      speak(replyText);
      if (d.intent === "stock_updated") await loadWorkspace();
    } finally {
      setBusy(false);
    }
  };

  const toggleMic = () => {
    if (listening) {
      stopListenRef.current?.();
      setListening(false);
      return;
    }
    const stt = getVoiceStt();
    setListening(true);
    stopListenRef.current = stt.startListening({
      lang: "hi-IN",
      onResult: (transcript) => {
        setListening(false);
        sendChat(transcript);
      },
      onError: (err) => {
        setListening(false);
        flash(typeof err === "string" && err.includes("ब्राउज़र") ? err : "माइक से आवाज़ नहीं मिली — दोबारा बोलें या लिखें।");
      },
      onEnd: () => setListening(false),
    });
  };

  const confirmOrder = async (msgId: string, mode: "single" | "split", comparison: WholesaleOrderComparison) => {
    setBusy(true);
    try {
      const res = await fetch("/api/shop/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm_order", mode, comparison }),
      });
      const d = (await res.json()) as { ok?: boolean; reply?: string };
      if (res.ok && d.ok) {
        setMessages((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, orderSent: true } : m)).concat({
            id: `oc_${Date.now()}`,
            from: "bot",
            text: d.reply || "ऑर्डर भेज दिया गया।",
          })
        );
        speak(d.reply || "ऑर्डर भेज दिया गया।");
        await loadWorkspace();
      }
    } finally {
      setBusy(false);
    }
  };

  const addFromCatalog = async (catalogItemId: string, quantity: number | null = null) => {
    const res = await fetch("/api/shop/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add_catalog_item", catalogItemId, quantity }),
    });
    const d = (await res.json()) as { ok?: boolean; reply?: string };
    if (res.ok && d.ok) {
      setMessages((prev) => [...prev, { id: `cat_${Date.now()}`, from: "bot", text: d.reply || "जोड़ दिया गया।" }]);
      speak(d.reply || "जोड़ दिया गया।");
      await loadWorkspace();
    }
  };

  if (!checkedAuth) {
    return <div className="p-8 text-center text-slate-500">लोड हो रहा है...</div>;
  }

  // Not logged in (or load failed): one login at /vendor. The old shared-PIN form is removed.
  if (!shop) {
    return (
      <div className="max-w-md mx-auto mt-8 bg-white rounded-3xl border border-line shadow-card p-6 space-y-4">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-500 to-rose-500 text-white flex items-center justify-center text-xl">
            🏪
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">दुकानदार लॉगिन</h1>
            <p className="text-xs text-muted">वॉइस-फ़र्स्ट स्टॉक, ऑर्डर व होलसेलर तुलना</p>
          </div>
        </div>
        <Link
          href="/vendor"
          className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-[#0A5A72] hover:bg-[#074457] text-white text-sm font-bold transition"
        >
          ईमेल और पासवर्ड से लॉगिन / रजिस्ट्रेशन करें →
        </Link>
        {loadError ? (
          <p className="text-sm text-red-600 font-medium">{loadError}</p>
        ) : (
          <p className="text-xs text-slate-500 text-center">
            पिन व मोबाइल नंबर लॉगिन अभी बंद है — अपने ईमेल और पासवर्ड से लॉगिन करें।
          </p>
        )}
      </div>
    );
  }

  const pendingListsCount = customerLists.filter(
    (l) => l.status === "sent" || l.status === "accepted" || l.status === "packing"
  ).length;

  const updateCustomerListStatus = async (
    listId: string,
    status: "accepted" | "packing" | "ready" | "completed" | "rejected",
    shopNote?: string
  ) => {
    const res = await fetch("/api/shop/lists", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listId, status, shopNote }),
    });
    if (res.ok) {
      flash("लिस्ट स्टेटस अपडेट हो गया ✓");
      const lr = await fetch("/api/shop/lists");
      if (lr.ok) {
        const ld = (await lr.json()) as { lists?: IncomingCustomerList[] };
        setCustomerLists(ld.lists || []);
      }
    }
  };

  const bizProfile = getBusinessProfile(shop.category);
  const categoryConfig = getCategoryConfig(shop.categoryId || shop.category, shop.name);
  const visibleModules = getVisibleModulesForCategory(
    categoryConfig.dashboard.modules,
    categoryConfig.id,
    shop.profile,
    featureFlags,
    offModuleIds
  );
  const currentModuleDef = visibleModules.find((m) => m.id === activeModule) || visibleModules[0];

  const handleSelectModule = (modId: ModuleId) => {
    setActiveModule(modId);
    const mod = visibleModules.find((m) => m.id === modId);
    if (mod?.legacyTab) {
      if (mod.legacyTab === "qr_page" || mod.legacyTab === "plan") {
        setTab("settings");
      } else {
        setTab(mod.legacyTab as TabId);
      }
    }
  };

  const handleUpdateCategoryProfile = async (
    profilePatch: Record<string, unknown>,
    extra?: { openingHours?: string; homeDelivery?: boolean }
  ): Promise<boolean> => {
    setSavingProfile(true);
    try {
      const res = await fetch("/api/shop/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_category_profile",
          profile: profilePatch,
          ...(extra || {}),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; profile?: Record<string, unknown>; openingHours?: string };
      if (!res.ok || !data.ok) {
        flash(data.error || "सेव करने में समस्या आई।", "error");
        return false;
      }
      setShop((prev) =>
        prev
          ? {
              ...prev,
              profile: data.profile || { ...(prev.profile || {}), ...profilePatch },
              openingHours: data.openingHours || prev.openingHours,
            }
          : prev
      );
      flash("जानकारी सेव हो गई।", "success");
      return true;
    } catch {
      flash("नेटवर्क समस्या के कारण सेव नहीं हो सका।", "error");
      return false;
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdateLiveStatus = async (livePatch: Record<string, unknown>): Promise<boolean> => {
    const prevLive = shop.liveStatus || {};
    const prevUpdatedAt = shop.liveStatusUpdatedAt;
    const optimistic = { ...prevLive, ...livePatch };
    setShop((prev) =>
      prev ? { ...prev, liveStatus: optimistic, liveStatusUpdatedAt: new Date().toISOString() } : prev
    );
    try {
      const res = await fetch("/api/shop/live-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ liveStatus: livePatch }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        liveStatus?: Record<string, unknown>;
        liveStatusUpdatedAt?: string;
      };
      if (!res.ok || !data.ok) {
        setShop((prev) => (prev ? { ...prev, liveStatus: prevLive, liveStatusUpdatedAt: prevUpdatedAt } : prev));
        flash(data.error || "लाइव स्टेटस अपडेट नहीं हो सका।", "error");
        return false;
      }
      setShop((prev) =>
        prev
          ? {
              ...prev,
              liveStatus: data.liveStatus || optimistic,
              liveStatusUpdatedAt: data.liveStatusUpdatedAt || new Date().toISOString(),
            }
          : prev
      );
      flash("लाइव स्टेटस अपडेट हो गया।", "success");
      return true;
    } catch {
      setShop((prev) => (prev ? { ...prev, liveStatus: prevLive, liveStatusUpdatedAt: prevUpdatedAt } : prev));
      flash("नेटवर्क समस्या: बदलाव वापस हो गया।", "error");
      return false;
    }
  };

  const allMenuTabs: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "chat", label: "असिस्टेंट", icon: MessageCircle },
    { id: "services", label: bizProfile.servicesTabLabelHi, icon: Store },
    {
      id: "pharmacy",
      label: bizProfile.archetype === "pharmacy" ? "बिलिंग / फ़ार्मेसी" : "बिलिंग / GST",
      icon: Receipt,
    },
    {
      id: "customerLists",
      label:
        bizProfile.archetype === "service" || bizProfile.archetype === "clinic" || bizProfile.archetype === "wellness"
          ? pendingListsCount > 0
            ? `बुकिंग / पूछताछ (${pendingListsCount})`
            : "बुकिंग / पूछताछ"
          : pendingListsCount > 0
            ? `ग्राहक लिस्ट (${pendingListsCount})`
            : "ग्राहक लिस्ट",
      icon: ClipboardList,
    },
    { id: "stock", label: "स्टॉक", icon: Package },
    { id: "orders", label: "ऑर्डर", icon: Truck },
    { id: "wholesalers", label: "होलसेलर", icon: Store },
    { id: "documents", label: "दस्तावेज़", icon: FileText },
    { id: "add", label: "सामान जोड़ें", icon: PlusCircle },
    { id: "settings", label: "सेटिंग्स", icon: Settings },
  ];
  const menuTabs = allMenuTabs.filter((tItem) => bizProfile.tabs.includes(tItem.id));

  const scopedCatalog = filterCatalogForShopCategory(catalog, shop.category, {
    showAll: showAllCatalog,
    stockedItemIds: new Set(stock.map((s) => s.catalogItemId)),
  });

  const filteredCatalog = scopedCatalog.filter((c) => {
    if (!catalogSearch.trim()) return true;
    const q = catalogSearch.toLowerCase();
    return (
      c.nameHi.toLowerCase().includes(q) ||
      c.nameEn.toLowerCase().includes(q) ||
      c.brand.toLowerCase().includes(q) ||
      (c.barcode || "").includes(q)
    );
  });

  return (
    <DashboardShell
      shopName={shop.name}
      ownerName={shop.ownerName}
      planStatus={shop.planStatus}
      publicShopUrl={shop.publicShopUrl}
      categoryConfig={categoryConfig}
      modules={visibleModules}
      activeModule={currentModuleDef?.id || "aaj"}
      moduleBadges={{ appointments: appointmentsNewCount, bookings: bookingsNewCount, inquiries: inquiriesCount }}
      onSelectModule={handleSelectModule}
      onOpenQr={() => setShowQrModal(true)}
      onLogout={handleLogout}
      toast={toast}
      headerExtra={
        <button
          type="button"
          onClick={() => {
            if (voiceEnabled) getVoiceTts().stop();
            setVoiceEnabled((v) => !v);
          }}
          className={`min-h-[48px] px-3 rounded-xl text-sm font-semibold cursor-pointer ${
            voiceEnabled ? "bg-white text-teal-800" : "bg-black/20 text-white"
          }`}
          title="आवाज़ चालू/बंद"
        >
          {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
      }
    >
      {shop.planStatus !== "active" ? (
        <ShopNextStepBanner
          planStatus={shop.planStatus}
          reason={shop.verificationRejectionReason || null}
          onGo={(m) => handleSelectModule(m)}
        />
      ) : (
        <LivePlanBanner paidUntil={shop.paidUntil} freeTrialUntil={shop.freeTrialUntil} onGo={(m) => handleSelectModule(m)} />
      )}
      {(() => {
        const modGate = currentModuleDef
          ? canUseModule({
              shop: { categoryId: categoryConfig.id, planStatus: shop.planStatus as "active" | "expired" | undefined },
              moduleId: currentModuleDef.id,
              flags: featureFlags,
            })
          : { allowed: true, locked: false, readOnly: false, requiredPlans: [] };

        if (modGate.locked) {
          return (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 text-center max-w-lg mx-auto">
              <p className="text-2xl">🔒</p>
              <h2 className="text-lg font-bold text-[#0A5A72]">
                {currentModuleDef?.labelHi} — चालू करें
              </h2>
              <p className="text-xs text-slate-600">
                यह प्रीमियम मॉड्यूल आपके प्लान में लॉक है। UPI से भुगतान कर एडमिन सत्यापन के बाद इसे चालू करें।
              </p>
              <div className="space-y-2 text-left">
                {modGate.requiredPlans.map((p) => (
                  <div key={p.id} className="p-3 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-slate-900">{p.nameHi}</p>
                      <p className="text-slate-500">अनलॉक: {p.modules.join(", ")}</p>
                    </div>
                    <span className="font-extrabold text-[#0A5A72]">
                      ₹{p.monthlyInr}/माह • GST अलग
                    </span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => handleSelectModule("plan")}
                className="min-h-[48px] px-6 rounded-xl bg-[#0FA67A] text-white text-sm font-bold cursor-pointer"
              >
                🔒 चालू करें (प्लान देखें)
              </button>
            </div>
          );
        }

        if (currentModuleDef && !currentModuleDef.legacyTab) {
          return (
            <div className="space-y-3">
              {modGate.readOnly && (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-xs font-bold text-amber-950">
                  ⚠️ आपका प्लान समाप्त हो गया है — यह मॉड्यूल रीड-ओनली है (डेटा सुरक्षित है)।
                </div>
              )}
              <currentModuleDef.Panel
                shop={{
                  id: shop.id,
                  slug: shop.slug,
                  name: shop.name,
                  category: shop.category,
                  categoryId: categoryConfig.id,
                  area: shop.area,
                  planStatus: shop.planStatus,
                  openingHours: shop.openingHours || openingTime,
                  homeDelivery: shop.homeDelivery,
                  publicShopUrl: shop.publicShopUrl,
                  permanentQrUrl: shop.permanentQrUrl,
                  profile: shop.profile || {},
                  liveStatus: shop.liveStatus || {},
                  liveStatusUpdatedAt: shop.liveStatusUpdatedAt,
                }}
                categoryConfig={categoryConfig}
                featureFlags={featureFlags}
                stockSummary={{
                  outCount: briefing?.outOfStock.length ?? 0,
                  lowCount: briefing?.lowStock.length ?? 0,
            totalCount: stock.length,
            pendingListsCount,
          }}
          inquiriesCount={inquiriesCount}
          saving={savingProfile}
          onUpdateProfile={handleUpdateCategoryProfile}
          onUpdateLiveStatus={handleUpdateLiveStatus}
          onNavigateModule={handleSelectModule}
          onToast={(msg, tone) => flash(msg, tone || "success")}
          onModulesChanged={() => void loadModuleStates()}
        />
            </div>
          );
        }
        return (
        <div className="space-y-4">
          {notice && (
            <div className="bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold px-4 py-2.5 rounded-2xl">
              {notice}
            </div>
          )}

      {/* TAB 1: Voice-First Chat Screen (Default immediately after login) */}
      {tab === "chat" && (
        <div className="bg-white rounded-3xl border border-line shadow-card overflow-hidden flex flex-col min-h-[500px]">
          <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[420px] bg-[#fffaf3]">
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.from === "shop" ? "items-end" : "items-start"} gap-2`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.from === "shop"
                      ? "bg-gradient-to-r from-teal-500 to-rose-500 text-white rounded-tr-xs"
                      : "bg-white border border-line text-slate-900 rounded-tl-xs shadow-xs"
                  }`}
                >
                  {m.text}
                </div>

                {/* Catalog Pick Options ("मेरे पास ये सामान है") */}
                {m.catalogOptions && m.catalogOptions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 max-w-[92%]">
                    {m.catalogOptions.map((opt) => (
                      <button
                        key={opt.catalogItemId}
                        onClick={() => addFromCatalog(opt.catalogItemId, opt.quantity ?? null)}
                        className="text-xs px-3 py-1.5 rounded-full bg-teal-50 border border-teal-300 text-teal-900 font-semibold hover:bg-teal-100 cursor-pointer"
                      >
                        + {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {m.suggestManualAdd && (
                  <button
                    onClick={() => setTab("add")}
                    className="text-xs px-3 py-1.5 rounded-full bg-teal-100 text-teal-900 font-bold cursor-pointer"
                  >
                    + हाथ से नया सामान जोड़ें
                  </button>
                )}

                {/* Order Disambiguation Options */}
                {m.ambiguousItems && m.ambiguousItems.length > 0 && (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 space-y-2 max-w-[94%]">
                    {m.ambiguousItems[0].options.map((opt) => (
                      <button
                        key={opt.catalogItemId}
                        onClick={() => {
                          const prevResolved = (m.resolvedSoFar || [])
                            .map((r) => `${r.nameHi} ${r.quantity}`)
                            .join(", ");
                          const chosen = `${opt.label} ${opt.quantity}`;
                          sendChat(`${prevResolved ? prevResolved + ", " : ""}${chosen} मँगा दो`);
                        }}
                        className="block w-full text-left text-xs px-3 py-2 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 font-semibold cursor-pointer"
                      >
                        {opt.label} × {opt.quantity}
                      </button>
                    ))}
                  </div>
                )}

                {/* Two-Option Wholesale Comparison Card */}
                {m.comparison && (
                  <div className="w-full max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {m.comparison.singleOption && (
                      <div className="bg-white rounded-2xl border border-slate-300 p-3.5 space-y-2 text-xs">
                        <div className="font-bold text-slate-900">विकल्प 1: पूरा ऑर्डर एक होलसेलर से</div>
                        <div className="text-slate-600">
                          {m.comparison.singleOption.wholesalerName} ({m.comparison.singleOption.distanceKm} km)
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {m.comparison.singleOption.lines.map((l) => `${l.itemName} × ${l.quantity} @ ₹${l.rate}`).join("\n")}
                        </div>
                        <div className="text-base font-bold text-slate-900">कुल: ₹{m.comparison.singleOption.total}</div>
                        {!m.orderSent && (
                          <button
                            disabled={busy}
                            onClick={() => confirmOrder(m.id, "single", m.comparison!)}
                            className="w-full py-2 rounded-xl bg-slate-900 text-white font-bold cursor-pointer inline-flex items-center justify-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> हाँ, एक से ऑर्डर भेजें
                          </button>
                        )}
                      </div>
                    )}

                    {m.comparison.splitGroups.length > 0 && (
                      <div className="bg-emerald-50 rounded-2xl border-2 border-emerald-400 p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-emerald-950">विकल्प 2: बँटा हुआ सबसे सस्ता</span>
                          {m.comparison.savingsVsSingle > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                              ₹{m.comparison.savingsVsSingle} बचत
                            </span>
                          )}
                        </div>
                        <div className="space-y-1 text-[11px] text-emerald-900">
                          {m.comparison.splitGroups.map((g) => (
                            <div key={g.wholesalerId} className="bg-white/80 rounded-lg p-1.5">
                              <b>{g.wholesalerName}</b> (₹{g.subtotal}): {g.lines.map((l) => `${l.itemName} × ${l.quantity}`).join(", ")}
                            </div>
                          ))}
                        </div>
                        <div className="text-base font-bold text-emerald-950">कुल: ₹{m.comparison.splitTotal}</div>
                        {!m.orderSent && (
                          <button
                            disabled={busy}
                            onClick={() => confirmOrder(m.id, "split", m.comparison!)}
                            className="w-full py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer inline-flex items-center justify-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> हाँ, बँटा ऑर्डर भेजें
                          </button>
                        )}
                      </div>
                    )}
                    {m.orderSent && (
                      <div className="sm:col-span-2 text-xs font-bold text-emerald-800 bg-emerald-100 rounded-xl px-3 py-2">
                        ✓ ऑर्डर पुष्टि होकर होलसेलर डैशबोर्ड पर भेजा जा चुका है।
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Quick prompts (category-aware) */}
          <div className="px-3 py-2 bg-slate-50 border-t border-line flex gap-1.5 overflow-x-auto no-scrollbar">
            {(lang === "en"
              ? ["Dolo 650 10 strips arrived", "Show expiry alerts", "Show stock", "Crocin wholesale rate"]
              : bizProfile.quickPromptsHi
            ).map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => sendChat(chip)}
                className="shrink-0 text-[11px] bg-white border border-slate-200 rounded-full px-3 py-1 font-medium cursor-pointer hover:border-[#0A5A72]"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Sleek Compact Voice + Chat Bar */}
          <div className="p-3 bg-white border-t border-line space-y-2">
            {listening && (
              <div className="flex items-center justify-center gap-2 text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl py-1.5 px-3">
                <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping" />
                सुन रहा हूँ... हिंदी (hi-IN) में बोलें
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChat(input);
              }}
              className="w-full flex items-center gap-2 bg-[#F3F8F9] border border-[#D4E6EC] rounded-2xl p-1.5"
            >
              <button
                type="button"
                onClick={toggleMic}
                title={listening ? "सुनना बंद करें" : "माइक से बोलें"}
                aria-label={listening ? "सुनना बंद करें" : "बोलकर बताएं"}
                className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 transition cursor-pointer ${
                  listening
                    ? "bg-rose-600 animate-pulse ring-4 ring-rose-100"
                    : "bg-[#0F766E] hover:bg-[#0B5D56]"
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t("यहाँ लिखकर पूछें या माइक दबाकर बोलें...", "Type your question or tap mic to speak...")}
                className="flex-1 min-w-0 bg-transparent px-2 py-2 text-sm outline-none text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => {
                  setVoiceEnabled((v) => {
                    if (v) getVoiceTts().stop();
                    return !v;
                  });
                }}
                title={voiceEnabled ? "बोलकर जवाब बंद करें" : "बोलकर जवाब चालू करें"}
                className={`px-2.5 py-2 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer transition inline-flex items-center gap-1 ${
                  voiceEnabled
                    ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                }`}
              >
                {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{voiceEnabled ? t("आवाज़ चालू", "Voice On") : t("आवाज़ बंद", "Voice Off")}</span>
              </button>
              <button
                type="submit"
                disabled={busy}
                className="p-3 rounded-2xl bg-slate-900 text-white cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: Stock */}
      {tab === "stock" && (
        <div className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm">मेरा स्टॉक ({stock.length} सामान)</h2>
            {briefing && (
              <span className="text-[11px] text-amber-800 font-semibold">
                कम: {briefing.lowStock.length} • खत्म: {briefing.outOfStock.length}
              </span>
            )}
          </div>
          <div className="divide-y divide-line">
            {stock.map((s) => {
              const isLow = s.quantity !== null && s.quantity > 0 && s.quantity <= lowThreshold;
              const isOut = s.quantity === 0;
              return (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">
                      {s.nameHi} <span className="font-normal text-muted">({s.sizeLabel})</span>
                    </div>
                    {s.imageLicense && (
                      <div className="text-[10px] text-slate-400">फ़ोटो: {s.imageSource} ({s.imageLicense})</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                      isOut ? "bg-red-100 text-red-700" : isLow ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
                    }`}>
                      {s.quantity === null ? "उपलब्ध" : isOut ? "खत्म" : `${s.quantity} बचा`}
                    </span>
                    <button
                      onClick={async () => {
                        const next = s.quantity === null ? 5 : Math.max(0, s.quantity - 1);
                        await fetch("/api/shop/manage", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "upsert_stock", catalogItemId: s.catalogItemId, quantity: next }),
                        });
                        await loadWorkspace();
                      }}
                      className="w-7 h-7 rounded-lg border border-slate-300 font-bold cursor-pointer"
                    >
                      −
                    </button>
                    <button
                      onClick={async () => {
                        const next = s.quantity === null ? 1 : s.quantity + 1;
                        await fetch("/api/shop/manage", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "upsert_stock", catalogItemId: s.catalogItemId, quantity: next }),
                        });
                        await loadWorkspace();
                      }}
                      className="w-7 h-7 rounded-lg border border-slate-300 font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: Service / Clinic / Wellness Profile & Rate Card */}
      {tab === "services" && (
        <div className="bg-white rounded-3xl border border-line shadow-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-base">{bizProfile.servicesTabLabelHi}</h2>
              <p className="text-xs text-muted">
                यह जानकारी सीधे आपकी पब्लिक प्रोफ़ाइल ({shop.publicShopUrl}) पर दिखेगी — किराना स्टॉक के बजाय आपकी सेवाएँ व रेट।
              </p>
            </div>
            <Link
              href={shop.publicShopUrl}
              target="_blank"
              className="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-bold"
            >
              प्रोफ़ाइल देखें →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">{bizProfile.feeLabelHi} (₹)</label>
              <input
                type="number"
                min={0}
                value={svcProfile.visitingFee ?? ""}
                onChange={(e) =>
                  setSvcProfile({ ...svcProfile, visitingFee: e.target.value ? Number(e.target.value) : null })
                }
                placeholder="जैसे: 200"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">अनुभव / योग्यता</label>
              <input
                value={svcProfile.experienceYears}
                onChange={(e) => setSvcProfile({ ...svcProfile, experienceYears: e.target.value })}
                placeholder="जैसे: 8 साल का अनुभव / MBBS, MD"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">विशेषता / काम</label>
              <input
                value={svcProfile.specialization}
                onChange={(e) => setSvcProfile({ ...svcProfile, specialization: e.target.value })}
                placeholder="जैसे: नल फिटिंग, मोटर व टंकी रिपेयर"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">सेवा क्षेत्र (इलाके)</label>
              <input
                value={svcProfile.serviceAreas}
                onChange={(e) => setSvcProfile({ ...svcProfile, serviceAreas: e.target.value })}
                placeholder="अपना इलाका लिखें"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="border-t border-line pt-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-xs text-slate-800">सेवाओं और रेट की सूची जोड़ें</h3>
              {(() => {
                const preset = getServicePreset(shop.category);
                if (!preset) return null;
                return (
                  <button
                    type="button"
                    onClick={() =>
                      setSvcProfile((p) => ({
                        ...p,
                        servicesList: [
                          ...p.servicesList,
                          ...preset.items
                            .filter((pi) => !p.servicesList.some((x) => x.name === pi.name))
                            .map((pi) => ({
                              id: pi.id,
                              name: pi.name,
                              rate: "",
                              note: pi.unit,
                            })),
                        ],
                      }))
                    }
                    className="px-3 py-1.5 rounded-xl bg-sky-50 text-sky-900 text-xs font-bold border border-sky-200"
                  >
                    + {preset.labelHi} प्रीसेट से जोड़ें
                  </button>
                );
              })()}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={newSvcName}
                onChange={(e) => setNewSvcName(e.target.value)}
                placeholder="सेवा का नाम (जैसे: नल बदलना / AC सर्विस)"
                className="flex-1 min-w-[180px] rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                value={newSvcRate}
                onChange={(e) => setNewSvcRate(e.target.value)}
                placeholder="रेट (जैसे: ₹300)"
                className="w-32 rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newSvcName.trim()) return;
                  setSvcProfile((p) => ({
                    ...p,
                    servicesList: [
                      ...p.servicesList,
                      { id: `svc_${Date.now()}`, name: newSvcName.trim(), rate: newSvcRate.trim() || "कॉल पर" },
                    ],
                  }));
                  setNewSvcName("");
                  setNewSvcRate("");
                }}
                className="px-3.5 py-2 rounded-xl bg-[#0A5A72] text-white text-xs font-bold cursor-pointer"
              >
                + जोड़ें
              </button>
            </div>
            {svcProfile.servicesList.length > 0 && (
              <div className="divide-y divide-line border border-line rounded-2xl px-3">
                {svcProfile.servicesList.map((item) => (
                  <div key={item.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">{item.name}</span>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-teal-700">{item.rate}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSvcProfile((p) => ({
                            ...p,
                            servicesList: p.servicesList.filter((x) => x.id !== item.id),
                          }))
                        }
                        className="text-rose-600 font-bold cursor-pointer"
                      >
                        हटाएँ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={async () => {
              const res = await fetch("/api/shop/manage", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "update_service_profile", ...svcProfile }),
              });
              if (res.ok) {
                flash("सेवा प्रोफ़ाइल और रेट कार्ड सेव हो गया!");
                await loadWorkspace();
              }
            }}
            className="w-full py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold cursor-pointer"
          >
            प्रोफ़ाइल व रेट सेव करें
          </button>
        </div>
      )}

      {/* TAB: Pharmacy-grade Billing, Batches, GST, Purchase, Import & H1 */}
      {tab === "pharmacy" && (
        <div className="space-y-3">
          {isMedicalShopCategory(shop.category) && (
            <div className="flex items-center justify-between px-4 py-2 rounded-2xl bg-rose-50 border border-rose-200 text-xs">
              <span className="font-semibold text-rose-900">
                {showAllCatalog ? "सभी कैटेगरी के आइटम दिख रहे हैं" : "केवल मेडिकल / फ़ार्मेसी आइटम दिख रहे हैं"}
              </span>
              <button
                type="button"
                onClick={() => setShowAllCatalog((v) => !v)}
                className="font-bold text-rose-700 underline cursor-pointer"
              >
                {showAllCatalog ? "सिर्फ़ मेडिकल दिखाएँ" : "सभी कैटलॉग दिखाएँ"}
              </button>
            </div>
          )}
          <PharmacyPanel catalog={scopedCatalog.map((c) => ({ id: c.id, nameHi: c.nameHi, mrp: c.mrp }))} />
        </div>
      )}

      {/* TAB: Incoming Customer Packing Lists */}
      {tab === "customerLists" && (
        <div className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-sm">ग्राहकों से आई पैकिंग लिस्ट ({customerLists.length})</h2>
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              className="text-xs font-bold text-[#0A5A72] cursor-pointer"
            >
              रिफ्रेश
            </button>
          </div>
          {customerLists.length === 0 ? (
            <p className="text-xs text-muted">
              अभी किसी ग्राहक ने पैकिंग लिस्ट नहीं भेजी है। ग्राहक /search पर लिस्ट बनाकर सीधे आपकी दुकान को भेज सकते हैं।
            </p>
          ) : (
            <div className="space-y-3">
              {customerLists.map((l) => (
                <div key={l.id} className="p-3.5 rounded-2xl border border-line text-xs space-y-2">
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{l.buyerName}</div>
                      <div className="text-muted">
                        📞 {l.buyerPhone} • {l.fulfillment === "delivery" ? "🛵 डिलीवरी" : "🚶 पिकअप"} • ⏱ {l.eta}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold text-[10.5px] ${
                        l.status === "ready"
                          ? "bg-emerald-100 text-emerald-800"
                          : l.status === "packing"
                          ? "bg-amber-100 text-amber-800"
                          : l.status === "rejected"
                          ? "bg-red-100 text-red-700"
                          : l.status === "completed"
                          ? "bg-slate-200 text-slate-700"
                          : "bg-sky-100 text-sky-800"
                      }`}
                    >
                      {l.status === "sent"
                        ? "नई आई"
                        : l.status === "accepted"
                        ? "मंज़ूर"
                        : l.status === "packing"
                        ? "पैकिंग चालू"
                        : l.status === "ready"
                        ? "तैयार है"
                        : l.status === "completed"
                        ? "दे दिया"
                        : "अस्वीकृत"}
                    </span>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-2.5 text-slate-800 whitespace-pre-wrap">
                    {l.rawList}
                  </div>
                  {l.note && <div className="text-slate-600">नोट: {l.note}</div>}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {l.status === "sent" && (
                      <button
                        type="button"
                        onClick={() => void updateCustomerListStatus(l.id, "accepted", "लिस्ट मिल गई, जल्द पैक कर रहे हैं।")}
                        className="px-3 py-1.5 rounded-xl bg-sky-700 text-white font-bold cursor-pointer"
                      >
                        मंज़ूर करें
                      </button>
                    )}
                    {(l.status === "sent" || l.status === "accepted") && (
                      <button
                        type="button"
                        onClick={() => void updateCustomerListStatus(l.id, "packing", "सामान पैक किया जा रहा है।")}
                        className="px-3 py-1.5 rounded-xl bg-amber-600 text-white font-bold cursor-pointer"
                      >
                        पैकिंग शुरू
                      </button>
                    )}
                    {(l.status === "accepted" || l.status === "packing") && (
                      <button
                        type="button"
                        onClick={() => void updateCustomerListStatus(l.id, "ready", "आपका सामान पैक होकर तैयार है, आ जाइए!")}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        तैयार है ✓
                      </button>
                    )}
                    {l.status === "ready" && (
                      <button
                        type="button"
                        onClick={() => void updateCustomerListStatus(l.id, "completed", "धन्यवाद!")}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold cursor-pointer"
                      >
                        दे दिया
                      </button>
                    )}
                    {(l.status === "sent" || l.status === "accepted") && (
                      <button
                        type="button"
                        onClick={() => void updateCustomerListStatus(l.id, "rejected", "अभी कुछ सामान उपलब्ध नहीं है।")}
                        className="px-3 py-1.5 rounded-xl border border-red-200 text-red-700 font-bold cursor-pointer"
                      >
                        मना करें
                      </button>
                    )}
                    <a
                      href={`https://wa.me/${l.buyerPhone}?text=${encodeURIComponent(
                        `नमस्ते ${l.buyerName}, मेडिकल पर आपकी पैकिंग लिस्ट मिल गई है।`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-[#128C7E] text-white font-bold"
                    >
                      WhatsApp
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Orders */}
      {tab === "orders" && (
        <div className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3">
          <h2 className="font-bold text-sm">मेरे थोक ऑर्डर ({orders.length})</h2>
          {orders.length === 0 ? (
            <p className="text-xs text-muted">अभी कोई ऑर्डर नहीं भेजा गया। असिस्टेंट से बोलकर ऑर्डर करें।</p>
          ) : (
            <div className="space-y-2.5">
              {orders.map((o) => (
                <div key={o.id} className="p-3 rounded-2xl border border-line text-xs space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-900">{o.wholesalerName}</span>
                    <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                      o.status === "accepted" ? "bg-emerald-100 text-emerald-800"
                      : o.status === "rejected" ? "bg-red-100 text-red-700"
                      : o.status === "delivered" ? "bg-teal-100 text-teal-800"
                      : "bg-amber-100 text-amber-800"
                    }`}>
                      {o.status === "accepted" ? "मंज़ूर" : o.status === "rejected" ? "मना" : o.status === "delivered" ? "डिलीवर" : "भेजा गया"}
                    </span>
                  </div>
                  <div className="text-slate-600">{o.lines.map((l) => `${l.itemName} × ${l.quantity} (@₹${l.rate})`).join(", ")}</div>
                  {o.rejectionReason && (
                    <div className="text-red-700 inline-flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> कारण: {o.rejectionReason}
                    </div>
                  )}
                  <div className="font-bold text-slate-900">कुल: ₹{o.total}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Nearby Wholesalers */}
      {tab === "wholesalers" && (
        <div className="space-y-3">
          {wholesalers.map((w) => (
            <div key={w.id} className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-2 text-xs">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">{w.name}</h3>
                  <p className="text-muted">{w.area} • {w.distanceKm} km • न्यूनतम ₹{w.minOrder}</p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 font-bold text-[10px]">
                  {w.delivers ? "डिलीवरी है" : "पिकअप"}
                </span>
              </div>
              <div className="divide-y divide-line">
                {w.freshRates.length === 0 ? (
                  <p className="text-muted py-1">पिछले 2 दिन का कोई ताज़ा रेट उपलब्ध नहीं।</p>
                ) : (
                  w.freshRates.map((r) => (
                    <div key={r.id} className="py-1.5 flex justify-between">
                      <span>{r.itemName} ({r.packSize})</span>
                      <span className="font-bold text-slate-900">₹{r.rate} <span className="text-[10px] font-normal text-muted">({r.validOn})</span></span>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4b: Documents & Compliance */}
      {tab === "documents" && (
        <div className="space-y-4">
          {reminders && reminders.messagesHi.length > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 text-xs text-amber-950 space-y-1">
              {reminders.messagesHi.map((m, i) => (
                <div key={i}>• {m}</div>
              ))}
            </div>
          )}

          {/* Category-based suggestions */}
          <div className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-2.5">
            <h2 className="font-bold text-sm flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700" />
              सुझाए गए लाइसेंस व सर्टिफ़िकेट ({shop.category})
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {docSuggestions.map((s) => (
                <button
                  key={s.docType}
                  type="button"
                  onClick={() =>
                    setDocForm((p) => ({
                      ...p,
                      docType: s.docType,
                      title: s.labelHi,
                      issuingAuthority: s.issuingAuthorityHi,
                    }))
                  }
                  className="text-xs px-3 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-teal-900 font-semibold cursor-pointer hover:bg-teal-100"
                >
                  + {s.labelHi}
                </button>
              ))}
            </div>
          </div>

          {/* Medical shop pharmacist info */}
          {isMedical && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch("/api/shop/documents", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "update_pharmacist",
                    pharmacistName,
                    pharmacistRegNo,
                  }),
                });
                if (!res.ok) {
                  const err = (await res.json().catch(() => ({}))) as { error?: string };
                  flash(err.error || "फ़ार्मासिस्ट विवरण सेव नहीं हो सका।");
                  return;
                }
                if (pharmacistPhotoFile) {
                  const fd = new FormData();
                  fd.append("action", "upload_pharmacist_photo");
                  fd.append("pharmacistPhoto", pharmacistPhotoFile);
                  const photoRes = await fetch("/api/shop/documents", { method: "POST", body: fd });
                  if (!photoRes.ok) {
                    const err = (await photoRes.json().catch(() => ({}))) as { error?: string };
                    flash(err.error || "फ़ार्मासिस्ट फ़ोटो अपलोड नहीं हो सकी।");
                    return;
                  }
                  setPharmacistPhotoFile(null);
                }
                flash("फ़ार्मासिस्ट विवरण सेव हो गया।");
                await loadWorkspace();
              }}
              className="bg-teal-50/70 rounded-3xl border border-teal-200 p-4 space-y-2.5 text-xs"
            >
              <h3 className="font-bold text-sm text-teal-950">मेडिकल दुकान: फ़ार्मासिस्ट विवरण</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={pharmacistName}
                  onChange={(e) => setPharmacistName(e.target.value)}
                  placeholder="फ़ार्मासिस्ट का नाम"
                  className="rounded-xl border border-teal-300 bg-white px-3 py-2"
                />
                <input
                  value={pharmacistRegNo}
                  onChange={(e) => setPharmacistRegNo(e.target.value)}
                  placeholder="रजिस्ट्रेशन नंबर"
                  className="rounded-xl border border-teal-300 bg-white px-3 py-2 font-mono"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {pharmacistPhotoUrl && (
                  <img
                    src={pharmacistPhotoUrl}
                    alt="फ़ार्मासिस्ट फ़ोटो"
                    className="w-12 h-12 rounded-xl object-cover border border-teal-300 bg-white"
                  />
                )}
                <label className="flex-1 min-w-[200px] block">
                  <span className="block text-[11px] font-semibold text-teal-900 mb-1">
                    फ़ार्मासिस्ट की फ़ोटो (JPG/PNG/WebP, अधिकतम 2 MB)
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setPharmacistPhotoFile(e.target.files?.[0] || null)}
                    className="block w-full text-[11px] text-teal-900 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-teal-700 file:text-white file:font-semibold"
                  />
                </label>
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-teal-700 text-white font-bold cursor-pointer">
                फ़ार्मासिस्ट विवरण सेव करें
              </button>
            </form>
          )}

          {/* Upload Form */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData();
              fd.set("docType", docForm.docType);
              fd.set("title", docForm.title);
              fd.set("docNumber", docForm.docNumber);
              fd.set("issuingAuthority", docForm.issuingAuthority);
              fd.set("issuedOn", docForm.issuedOn);
              fd.set("validTill", docForm.validTill);
              fd.set("isPublic", String(docForm.isPublic));
              if (docFile) fd.set("file", docFile);

              const res = await fetch("/api/shop/documents", { method: "POST", body: fd });
              const d = (await res.json()) as { ok?: boolean; error?: string; blockedPublicReason?: string | null };
              if (res.ok && d.ok) {
                flash(d.blockedPublicReason || "दस्तावेज़ निजी स्टोरेज में सेव हो गया।");
                setDocForm({ docType: "fssai", title: "", docNumber: "", issuingAuthority: "", issuedOn: "", validTill: "", isPublic: true });
                setDocFile(null);
                await loadWorkspace();
              } else {
                flash(d.error || "दस्तावेज़ सेव नहीं हुआ");
              }
            }}
            className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3 text-xs"
          >
            <h3 className="font-bold text-sm">नया दस्तावेज़ / लाइसेंस जोड़ें</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input required placeholder="दस्तावेज़ का नाम" value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
              <input required placeholder="लाइसेंस / सर्टिफ़िकेट नंबर" value={docForm.docNumber} onChange={(e) => setDocForm({ ...docForm, docNumber: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 font-mono" />
              <input placeholder="जारी करने वाला विभाग" value={docForm.issuingAuthority} onChange={(e) => setDocForm({ ...docForm, issuingAuthority: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
              <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={(e) => setDocFile(e.target.files?.[0] || null)} className="rounded-xl border border-slate-300 px-3 py-1.5" />
              <label className="space-y-0.5">
                <span className="text-[11px] text-muted">जारी तारीख</span>
                <input type="date" value={docForm.issuedOn} onChange={(e) => setDocForm({ ...docForm, issuedOn: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] text-muted">समाप्ति तारीख</span>
                <input type="date" value={docForm.validTill} onChange={(e) => setDocForm({ ...docForm, validTill: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
              </label>
            </div>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input type="checkbox" checked={docForm.isPublic} onChange={(e) => setDocForm({ ...docForm, isPublic: e.target.checked })} />
              मेरी पब्लिक शॉप पर दिखाएँ (आधार/PAN अपने-आप निजी ही रहते हैं)
            </label>
            <div>
              <button type="submit" className="px-4 py-2.5 rounded-2xl bg-teal-600 text-white font-bold cursor-pointer">
                दस्तावेज़ सेव करें
              </button>
            </div>
          </form>

          {/* Saved Documents */}
          <div className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-2.5">
            <h3 className="font-bold text-sm">मेरे दस्तावेज़ ({docs.length})</h3>
            {docs.length === 0 ? (
              <p className="text-xs text-muted">अभी कोई दस्तावेज़ नहीं जोड़ा गया।</p>
            ) : (
              docs.map((doc) => (
                <div key={doc.id} className="p-3 rounded-2xl border border-line flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">
                      {doc.title}{" "}
                      <span className={`ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${doc.verifiedAt ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>
                        {doc.statusLabelHi}
                      </span>
                    </div>
                    <div className="text-muted font-mono text-[11px]">{doc.docNumber} • {doc.issuingAuthority}</div>
                    {doc.validTill && <div className="text-muted text-[11px]">वैधता: {doc.validTill}</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    {doc.isSensitivePrivate ? (
                      <span className="px-2 py-1 rounded-lg bg-red-50 text-red-700 font-bold text-[10px]">सदैव निजी</span>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch("/api/shop/documents", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "toggle_public", docId: doc.id, isPublic: !doc.isPublic }),
                          });
                          await loadWorkspace();
                        }}
                        className={`px-2.5 py-1 rounded-lg font-bold text-[10px] cursor-pointer ${doc.isPublic ? "bg-teal-100 text-teal-800" : "bg-slate-100 text-slate-600"}`}
                      >
                        {doc.isPublic ? "पब्लिक" : "निजी"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/shop/documents", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "delete", docId: doc.id }),
                        });
                        await loadWorkspace();
                      }}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                      title="हटाएँ"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Add from Master Catalog OR Manual Custom Item Form */}
      {tab === "add" && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-sm">
                {isMedicalShopCategory(shop.category) && !showAllCatalog
                  ? "मेडिकल / फ़ार्मेसी कैटलॉग से जोड़ें"
                  : "मास्टर कैटलॉग से जोड़ें"}
              </h2>
              {isMedicalShopCategory(shop.category) && (
                <button
                  type="button"
                  onClick={() => setShowAllCatalog((v) => !v)}
                  className="text-[11px] font-bold text-[#0A5A72] underline cursor-pointer"
                >
                  {showAllCatalog ? "सिर्फ़ मेडिकल दिखाएँ" : "सभी आइटम दिखाएँ"}
                </button>
              )}
            </div>
            <input
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="नाम, ब्रांड या बारकोड से खोजें..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="max-h-56 overflow-y-auto divide-y divide-line">
              {filteredCatalog.slice(0, 20).map((c) => (
                <div key={c.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold">{c.nameHi} ({c.sizeValue} {c.sizeUnit})</div>
                    <div className="text-[11px] text-muted">
                      {c.brand} {c.mrp !== null ? `• MRP ₹${c.mrp}` : "• MRP दर्ज नहीं"}
                      {c.imageLicense ? ` • ${c.imageSource} (${c.imageLicense})` : ""}
                    </div>
                  </div>
                  <button
                    onClick={() => addFromCatalog(c.id, null)}
                    className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-bold cursor-pointer shrink-0"
                  >
                    + जोड़ें
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch("/api/shop/manage", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "add_custom_item",
                  nameHi: customItem.nameHi,
                  brand: customItem.brand,
                  category: customItem.category,
                  sizeValue: Number(customItem.sizeValue) || 1,
                  sizeUnit: customItem.sizeUnit,
                  mrp: customItem.mrp ? Number(customItem.mrp) : null,
                  barcode: customItem.barcode || null,
                  quantity: customItem.quantity === "" ? null : Number(customItem.quantity),
                  price: customItem.price ? Number(customItem.price) : null,
                }),
              });
              if (res.ok) {
                flash("नया सामान हाथ से जोड़ दिया गया!");
                setCustomItem({ nameHi: "", brand: "", category: "General", sizeValue: 1, sizeUnit: "pcs", mrp: "", barcode: "", quantity: "10", price: "" });
                await loadWorkspace();
              }
            }}
            className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-3"
          >
            <h2 className="font-bold text-sm">हाथ से नया सामान जोड़ें (जो कैटलॉग में न हो)</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <input required placeholder="सामान का नाम" value={customItem.nameHi} onChange={(e) => setCustomItem({ ...customItem, nameHi: e.target.value })} className="col-span-2 sm:col-span-1 rounded-xl border border-slate-300 px-3 py-2" />
              <input placeholder="ब्रांड" value={customItem.brand} onChange={(e) => setCustomItem({ ...customItem, brand: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
              <input placeholder="बारकोड (वैकल्पिक)" value={customItem.barcode} onChange={(e) => setCustomItem({ ...customItem, barcode: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
              <input type="number" step="0.01" placeholder="साइज़ (जैसे 500)" value={customItem.sizeValue} onChange={(e) => setCustomItem({ ...customItem, sizeValue: Number(e.target.value) })} className="rounded-xl border border-slate-300 px-3 py-2" />
              <select value={customItem.sizeUnit} onChange={(e) => setCustomItem({ ...customItem, sizeUnit: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2">
                <option value="g">g</option>
                <option value="kg">kg</option>
                <option value="ml">ml</option>
                <option value="l">l</option>
                <option value="pcs">pcs</option>
              </select>
              <input type="number" placeholder="MRP (खाली छोड़ सकते हैं)" value={customItem.mrp} onChange={(e) => setCustomItem({ ...customItem, mrp: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="मात्रा (स्टॉक)" value={customItem.quantity} onChange={(e) => setCustomItem({ ...customItem, quantity: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="बिक्री कीमत ₹" value={customItem.price} onChange={(e) => setCustomItem({ ...customItem, price: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2" />
            </div>
            <button type="submit" className="px-4 py-2.5 rounded-2xl bg-teal-600 text-white text-xs font-bold cursor-pointer">
              सामान सेव करें
            </button>
          </form>
        </div>
      )}

      {/* TAB 6: Settings */}
      {tab === "settings" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch("/api/shop/manage", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "update_settings", openingTime, lowStockThreshold: Number(lowThreshold) }),
              });
              if (res.ok) {
                flash(`सेटिंग्स सेव हो गईं। रोज़ ${openingTime} पर असिस्टेंट बोलकर स्टॉक बताएगा।`);
                await loadWorkspace();
              }
            }}
            className="bg-white rounded-3xl border border-line shadow-card p-5 space-y-4"
          >
            <h2 className="font-bold text-base">दुकान सेटिंग्स</h2>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">दुकान खुलने का समय (रोज़ स्टॉक ब्रीफ़िंग)</label>
              <input
                type="time"
                value={openingTime}
                onChange={(e) => setOpeningTime(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
              <p className="text-[11px] text-muted">
                ऐप खुला होने पर असिस्टेंट बोलकर बताएगा। ब्राउज़र बंद होने पर यही संदेश WhatsApp से भेजा जाएगा (`/api/cron/morning-briefing`)।
              </p>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">कम स्टॉक अलर्ट सीमा (इकाई)</label>
              <input
                type="number"
                min={1}
                max={100}
                value={lowThreshold}
                onChange={(e) => setLowThreshold(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
            </div>
            <button type="submit" className="w-full py-3 rounded-2xl bg-slate-900 text-white text-sm font-bold cursor-pointer">
              सेटिंग्स सेव करें
            </button>
          </form>

          <div className="bg-white rounded-3xl border border-line shadow-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-base">पब्लिक पेज का डिज़ाइन (10 टेम्पलेट)</h2>
                <p className="text-[11px] text-muted">हर डिज़ाइन का लेआउट, रंग और फ़ॉन्ट अलग है। लाइसेंस की जानकारी हर डिज़ाइन में दिखती है।</p>
              </div>
              <Link
                href={shop.publicShopUrl}
                target="_blank"
                className="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-bold shrink-0"
              >
                पेज देखें →
              </Link>
            </div>
            <TemplatePicker
              category={shop.category}
              value={uiTheme}
              savingId={savingTheme}
              previewHref={shop.publicShopUrl}
              onPick={async (id) => {
                const prev = uiTheme;
                setUiTheme(id);
                setSavingTheme(id);
                try {
                  const res = await fetch("/api/shop/manage", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "update_ui_theme", uiTheme: id }),
                  });
                  if (res.ok) {
                    const th = getTemplatesForCategory(shop.category).find((x) => x.id === id);
                    flash(`डिज़ाइन "${th?.labelHi || id}" सेव हो गया!`);
                  } else {
                    setUiTheme(prev);
                    flash("डिज़ाइन सेव नहीं हुआ, दोबारा कोशिश करें।");
                  }
                } catch {
                  setUiTheme(prev);
                  flash("नेटवर्क समस्या, डिज़ाइन सेव नहीं हुआ।");
                } finally {
                  setSavingTheme(null);
                }
              }}
            />
          </div>
        </div>
      )}

      {/* First-open QR Code & Optional Custom Domain Modal */}
      {showQrModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 overflow-y-auto"
        >
          <div className="w-full max-w-md bg-white rounded-3xl p-5 shadow-lift space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-bold text-lg text-slate-900">आपकी शॉप का स्थायी QR कोड</h2>
                <p className="text-xs text-muted">
                  पब्लिक शॉप: <a href={shop.publicShopUrl} target="_blank" rel="noreferrer" className="text-teal-700 font-semibold underline">{shop.publicShopUrl}</a>
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setShowQrModal(false);
                  await fetch("/api/shop/domain", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "dismiss_qr_onboarding" }),
                  });
                }}
                className="text-xs font-bold text-slate-500 hover:text-slate-900 px-2 py-1 cursor-pointer"
              >
                बंद करें
              </button>
            </div>

            <div className="text-center space-y-2 bg-teal-50/60 rounded-2xl p-4 border border-teal-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/api/shop/qr?format=png" alt={`QR ${shop.name}`} className="mx-auto w-48 h-48 rounded-2xl bg-white p-2 border border-line" />
              <div className="text-[11px] text-slate-600 font-mono break-all">{shop.permanentQrUrl}</div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                <a
                  href="/api/shop/qr?format=png&download=1"
                  download
                  className="inline-flex items-center justify-center gap-1 py-2.5 rounded-xl bg-slate-900 text-white font-bold"
                >
                  <Download className="w-3.5 h-3.5" /> PNG डाउनलोड
                </a>
                <a
                  href="/api/shop/qr?format=pdf"
                  download
                  className="inline-flex items-center justify-center gap-1 py-2.5 rounded-xl bg-teal-600 text-white font-bold"
                >
                  <Download className="w-3.5 h-3.5" /> प्रिंट PDF
                </a>
              </div>
              <p className="text-[10px] text-muted">
                यह QR हमारे स्थायी लिंक पर जाता है — डोमेन बदलने पर भी पुराना छपा हुआ QR चलता रहेगा।
              </p>
            </div>

            {/* Optional Custom Domain Question */}
            <div className="bg-teal-50/70 rounded-2xl border border-teal-200 p-4 space-y-2.5 text-xs">
              <div className="font-bold text-teal-950 flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-teal-700" />
                क्या आप अपनी शॉप अपने डोमेन पर चलाना चाहते हैं?
              </div>
              {!wantsDomain && !shop.customDomain ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setWantsDomain(true)}
                    className="px-3.5 py-2 rounded-xl bg-teal-700 text-white font-bold cursor-pointer"
                  >
                    हाँ, डोमेन जोड़ना है
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setShowQrModal(false);
                      await fetch("/api/shop/domain", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "dismiss_qr_onboarding" }),
                      });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white border border-teal-300 text-teal-900 font-semibold cursor-pointer"
                  >
                    अभी नहीं
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      value={domainInput}
                      onChange={(e) => setDomainInput(e.target.value)}
                      placeholder="guptakirana.in"
                      className="flex-1 rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        setDomainMsg("");
                        const res = await fetch("/api/shop/domain", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "save_domain", domain: domainInput }),
                        });
                        const d = (await res.json()) as { ok?: boolean; error?: string; dnsInstructions?: DnsInstructions };
                        if (res.ok && d.ok && d.dnsInstructions) {
                          setDnsInstructions(d.dnsInstructions);
                          setDomainMsg("डोमेन सेव हुआ — नीचे दिए DNS निर्देश सेट करके 'जाँचें' दबाएँ।");
                        } else {
                          setDomainMsg(d.error || "Failed");
                        }
                      }}
                      className="px-3 py-2 rounded-xl bg-teal-700 text-white font-bold cursor-pointer shrink-0"
                    >
                      सेव करें
                    </button>
                  </div>

                  {dnsInstructions && (
                    <div className="bg-white rounded-xl border border-teal-200 p-3 space-y-1 text-[11px] text-slate-700">
                      {dnsInstructions.instructionsHi.map((line, i) => (
                        <div key={i}>{line}</div>
                      ))}
                      <div className="pt-1 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch("/api/shop/domain", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "check_dns", domain: dnsInstructions.domain }),
                            });
                            const d = (await res.json()) as { result?: { messageHi: string } };
                            if (d.result?.messageHi) setDomainMsg(d.result.messageHi);
                            await loadWorkspace();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                        >
                          जाँचें (Verify DNS)
                        </button>
                      </div>
                    </div>
                  )}
                  {domainMsg && <p className="text-[11px] font-semibold text-teal-900">{domainMsg}</p>}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
        </div>
        );
      })()}
    </DashboardShell>
  );
}
