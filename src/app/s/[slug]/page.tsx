"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Phone,
  MessageCircle,
  MapPin,
  Clock,
  Truck,
  ShieldCheck,
  FileCheck2,
  ExternalLink,
  Stethoscope,
  Search,
  ShoppingBag,
  Sparkles,
  Settings,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { SHOP_THEMES, type ShopUiTheme } from "@/lib/shop-themes";
import { getBusinessProfile, type ShopServiceProfile } from "@/config/business-profiles";
import { getCategoryConfig } from "@/config/categories";
import { getDocTypeLabelHi } from "@/config/compliance";
import { canBook, resolveEffectiveBookingSpec } from "@/lib/bookings/availability";
import { canBookAppointments, type DoctorScheduleProfile } from "@/lib/appointments/slots";
import { PUBLIC_SECTION_REGISTRY, formatCleanAddress, formatHoursHi } from "@/components/public/PublicSections";
import { BookingSheet, type BookableResourceOption } from "@/components/public/BookingSheet";
import { AppointmentSheet, type AppointmentDoctorOption } from "@/components/public/AppointmentSheet";
import type { PilotFeatureFlags } from "@/lib/features";
import type { ShopBookingItem } from "@/lib/types";

interface PublicShopData {
  unavailable?: boolean;
  messageHi?: string;
  isOwner?: boolean;
  isOwnerPreview?: boolean;
  previewMessageHi?: string | null;
  shop: {
    id: string;
    slug: string;
    name: string;
    category: string;
    address: string;
    area: string;
    pincode: string | null;
    phone: string;
    location: { lat: number; lng: number };
    openingHours: string;
    openNow: boolean;
    homeDelivery: boolean;
    deliveryRadiusKm: number;
    customDomain: string | null;
    permanentQrUrl: string;
    uiTheme?: ShopUiTheme;
    categoryId?: string;
    status?: string;
    planStatus?: string;
    profile?: Record<string, unknown>;
    liveStatus?: Record<string, unknown>;
    liveStatusUpdatedAt?: string | null;
    verifiedBadges?: string[];
    rating?: number | null;
    reviewsCount?: number;
    serviceProfile?: ShopServiceProfile | null;
  };
  featureFlags?: Partial<PilotFeatureFlags>;
  availableItems: Array<{
    catalogItemId: string;
    nameHi: string;
    nameEn: string;
    size: string;
    category: string;
    price: number | null;
    mrp: number | null;
    maybeAvailable: boolean;
    lastUpdatedHi: string;
    lastUpdatedEn: string;
  }>;
  reviews?: Array<{ id: string; rating: number; comment: string | null; createdAt: string }>;
  documents: Array<{
    id: string;
    docType: string;
    title: string;
    docNumber: string;
    issuingAuthority: string;
    issuedOn: string | null;
    validTill: string | null;
    hasFile: boolean;
    fileUrl: string | null;
    verified: boolean;
    statusLabelHi: string;
    statusLabelEn: string;
  }>;
  medicalInfo: {
    enabled: boolean;
    pharmacistName: string | null;
    pharmacistRegNo: string | null;
    pharmacistPhotoUrl?: string | null;
    pharmacyType?: "retail" | "hospital";
    licenceHolderName?: string | null;
    allowOnlineMedicineOrdering?: boolean;
    hospitalPriceList?: Array<{
      manufacturer: string;
      brandName: string;
      genericName: string;
      ptr: number;
      mrp: number;
      inStock: boolean;
    }> | null;
    lastStockUpdatedAt: string;
    lastStockUpdatedLabel: { hi: string; en: string };
    daysSinceStockUpdate: number;
    weeklyUpdateDue: boolean;
    weeklyStockMaxAgeDays: number;
  } | null;
}

export default function PublicShopPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-stone-500">लोड हो रहा है...</div>}>
      <PublicShopInner />
    </Suspense>
  );
}

function PublicShopInner() {
  const { slug } = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const host = searchParams.get("host");
  const { lang, setLang, t } = useI18n();
  const [data, setData] = useState<PublicShopData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [itemSearch, setItemSearch] = useState("");
  const [activeCatTab, setActiveCatTab] = useState("ALL");
  const [bookingOpen, setBookingOpen] = useState(false);
  const [cartItems, setCartItems] = useState<ShopBookingItem[]>([]);
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [inqName, setInqName] = useState("");
  const [inqPhone, setInqPhone] = useState("");
  const [inqTime, setInqTime] = useState("");
  const [inqNote, setInqNote] = useState("");
  const [inqBusy, setInqBusy] = useState(false);
  const [inqMsg, setInqMsg] = useState("");

  useEffect(() => {
    if (!slug) return;
    const qs = host ? `?host=${encodeURIComponent(host)}` : "";
    fetch(`/api/s/${encodeURIComponent(slug)}${qs}`)
      .then(async (r) => {
        if (!r.ok) {
          setNotFound(true);
          return;
        }
        setData((await r.json()) as PublicShopData);
      })
      .catch(() => setNotFound(true));
  }, [slug, host]);

  const itemCategories = useMemo(() => {
    if (!data?.availableItems) return [];
    return Array.from(new Set(data.availableItems.map((i) => i.category).filter(Boolean)));
  }, [data]);

  const filteredItems = useMemo(() => {
    if (!data?.availableItems) return [];
    const q = itemSearch.trim().toLowerCase();
    return data.availableItems.filter((item) => {
      if (activeCatTab !== "ALL" && item.category !== activeCatTab) return false;
      if (!q) return true;
      return (
        item.nameHi.toLowerCase().includes(q) ||
        item.nameEn.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [data, itemSearch, activeCatTab]);

  if (notFound) {
    return (
      <div className="max-w-md mx-auto mt-10 bg-white rounded-3xl border border-line p-8 text-center space-y-3">
        <div className="text-4xl">🏪</div>
        <h1 className="font-bold text-lg">{t("दुकान का पेज नहीं मिला", "Shop page not found")}</h1>
        <Link href="/shops" className="inline-block px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-bold">
          {t("आस-पास की दुकानें देखें", "Browse nearby shops")}
        </Link>
      </div>
    );
  }

  if (!data) {
    return <div className="p-10 text-center text-stone-500">{t("लोड हो रहा है...", "Loading...")}</div>;
  }

  if (data.unavailable) {
    return (
      <div className="max-w-md mx-auto mt-10 bg-white rounded-3xl border border-amber-200 p-8 text-center space-y-3">
        <div className="text-4xl">⏳</div>
        <h1 className="font-bold text-lg text-stone-900">{data.shop?.name}</h1>
        <p className="text-sm text-amber-900 font-medium">{data.messageHi || t("यह दुकान अभी उपलब्ध नहीं है।", "Currently unavailable.")}</p>
        <Link href="/shops" className="inline-block px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-bold">
          {t("अन्य दुकानें देखें", "Browse other shops")}
        </Link>
      </div>
    );
  }

  const { shop, availableItems, documents, medicalInfo } = data;
  const bizProfile = getBusinessProfile(shop.category);
  const categoryConfig = getCategoryConfig(shop.categoryId || shop.category, shop.name);
  const featureFlags = data.featureFlags || {};
  const activeThemeId: ShopUiTheme = shop.uiTheme || bizProfile.defaultTheme;
  const theme = SHOP_THEMES.find((x) => x.id === activeThemeId) || SHOP_THEMES[0];
  const isLegacyConfig = ["medical", "other"].includes(categoryConfig.id);
  const isKiranaOrMedical = categoryConfig.id === "medical";
  const isServiceType =
    !isKiranaOrMedical &&
    (bizProfile.archetype === "service" ||
      bizProfile.archetype === "clinic" ||
      bizProfile.archetype === "wellness");

  const effectiveSpec = resolveEffectiveBookingSpec(categoryConfig.id, categoryConfig.bookingSpec, shop.profile);
  const bookableResources = (
    (shop.profile?.doctors as BookableResourceOption[] | undefined) ||
    (shop.profile?.stylists as BookableResourceOption[] | undefined) ||
    (shop.profile?.trainers as BookableResourceOption[] | undefined) ||
    (shop.profile?.tables as BookableResourceOption[] | undefined) ||
    []
  );
  const bookingGate = canBook({
    shop: {
      status: shop.status || "active",
      planStatus: shop.planStatus || "active",
      categoryId: categoryConfig.id,
      profile: shop.profile,
    },
    spec: effectiveSpec,
    resource: effectiveSpec?.resourceLabelHi
      ? bookableResources.find((r) => r.bookingEnabled) || bookableResources[0] || null
      : null,
    flags: featureFlags,
    verifiedDocTypes: shop.verifiedBadges || [],
  });
  const isHealthApptFlow = categoryConfig.id === "health" && shop.profile?.facilityType !== "lab";
  const apptDoctors = (shop.profile?.doctors as AppointmentDoctorOption[] | undefined) || [];
  const healthApptGate = isHealthApptFlow
    ? canBookAppointments({
        shop: {
          status: shop.status || "active",
          planStatus: shop.planStatus || "active",
          categoryId: categoryConfig.id,
          profile: shop.profile,
        },
        doctor: (apptDoctors.find((d) => d.bookingEnabled) || apptDoctors[0] || null) as DoctorScheduleProfile | null,
        flags: featureFlags,
        verifiedDocTypes: shop.verifiedBadges || [],
      })
    : { allowed: false };
  const bookingAllowed = isHealthApptFlow
    ? healthApptGate.allowed
    : Boolean(bookingGate.allowed && effectiveSpec);
  const verifiedDocsCount = documents.filter((d) => d.verified).length;

  const canUseInquiryForm =
    categoryConfig.id === "health"
      ? Boolean(featureFlags.FEATURE_HEALTH_APPOINTMENTS)
      : true;

  const submitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setInqBusy(true);
    setInqMsg("");
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: shop.id,
          kind: categoryConfig.inquiryKind || "general",
          contactName: inqName,
          contactPhone: inqPhone,
          preferredTime: inqTime,
          note: inqNote,
        }),
      });
      const d = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !d.ok) {
        setInqMsg(d.error || "पूछताछ भेजने में समस्या आई।");
      } else {
        setInqMsg("आपकी पूछताछ भेज दी गई है! जल्द ही संपर्क किया जाएगा।");
        setInqName("");
        setInqPhone("");
        setInqTime("");
        setInqNote("");
      }
    } catch {
      setInqMsg("नेटवर्क समस्या के कारण पूछताछ नहीं भेजी जा सकी।");
    } finally {
      setInqBusy(false);
    }
  };
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${shop.location.lat},${shop.location.lng}`;
  const osmEmbed = `https://www.openstreetmap.org/export/embed.html?bbox=${shop.location.lng - 0.006},${shop.location.lat - 0.004},${shop.location.lng + 0.006},${shop.location.lat + 0.004}&layer=mapnik&marker=${shop.location.lat},${shop.location.lng}`;

  return (
    <div
      style={categoryConfig.accent.cssVars as React.CSSProperties}
      className={`max-w-5xl mx-auto space-y-5 pb-28 md:pb-8 ${theme.shellCls}`}
    >
      {/* Top 108 Emergency Banner for health / ambulance */}
      {categoryConfig.publicPage.sections.includes("emergency_108_banner") &&
        (() => {
          const Banner = PUBLIC_SECTION_REGISTRY.emergency_108_banner;
          return <Banner shop={shop} categoryConfig={categoryConfig} featureFlags={featureFlags} />;
        })()}
      {/* Slim owner preview bar (template changes are done cleanly inside Shopkeeper Settings) */}
      {data.isOwner && (
        <div className="bg-white rounded-2xl border border-[#DCE4F0] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-card">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#0B2454]">{t("आपकी शॉप वेबसाइट", "Your Shop Website")}</span>
            {data.isOwnerPreview && data.previewMessageHi && (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-semibold text-[11px]">
                {data.previewMessageHi}
              </span>
            )}
          </div>
          <Link
            href="/shopkeeper"
            className="inline-flex items-center gap-1.5 font-bold text-[#0B2454] hover:underline"
          >
            <Settings className="w-3.5 h-3.5" />
            {t("टेम्पलेट / सेटिंग्स बदलें →", "Change Template in Settings →")}
          </Link>
        </div>
      )}

      {/* Storefront Top Bar (PharmaCare-style clean header + search + direct contact) */}
      <div className={`${theme.cardCls} rounded-3xl border shadow-card overflow-hidden`}>
        <div className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className={`w-11 h-11 rounded-2xl ${theme.accentBtnCls} flex items-center justify-center font-extrabold text-lg shrink-0`}>
              {shop.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 translate="no" className={`text-lg sm:text-xl font-extrabold truncate ${theme.titleCls}`}>
                  {shop.name}
                </h1>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${shop.openNow ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>
                  {shop.openingHours === "00:00-23:59" ? "24 घंटे खुला" : shop.openNow ? t("अभी खुली", "Open now") : t("बंद", "Closed")}
                </span>
                {typeof shop.reviewsCount === "number" && shop.reviewsCount >= 3 && shop.rating !== null && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                    ★ {shop.rating} ({shop.reviewsCount})
                  </span>
                )}
              </div>
              <p className={`text-[11px] truncate ${theme.mutedCls}`}>
                {categoryConfig.labelHi} • {formatCleanAddress(shop.address, shop.area)}
                {shop.pincode && !formatCleanAddress(shop.address, shop.area).includes(shop.pincode)
                  ? ` - ${shop.pincode}`
                  : ""}
              </p>
            </div>
          </div>

          {!isServiceType && (
            <label className="flex-1 min-w-[200px] max-w-sm flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder={t("दुकान में सामान खोजें...", "Search products in store...")}
                className="w-full bg-transparent outline-none text-slate-900 placeholder:text-slate-400"
              />
            </label>
          )}

          <div className="flex items-center gap-2 text-xs font-bold shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === "hi" ? "en" : "hi")}
              className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              {lang === "hi" ? "English" : "हिंदी"}
            </button>
            <a href={`tel:+${shop.phone}`} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50">
              <Phone className="w-3.5 h-3.5" /> {t("कॉल", "Call")}
            </a>
            <a href={`https://wa.me/${shop.phone}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#16B83A] hover:bg-[#11932E] text-white">
              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
            </a>
          </div>
        </div>

        <div className={`${theme.topStripCls} px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold`}>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" /> {formatCleanAddress(shop.address, shop.area)}
          </span>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> {formatHoursHi(shop.openingHours)}
            </span>
            {verifiedDocsCount > 0 && (
              <a href="#licences" className="inline-flex items-center gap-1 text-emerald-800 font-bold hover:underline">
                <ShieldCheck className="w-3.5 h-3.5" /> ✓ {verifiedDocsCount} दस्तावेज़ सत्यापित
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Category-specific Hero for Health, Service Pro, or legacy Storefront Hero */}
      {categoryConfig.id === "health" ? (
        <section className="rounded-3xl bg-white border border-stone-200 p-5 sm:p-6 shadow-card space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-sky-100 text-sky-900 text-xs font-bold">
              {shop.profile?.facilityType === "hospital"
                ? "अस्पताल"
                : shop.profile?.facilityType === "nursing_home"
                  ? "नर्सिंग होम"
                  : shop.profile?.facilityType === "lab"
                    ? "पैथोलॉजी लैब"
                    : "क्लिनिक"}
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-bold">
              {formatHoursHi(shop.openingHours)}
            </span>
            {Boolean(shop.liveStatus?.emergencyOpen) && (
              <span className="px-3 py-1 rounded-full bg-red-100 text-red-900 text-xs font-bold">
                इमरजेंसी सेवा चालू
              </span>
            )}
          </div>
          <h2 translate="no" className="text-2xl sm:text-3xl font-extrabold text-stone-900">
            {shop.name}
          </h2>
          <div className="flex flex-wrap gap-2.5">
            {bookingAllowed && (
              <button
                type="button"
                onClick={() => setBookingOpen(true)}
                className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-bold shadow-card"
              >
                {shop.profile?.facilityType === "lab" ? "सैंपल कलेक्शन बुक करें" : "अपॉइंटमेंट बुक करें"}
              </button>
            )}
            <a
              href={`tel:${shop.phone}`}
              className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-emerald-600 text-white text-sm font-bold inline-flex items-center gap-1.5"
            >
              <Phone className="w-4 h-4" /> कॉल करें
            </a>
            <a
              href={directionsUrl}
              target="_blank"
              rel="noreferrer"
              className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-stone-100 text-stone-900 text-sm font-bold inline-flex items-center gap-1.5"
            >
              <MapPin className="w-4 h-4" /> रास्ता देखें
            </a>
          </div>
        </section>
      ) : isLegacyConfig ? (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className={`lg:col-span-2 rounded-3xl ${theme.heroCls} p-6 sm:p-8 shadow-card flex flex-col justify-between gap-4`}>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-black/10 text-[11px] font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              {isServiceType
                ? t("सत्यापित लोकल सेवा प्रोफ़ाइल", "Verified Local Service")
                : bizProfile.archetype === "pharmacy"
                  ? t("विश्वसनीय मेडिकल स्टोर • ताज़ा स्टॉक", "Trusted Pharmacy • Fresh Stock")
                  : t("सीधे नज़दीकी दुकान से ताज़ा सामान", "Direct From Your Local Store")}
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight">
              {isServiceType
                ? shop.serviceProfile?.specialization || `${shop.name} — ${shop.category}`
                : bizProfile.archetype === "pharmacy"
                  ? t(`${shop.name} — आपकी भरोसेमंद फ़ार्मेसी`, `${shop.name} — Your Trusted Pharmacy`)
                  : t(`${shop.name} में आपका स्वागत है`, `Welcome to ${shop.name}`)}
            </h2>
            <p className={`text-xs sm:text-sm ${theme.subTextCls} max-w-xl`}>
              {isServiceType
                ? shop.serviceProfile?.serviceAreas
                  ? `${t("सेवा क्षेत्र:", "Service Areas:")} ${shop.serviceProfile.serviceAreas}`
                  : `${shop.address}, ${shop.area}`
                : t(
                    "सीधे दुकानदार से बात करें, उपलब्ध सामान देखें और घर बैठे WhatsApp पर ऑर्डर भेजें।",
                    "Browse in-stock items, check latest prices, and order directly on WhatsApp."
                  )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <a
              href={`https://wa.me/${shop.phone}?text=${encodeURIComponent(`नमस्ते ${shop.name}, मुझे जानकारी/ऑर्डर करना है।`)}`}
              target="_blank"
              rel="noreferrer"
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold shadow-card ${theme.accentBtnCls}`}
            >
              <MessageCircle className="w-4 h-4" />
              {isServiceType ? t("WhatsApp पर बुक करें", "Book on WhatsApp") : t("WhatsApp पर ऑर्डर करें", "Order on WhatsApp")}
            </a>
            <a
              href={directionsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/90 text-slate-900 text-xs sm:text-sm font-bold hover:bg-white"
            >
              <MapPin className="w-4 h-4" /> {t("रास्ता देखें", "Directions")}
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          <div className={`${theme.promo1Cls} rounded-3xl p-5 flex flex-col justify-between gap-2 shadow-card`}>
            <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
              {isServiceType ? t("चार्ज व अनुभव", "Fees & Experience") : t("स्टोर सुविधा", "Store Highlights")}
            </div>
            <div className="text-lg font-extrabold">
              {isServiceType
                ? shop.serviceProfile?.visitingFee !== null && shop.serviceProfile?.visitingFee !== undefined
                  ? `${lang === "hi" ? bizProfile.feeLabelHi : bizProfile.feeLabelEn}: ₹${shop.serviceProfile.visitingFee}`
                  : t("तुरंत सेवा उपलब्ध", "Quick Service Available")
                : shop.homeDelivery
                  ? t(`होम डिलीवरी (${shop.deliveryRadiusKm} km)`, `Home Delivery (${shop.deliveryRadiusKm} km)`)
                  : t("तेज़ काउंटर पिकअप", "Fast Store Pickup")}
            </div>
            <div className="text-xs opacity-80">
              {isServiceType
                ? shop.serviceProfile?.experienceYears || t("सीधे कॉल पर बुकिंग", "Book directly on call")
                : `${t("खुलने का समय:", "Hours:")} ${shop.openingHours}`}
            </div>
          </div>

          <div className={`${theme.promo2Cls} rounded-3xl p-5 flex flex-col justify-between gap-2 shadow-card`}>
            <div className="text-[11px] font-bold uppercase tracking-wider opacity-85">
              {medicalInfo ? t("फ़ार्मेसी सत्यापन", "Pharmacy Trust") : t("मेडिकल भरोसा", "Verified Local Business")}
            </div>
            <div className="text-lg font-extrabold">
              {medicalInfo
                ? medicalInfo.pharmacistName || t("फ़ार्मासिस्ट निगरानी", "Pharmacist Supervised")
                : t(`${documents.length} पब्लिक दस्तावेज़`, `${documents.length} Public Certificates`)}
            </div>
            <div className="text-xs opacity-85">
              {medicalInfo
                ? `${t("स्टॉक अपडेट:", "Updated:")} ${lang === "hi" ? medicalInfo.lastStockUpdatedLabel.hi : medicalInfo.lastStockUpdatedLabel.en}`
                : t("सीधे मालिक से संपर्क, कोई बिचौलिया नहीं", "Direct owner contact, zero middlemen")}
            </div>
          </div>
        </div>
      </section>
      ) : null}

      {/* Booking CTA banner for non-health categories when canBook is true */}
      {categoryConfig.id !== "health" && bookingAllowed && effectiveSpec && (
        <section className="rounded-2xl bg-white border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-bold text-base text-stone-900">{effectiveSpec.dashboardLabelHi} उपलब्ध है</p>
            <p className="text-xs text-stone-500">ऑनलाइन समय चुनें और तुरंत अनुरोध भेजें</p>
          </div>
          <button
            type="button"
            onClick={() => setBookingOpen(true)}
            className="min-h-[48px] px-5 rounded-xl bg-stone-900 text-white font-bold text-sm"
          >
            अभी बुक करें
          </button>
        </section>
      )}

      {/* Main Catalog / Services Showcase (4-col Product Grid OR Service Rate Card Grid) */}
      {isServiceType ? (
        (shop.serviceProfile?.servicesList?.length ||
          categoryConfig.id === "other") && (
          <section className={`${theme.cardCls} rounded-3xl border shadow-card p-5 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={`font-extrabold text-base ${theme.titleCls}`}>
              {lang === "hi" ? bizProfile.publicSectionTitleHi : bizProfile.publicSectionTitleEn}
            </h2>
            {shop.serviceProfile?.serviceAreas && (
              <span className={`text-xs font-semibold ${theme.mutedCls}`}>
                📍 {shop.serviceProfile.serviceAreas}
              </span>
            )}
          </div>
          {!shop.serviceProfile?.servicesList?.length ? (
            <p className={`text-xs ${theme.mutedCls}`}>
              {t("रेट और बुकिंग के लिए ऊपर दिए गए कॉल या WhatsApp बटन से सीधे संपर्क करें।", "Call or WhatsApp directly for rates & booking.")}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {shop.serviceProfile.servicesList.map((svc) => (
                <div key={svc.id} className="rounded-2xl border border-current/10 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className={`font-bold text-sm ${theme.titleCls}`}>{svc.name}</div>
                    <div className={`text-base font-extrabold mt-1 ${theme.accentTextCls}`}>{svc.rate}</div>
                  </div>
                  <a
                    href={`https://wa.me/${shop.phone}?text=${encodeURIComponent(`नमस्ते ${shop.name}, मुझे "${svc.name}" (${svc.rate}) बुक करना है।`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className={`w-full text-center py-2 rounded-xl text-xs font-bold ${theme.accentBtnCls}`}
                  >
                    {t("बुक करें", "Book Now")}
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>
        )
      ) : (
        <section className={`${theme.cardCls} rounded-3xl border shadow-card p-5 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className={`font-extrabold text-base ${theme.titleCls}`}>
              {t(`उपलब्ध सामान (${filteredItems.length})`, `Store Products (${filteredItems.length})`)}
            </h2>
            {itemCategories.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveCatTab("ALL")}
                  className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                    activeCatTab === "ALL" ? theme.accentBtnCls : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {t("सभी", "All")}
                </button>
                {itemCategories.map((catName) => (
                  <button
                    key={catName}
                    type="button"
                    onClick={() => setActiveCatTab(catName)}
                    className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                      activeCatTab === catName ? theme.accentBtnCls : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {catName}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredItems.length === 0 ? (
            <p className={`text-xs ${theme.mutedCls}`}>
              {availableItems.length === 0
                ? t("दुकानदार ने अभी सामान नहीं जोड़ा है। सीधे WhatsApp पर पूछें।", "No items listed yet. Ask directly on WhatsApp.")
                : t("इस खोज में कोई सामान नहीं मिला।", "No matching items found.")}
            </p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {filteredItems.map((item) => {
                const displayPrice = item.price ?? item.mrp;
                const hasDiscount = item.price !== null && item.mrp !== null && item.price < item.mrp;
                const discountPct = hasDiscount ? Math.round(((item.mrp! - item.price!) / item.mrp!) * 100) : 0;
                return (
                  <div
                    key={item.catalogItemId}
                    className="rounded-2xl border border-current/10 p-3 flex flex-col justify-between gap-2.5 hover:shadow-card transition"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${item.maybeAvailable ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"}`}>
                          {item.maybeAvailable ? t("शायद उपलब्ध", "Maybe") : t("उपलब्ध", "In Stock")}
                        </span>
                        {hasDiscount && discountPct > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                            -{discountPct}%
                          </span>
                        )}
                      </div>
                      <div className="h-16 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400">
                        {bizProfile.archetype === "pharmacy" ? (
                          <Stethoscope className="w-7 h-7 text-emerald-600/70" />
                        ) : (
                          <ShoppingBag className="w-7 h-7 text-slate-400" />
                        )}
                      </div>
                      <div>
                        <div className={`font-bold text-xs leading-snug line-clamp-2 ${theme.titleCls}`}>
                          {lang === "hi" ? item.nameHi : item.nameEn}
                        </div>
                        <div className={`text-[11px] mt-0.5 ${theme.mutedCls}`}>
                          {item.size} • {lang === "hi" ? item.lastUpdatedHi : item.lastUpdatedEn}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 pt-1">
                      {displayPrice !== null && (
                        <div className="flex items-baseline gap-1.5">
                          <span className={`font-extrabold text-sm ${theme.accentTextCls}`}>₹{displayPrice}</span>
                          {hasDiscount && (
                            <span className="text-[11px] line-through text-slate-400">₹{item.mrp}</span>
                          )}
                        </div>
                      )}
                      <a
                        href={`https://wa.me/${shop.phone}?text=${encodeURIComponent(`नमस्ते ${shop.name}, मुझे "${item.nameHi} (${item.size})" चाहिए।`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className={`block w-full text-center py-2 rounded-xl text-[11px] font-bold ${theme.accentBtnCls}`}
                      >
                        {t("WhatsApp पर मँगाएँ", "Order on WhatsApp")}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Medical Shop Special Section (UP FSDA Compliance) */}
      {medicalInfo && (
        <section className="bg-teal-50 border border-teal-200 rounded-3xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-sm text-teal-950 flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-teal-700" />
              {t("मेडिकल दुकान और फ़ार्मासिस्ट जानकारी (UP FSDA)", "Medical Store & Pharmacist Details (UP FSDA)")}
            </h2>
            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${medicalInfo.weeklyUpdateDue ? "bg-amber-200 text-amber-950" : "bg-emerald-200 text-emerald-950"}`}>
              {medicalInfo.weeklyUpdateDue
                ? t("साप्ताहिक स्टॉक अपडेट बाकी", "Weekly stock update due")
                : t("ताज़ा साप्ताहिक स्टॉक अपडेट", "Weekly stock up to date")}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-start">
            {medicalInfo.pharmacistPhotoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={medicalInfo.pharmacistPhotoUrl}
                alt={medicalInfo.pharmacistName || "Pharmacist"}
                className="w-20 h-20 rounded-2xl object-cover border border-teal-200 bg-white shrink-0"
              />
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-teal-950 flex-1 w-full">
              <div className="bg-white rounded-2xl p-3 border border-teal-100">
                <div className="text-muted text-[11px]">{t("फ़ार्मासिस्ट का नाम", "Pharmacist Name")}</div>
                <div className="font-bold mt-0.5">{medicalInfo.pharmacistName || t("दर्ज नहीं", "Not provided")}</div>
              </div>
              <div className="bg-white rounded-2xl p-3 border border-teal-100">
                <div className="text-muted text-[11px]">{t("फ़ार्मासिस्ट रजिस्ट्रेशन नं.", "Pharmacist Reg. No.")}</div>
                <div className="font-bold mt-0.5 font-mono">{medicalInfo.pharmacistRegNo || t("दर्ज नहीं", "Not provided")}</div>
              </div>
              <div className="bg-white rounded-2xl p-3 border border-teal-100">
                <div className="text-muted text-[11px]">{t("लाइसेंस धारक / प्रकार", "Licence Holder / Type")}</div>
                <div className="font-bold mt-0.5">
                  {medicalInfo.licenceHolderName || shop.name}{" "}
                  <span className="text-[10px] font-semibold text-teal-700">
                    ({medicalInfo.pharmacyType === "hospital" ? t("अस्पताल फ़ार्मेसी", "Hospital") : t("रिटेल फ़ार्मेसी", "Retail")})
                  </span>
                </div>
              </div>
            </div>
          </div>

          {medicalInfo.hospitalPriceList && medicalInfo.hospitalPriceList.length > 0 && (
            <div className="bg-white rounded-2xl border border-teal-100 p-3 space-y-2">
              <div className="text-xs font-bold text-teal-950">
                {t("अस्पताल फ़ार्मेसी मूल्य सूची — PTR (रिटेलर खरीद मूल्य) व PTC/MRP (ग्राहक मूल्य)", "Hospital Pharmacy Price List — PTR & PTC (MRP)")}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-teal-100 text-muted">
                    <tr>
                      <th className="py-1.5 pr-3">{t("ब्रांड / जेनेरिक", "Brand / Generic")}</th>
                      <th className="py-1.5 pr-3">{t("निर्माता", "Manufacturer")}</th>
                      <th className="py-1.5 pr-3">{t("PTR ₹", "PTR ₹")}</th>
                      <th className="py-1.5 pr-3">{t("PTC / MRP ₹", "PTC / MRP ₹")}</th>
                      <th className="py-1.5">{t("स्टॉक", "Stock")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-teal-50">
                    {medicalInfo.hospitalPriceList.map((row, idx) => (
                      <tr key={`${row.brandName}-${idx}`}>
                        <td className="py-1.5 pr-3 font-medium">
                          <div>{row.brandName}</div>
                          <div className="text-[11px] text-muted">{row.genericName}</div>
                        </td>
                        <td className="py-1.5 pr-3">{row.manufacturer}</td>
                        <td className="py-1.5 pr-3 font-mono">₹{row.ptr}</td>
                        <td className="py-1.5 pr-3 font-mono font-bold">₹{row.mrp}</td>
                        <td className="py-1.5">{row.inStock ? t("उपलब्ध", "In stock") : t("समाप्त", "Out")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Map + Licenses in clean 2-column footer section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className={`${theme.cardCls} rounded-3xl border shadow-card overflow-hidden`}>
          <div className="px-4 py-3 flex items-center justify-between border-b border-current/10">
            <h2 className={`font-bold text-sm ${theme.titleCls}`}>{t("नक्शा", "Location Map")}</h2>
            <a href={directionsUrl} target="_blank" rel="noreferrer" className={`text-xs ${theme.accentTextCls} font-semibold inline-flex items-center gap-1 hover:underline`}>
              Google Maps <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <iframe title={shop.name} src={osmEmbed} className="w-full h-56 border-0" loading="lazy" />
        </section>

        <section id="licences" className={`${theme.cardCls} rounded-3xl border shadow-card p-4 space-y-3`}>
          <h2 className={`font-bold text-sm flex items-center gap-2 ${theme.titleCls}`}>
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            {t("लाइसेंस और सर्टिफ़िकेट", "Licenses & Certificates")}
          </h2>
          {documents.length === 0 ? (
            <p className={`text-xs ${theme.mutedCls}`}>
              {t("दुकानदार ने अभी कोई पब्लिक दस्तावेज़ नहीं जोड़ा है।", "No public certificates added yet.")}
            </p>
          ) : (
            <div className="space-y-2">
              {documents.map((doc) => (
                <div key={doc.id} className="rounded-2xl border border-current/10 p-3 space-y-1 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className={`font-bold ${theme.titleCls}`}>{getDocTypeLabelHi(doc.docType, doc.title)}</div>
                    <span className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${doc.verified ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>
                      <FileCheck2 className="w-3 h-3" />
                      {lang === "hi" ? doc.statusLabelHi : doc.statusLabelEn}
                    </span>
                  </div>
                  <div className={`font-mono text-[11px] ${theme.mutedCls}`}>{t("नंबर:", "No.:")} {doc.docNumber}</div>
                  {doc.fileUrl && (
                    <a href={doc.fileUrl} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 ${theme.accentTextCls} font-semibold hover:underline`}>
                      {t("फ़ाइल देखें", "View file")} <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
          <p className={`text-[11px] ${theme.mutedCls}`}>
            {t("सुरक्षा सूचना: आधार, PAN जैसे निजी नंबर कभी भी इस पब्लिक पेज पर नहीं दिखाए जाते।", "Privacy notice: Private IDs like Aadhaar and PAN are never shown on public pages.")}
          </p>
        </section>
      </div>

      {/* Category-configured public sections via PublicSection registry */}
      <div className="space-y-4">
        {categoryConfig.publicPage.sections
          .filter((secId) => !["emergency_108_banner", "items", "licences", "map"].includes(secId))
          .map((secId) => {
            const Comp = PUBLIC_SECTION_REGISTRY[secId];
            if (!Comp) return null;
            return (
              <Comp
                key={secId}
                shop={shop}
                categoryConfig={categoryConfig}
                featureFlags={featureFlags}
                onOpenInquiry={canUseInquiryForm ? () => setInquiryOpen(true) : undefined}
              />
            );
          })}
      </div>

      {/* Mobile sticky bottom action bar */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-stone-200 px-3 py-2 flex items-center gap-2 shadow-lg">
        {bookingAllowed && (
          <button
            type="button"
            onClick={() => setBookingOpen(true)}
            className="flex-1 min-h-[48px] rounded-xl bg-sky-700 text-white font-bold text-sm inline-flex items-center justify-center"
          >
            {categoryConfig.id === "health" ? "अपॉइंटमेंट बुक करें" : "बुक करें"}
          </button>
        )}
        {(bookingAllowed
          ? categoryConfig.publicPage.secondaryCtas.slice(0, 2)
          : [categoryConfig.publicPage.primaryCta, ...categoryConfig.publicPage.secondaryCtas.slice(0, 2)]
        ).map(
          (cta, idx) => {
            const resolvedCta = cta === "inquiry" && !canUseInquiryForm ? "call" : cta;
            const isPrimary = !bookingAllowed && idx === 0;
            const cls = isPrimary
              ? "flex-1 min-h-[48px] rounded-xl bg-stone-900 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5"
              : "min-h-[48px] px-3.5 rounded-xl bg-stone-100 text-stone-900 font-semibold text-sm inline-flex items-center justify-center gap-1";

            if (resolvedCta === "call") {
              return (
                <a key={`${cta}-${idx}`} href={`tel:${shop.phone}`} className={cls}>
                  <Phone className="w-4 h-4" /> कॉल
                </a>
              );
            }
            if (resolvedCta === "whatsapp") {
              return (
                <a
                  key={`${cta}-${idx}`}
                  href={`https://wa.me/${shop.phone}`}
                  target="_blank"
                  rel="noreferrer"
                  className={cls}
                >
                  <MessageCircle className="w-4 h-4" /> WhatsApp
                </a>
              );
            }
            if (resolvedCta === "directions") {
              return (
                <a key={`${cta}-${idx}`} href={directionsUrl} target="_blank" rel="noreferrer" className={cls}>
                  <MapPin className="w-4 h-4" /> रास्ता
                </a>
              );
            }
            if (resolvedCta === "inquiry") {
              return (
                <button key={`${cta}-${idx}`} type="button" onClick={() => setInquiryOpen(true)} className={cls}>
                  पूछताछ
                </button>
              );
            }
            return (
              <a key={`${cta}-${idx}`} href={`#`} className={cls}>
                मेनू
              </a>
            );
          }
        )}
      </div>

      {/* Guardrailed Inquiry Modal */}
      {inquiryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-3"
          onClick={() => setInquiryOpen(false)}
        >
          <form
            onSubmit={submitInquiry}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">
                {categoryConfig.id === "health"
                    ? "OPD / अपॉइंटमेंट पूछताछ"
                    : "सीधी पूछताछ भेजें"}
              </h3>
              <button type="button" onClick={() => setInquiryOpen(false)} className="text-sm text-stone-500 font-semibold">
                बंद करें
              </button>
            </div>
            <input
              required
              value={inqName}
              onChange={(e) => setInqName(e.target.value)}
              placeholder="आपका नाम *"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 text-base"
            />
            <input
              required
              value={inqPhone}
              onChange={(e) => setInqPhone(e.target.value)}
              placeholder="मोबाइल नंबर *"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 text-base"
            />
            <input
              value={inqTime}
              onChange={(e) => setInqTime(e.target.value)}
              placeholder="पसंदीदा समय (जैसे सुबह 11 बजे)"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 text-base"
            />
            <textarea
              maxLength={200}
              rows={2}
              value={inqNote}
              onChange={(e) => setInqNote(e.target.value)}
              placeholder={
                categoryConfig.id === "health"
                  ? "अतिरिक्त नोट (बीमारी या लक्षण न लिखें)"
                  : "संदेश (अधिकतम 200 अक्षर)"
              }
              className="w-full p-3 rounded-xl border border-stone-300 text-base"
            />
            {inqMsg && <p className="text-sm font-semibold text-teal-800">{inqMsg}</p>}
            <button
              type="submit"
              disabled={inqBusy}
              className="w-full min-h-[48px] rounded-xl bg-stone-900 text-white font-bold text-base"
            >
              {inqBusy ? "भेजा जा रहा है..." : "पूछताछ भेजें"}
            </button>
          </form>
        </div>
      )}

      {bookingAllowed && isHealthApptFlow ? (
        <AppointmentSheet
          open={bookingOpen}
          onClose={() => setBookingOpen(false)}
          shopId={shop.id}
          shopSlug={shop.slug}
          shopName={shop.name}
          shopPhone={shop.phone}
          doctors={apptDoctors}
        />
      ) : bookingAllowed && effectiveSpec ? (
        <BookingSheet
          open={bookingOpen}
          onClose={() => setBookingOpen(false)}
          shopId={shop.id}
          shopSlug={shop.slug}
          shopName={shop.name}
          categoryId={categoryConfig.id}
          bookingSpec={effectiveSpec}
          resources={bookableResources}
          initialSelectedItems={cartItems}
          selectableItems={
            (shop.profile?.tests as Array<{ id: string; name: string; price?: number }> | undefined) ||
            (shop.serviceProfile?.servicesList?.map((s) => ({
              id: s.id,
              name: s.name,
              price: Number(s.rate.replace(/[^\d.]/g, "")) || null,
            })) ?? [])
          }
        />
      ) : null}
    </div>
  );
}
