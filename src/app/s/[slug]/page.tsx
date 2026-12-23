"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Stethoscope, Search, Settings } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";
import { getShopTheme, isShopThemeId, type ShopUiTheme } from "@/lib/shop-themes";
import {
  CatalogView,
  FilterChips,
  InfoTiles,
  LicencePanel,
  MapCard,
  MobileActionBar,
  SectionCard,
  StoreHero,
  cx,
  type CatalogEntry,
  type LicenceEntry,
  type StoreAction,
  type StoreBadge,
  type StoreKind,
  type StoreStat,
} from "@/components/storefront/Storefront";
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
    <Suspense fallback={<div className="p-8 text-center text-slate-500">लोड हो रहा है...</div>}>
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
        <Link href="/shops" className="inline-block px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-bold">
          {t("आस-पास की दुकानें देखें", "Browse nearby shops")}
        </Link>
      </div>
    );
  }

  if (!data) {
    return <div className="p-10 text-center text-slate-500">{t("लोड हो रहा है...", "Loading...")}</div>;
  }

  if (data.unavailable) {
    return (
      <div className="max-w-md mx-auto mt-10 bg-white rounded-3xl border border-amber-200 p-8 text-center space-y-3">
        <div className="text-4xl">⏳</div>
        <h1 className="font-bold text-lg text-slate-900">{data.shop?.name}</h1>
        <p className="text-sm text-amber-900 font-medium">{data.messageHi || t("यह दुकान अभी उपलब्ध नहीं है।", "Currently unavailable.")}</p>
        <Link href="/shops" className="inline-block px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-bold">
          {t("अन्य दुकानें देखें", "Browse other shops")}
        </Link>
      </div>
    );
  }

  const { shop, availableItems, documents, medicalInfo } = data;
  const bizProfile = getBusinessProfile(shop.category);
  const categoryConfig = getCategoryConfig(shop.categoryId || shop.category, shop.name);
  const featureFlags = data.featureFlags || {};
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

  // "?design=<id>" shows a template as a preview only (nothing is saved).
  const previewDesign = searchParams.get("design");
  const isDesignPreview = isShopThemeId(previewDesign) && previewDesign !== shop.uiTheme;
  const theme = getShopTheme(isDesignPreview ? previewDesign : shop.uiTheme, shop.category);
  const facilityType = String(shop.profile?.facilityType || "");
  const kind: StoreKind =
    categoryConfig.id === "medical"
      ? "pharmacy"
      : categoryConfig.id === "health"
        ? facilityType === "hospital" || facilityType === "nursing_home"
          ? "hospital"
          : facilityType === "lab"
            ? "lab"
            : "clinic"
        : categoryConfig.id === "ambulance"
          ? "ambulance"
          : "other";
  const kindLabel =
    kind === "pharmacy"
      ? medicalInfo?.pharmacyType === "hospital"
        ? t("अस्पताल फ़ार्मेसी", "Hospital Pharmacy")
        : t("मेडिकल स्टोर", "Medical Store")
      : kind === "hospital"
        ? facilityType === "nursing_home"
          ? t("नर्सिंग होम", "Nursing Home")
          : t("अस्पताल", "Hospital")
        : kind === "lab"
          ? t("पैथोलॉजी लैब", "Pathology Lab")
          : kind === "clinic"
            ? t("क्लिनिक", "Clinic")
            : kind === "ambulance"
              ? t("एम्बुलेंस सेवा", "Ambulance Service")
              : categoryConfig.labelHi;
  const is24x7 = shop.openingHours === "00:00-23:59";
  const openLabel = is24x7 ? t("24 घंटे खुला", "Open 24x7") : shop.openNow ? t("अभी खुला है", "Open now") : t("अभी बंद है", "Closed now");
  const cleanAddress = `${formatCleanAddress(shop.address, shop.area)}${
    shop.pincode && !formatCleanAddress(shop.address, shop.area).includes(shop.pincode) ? ` - ${shop.pincode}` : ""
  }`;
  const doctorsCount = apptDoctors.length || ((shop.profile?.doctors as unknown[] | undefined)?.length ?? 0);

  const badges: StoreBadge[] = [];
  if (kind === "pharmacy" && shop.homeDelivery) badges.push({ label: t("होम डिलीवरी", "Home delivery"), tone: "ok" });
  if (Boolean(shop.liveStatus?.emergencyOpen)) badges.push({ label: t("इमरजेंसी चालू", "Emergency open"), tone: "danger" });
  if (medicalInfo?.pharmacistName) badges.push({ label: t("फ़ार्मासिस्ट मौजूद", "Pharmacist on duty"), tone: "info" });

  const callAction: StoreAction = {
    key: "call",
    label: t("कॉल करें", "Call"),
    icon: "call",
    href: `tel:+${shop.phone}`,
    onClick: () => trackEvent("phone_call_clicked", { category: categoryConfig.id, entity_type: kind, source: "profile" }),
  };
  const waAction: StoreAction = {
    key: "whatsapp",
    label: kind === "pharmacy" ? t("WhatsApp ऑर्डर", "Order on WhatsApp") : "WhatsApp",
    icon: "whatsapp",
    href: `https://wa.me/${shop.phone}?text=${encodeURIComponent(`नमस्ते ${shop.name}, मुझे जानकारी/ऑर्डर करना है।`)}`,
    external: true,
    onClick: () => trackEvent("whatsapp_clicked", { category: categoryConfig.id, entity_type: kind, source: "profile" }),
  };
  const dirAction: StoreAction = {
    key: "directions",
    label: t("रास्ता देखें", "Directions"),
    icon: "directions",
    href: directionsUrl,
    external: true,
    onClick: () => trackEvent("directions_clicked", { category: categoryConfig.id, entity_type: kind, source: "profile" }),
  };
  const bookAction: StoreAction | null = bookingAllowed
    ? {
        key: "book",
        label: kind === "lab" ? t("सैंपल बुक करें", "Book sample") : t("अपॉइंटमेंट", "Appointment"),
        icon: "book",
        onClick: () => setBookingOpen(true),
        primary: true,
      }
    : null;
  const inquiryAction: StoreAction | null =
    categoryConfig.publicPage.primaryCta === "inquiry" && canUseInquiryForm
      ? { key: "inquiry", label: t("पूछताछ", "Enquiry"), icon: "inquiry", onClick: () => setInquiryOpen(true) }
      : null;

  const heroActions: StoreAction[] = (
    kind === "pharmacy"
      ? [waAction, callAction, dirAction]
      : [bookAction, callAction, inquiryAction || waAction, dirAction]
  ).filter((a): a is StoreAction => Boolean(a));
  if (theme.hero === "night" && kind !== "pharmacy" && categoryConfig.publicPage.sections.includes("emergency_108_banner")) {
    heroActions.push({ key: "108", label: t("108 एम्बुलेंस", "Call 108"), icon: "emergency", href: "tel:108" });
  }
  const barActions: StoreAction[] = (
    bookAction
      ? [bookAction, callAction, dirAction]
      : theme.hero === "night" || kind !== "pharmacy"
        ? [callAction, inquiryAction || waAction, dirAction]
        : [waAction, callAction, dirAction]
  ).filter((a): a is StoreAction => Boolean(a));

  const tagline =
    kind === "pharmacy"
      ? t("उपलब्ध दवाएँ देखें, दाम जाँचें और WhatsApp पर सीधे ऑर्डर भेजें।", "See medicines in stock, check prices and order on WhatsApp.")
      : kind === "lab"
        ? t("टेस्ट की लिस्ट, रेट और घर से सैंपल कलेक्शन की जानकारी।", "Tests, rates and home sample collection.")
        : kind === "ambulance"
          ? t("ज़रूरत पड़ने पर सीधे कॉल करें। जान का ख़तरा हो तो 108 पर कॉल करें।", "Call directly when needed. In a life-threatening emergency, call 108.")
          : kind === "hospital" || kind === "clinic"
            ? shop.serviceProfile?.specialization ||
              t("OPD समय, डॉक्टर और सुविधाओं की जानकारी, सीधे कॉल या अपॉइंटमेंट।", "OPD timings, doctors and facilities. Call or book directly.")
            : t("सीधे मालिक से बात करें, कोई बिचौलिया नहीं।", "Talk directly to the owner.");

  const stats: StoreStat[] =
    kind === "pharmacy"
      ? [
          {
            label: shop.homeDelivery ? t("होम डिलीवरी", "Home delivery") : t("काउंटर पिकअप", "Store pickup"),
            value: shop.homeDelivery ? `${shop.deliveryRadiusKm} km` : t("तुरंत", "Quick"),
          },
          { label: t("दवाएँ लिस्ट में", "Medicines listed"), value: String(availableItems.length) },
          { label: t("सत्यापित लाइसेंस", "Verified licences"), value: String(verifiedDocsCount) },
        ]
      : [
          { label: t("डॉक्टर", "Doctors"), value: doctorsCount ? String(doctorsCount) : "—" },
          { label: t("समय", "Hours"), value: is24x7 ? "24x7" : shop.openNow ? t("खुला", "Open") : t("बंद", "Closed") },
          { label: t("सत्यापित लाइसेंस", "Verified licences"), value: String(verifiedDocsCount) },
        ];

  const langToggle = (
    <button
      type="button"
      onClick={() => setLang(lang === "hi" ? "en" : "hi")}
      className={cx(
        "shrink-0 px-3 py-1.5 text-xs font-bold cursor-pointer",
        theme.hero === "care" || theme.hero === "clinic" || theme.hero === "trust" || theme.hero === "pulse"
          ? "rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25"
          : cx(theme.btnRadiusCls === "rounded-none" ? "rounded-full" : theme.btnRadiusCls, theme.secondaryBtnCls)
      )}
    >
      {lang === "hi" ? "English" : "हिंदी"}
    </button>
  );

  const showSearch = !isServiceType && availableItems.length > 0;
  const searchBox = showSearch ? (
    <label className={cx("flex items-center gap-2 px-3 py-2.5 text-sm", theme.inputCls, theme.btnRadiusCls === "rounded-none" ? "" : "rounded-2xl")}>
      <Search className={cx("w-4 h-4 shrink-0", theme.mutedCls)} aria-hidden />
      <input
        value={itemSearch}
        onChange={(e) => setItemSearch(e.target.value)}
        placeholder={t("दवा का नाम खोजें...", "Search a medicine...")}
        className="w-full bg-transparent outline-none"
      />
    </label>
  ) : null;

  const licenceEntries: LicenceEntry[] = documents.map((doc) => ({
    id: doc.id,
    title: getDocTypeLabelHi(doc.docType, doc.title),
    number: doc.docNumber,
    authority: doc.issuingAuthority || null,
    validTill: doc.validTill,
    verified: doc.verified,
    statusLabel: lang === "hi" ? doc.statusLabelHi : doc.statusLabelEn,
    fileUrl: doc.fileUrl,
  }));

  const catalogEntries: CatalogEntry[] = filteredItems.map((item) => {
    const hasDiscount = item.price !== null && item.mrp !== null && item.price < item.mrp;
    const pct = hasDiscount ? Math.round(((item.mrp! - item.price!) / item.mrp!) * 100) : 0;
    return {
      key: item.catalogItemId,
      title: lang === "hi" ? item.nameHi : item.nameEn,
      sub: `${item.size} • ${lang === "hi" ? item.lastUpdatedHi : item.lastUpdatedEn}`,
      price: item.price,
      mrp: item.mrp,
      badge: item.maybeAvailable
        ? { label: t("शायद उपलब्ध", "Maybe"), tone: "warn" }
        : pct > 0
          ? { label: `-${pct}%`, tone: "danger" }
          : { label: t("उपलब्ध", "In stock"), tone: "ok" },
      href: `https://wa.me/${shop.phone}?text=${encodeURIComponent(`नमस्ते ${shop.name}, मुझे "${item.nameHi} (${item.size})" चाहिए।`)}`,
      hrefLabel: t("WhatsApp पर मँगाएँ", "Order on WhatsApp"),
      icon: "pill",
    };
  });

  const serviceEntries: CatalogEntry[] = (shop.serviceProfile?.servicesList || []).map((svc) => ({
    key: svc.id,
    title: svc.name,
    sub: svc.note || "",
    priceLabel: svc.rate,
    href: `https://wa.me/${shop.phone}?text=${encodeURIComponent(`नमस्ते ${shop.name}, मुझे "${svc.name}" (${svc.rate}) के बारे में जानना है।`)}`,
    hrefLabel: t("बुक / पूछें", "Book / Ask"),
    icon: kind === "lab" ? "test" : "service",
  }));

  const licencePanel = (
    <LicencePanel
      theme={theme}
      entries={licenceEntries}
      heading={t("लाइसेंस और सर्टिफ़िकेट", "Licences & Certificates")}
      emptyText={t("अभी कोई पब्लिक दस्तावेज़ नहीं जोड़ा गया है।", "No public certificates added yet.")}
      note={t("आधार, PAN जैसे निजी नंबर इस पेज पर कभी नहीं दिखाए जाते।", "Private IDs like Aadhaar and PAN are never shown on this page.")}
    />
  );

  const medicalSection = medicalInfo ? (
    <SectionCard
      theme={theme}
      title={t("फ़ार्मासिस्ट और ड्रग लाइसेंस जानकारी", "Pharmacist & Drug Licence Details")}
      icon={<Stethoscope className={cx("w-5 h-5", theme.accentTextCls)} aria-hidden />}
      right={
        <span className={cx("text-[11px] font-bold px-2.5 py-1 rounded-full", medicalInfo.weeklyUpdateDue ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800")}>
          {medicalInfo.weeklyUpdateDue ? t("साप्ताहिक स्टॉक अपडेट बाकी", "Weekly stock update due") : t("स्टॉक ताज़ा अपडेट", "Stock up to date")}
        </span>
      }
    >
      <div className="flex flex-col sm:flex-row gap-3 items-start">
        {medicalInfo.pharmacistPhotoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={medicalInfo.pharmacistPhotoUrl}
            alt={medicalInfo.pharmacistName || "Pharmacist"}
            className="w-20 h-20 rounded-2xl object-cover border border-black/5 bg-white shrink-0"
          />
        )}
        <div className="flex-1 w-full">
          <InfoTiles
            theme={theme}
            items={[
              { label: t("फ़ार्मासिस्ट का नाम", "Pharmacist name"), value: medicalInfo.pharmacistName || t("दर्ज नहीं", "Not provided") },
              { label: t("फ़ार्मासिस्ट रजिस्ट्रेशन नं.", "Pharmacist reg. no."), value: medicalInfo.pharmacistRegNo || t("दर्ज नहीं", "Not provided"), mono: true },
              {
                label: t("लाइसेंस धारक / प्रकार", "Licence holder / type"),
                value: `${medicalInfo.licenceHolderName || shop.name} (${medicalInfo.pharmacyType === "hospital" ? t("अस्पताल फ़ार्मेसी", "Hospital") : t("रिटेल फ़ार्मेसी", "Retail")})`,
              },
            ]}
          />
        </div>
      </div>
      <p className={cx("text-[11px]", theme.mutedCls)}>
        {t("स्टॉक अपडेट:", "Stock updated:")} {lang === "hi" ? medicalInfo.lastStockUpdatedLabel.hi : medicalInfo.lastStockUpdatedLabel.en}
      </p>
      {medicalInfo.hospitalPriceList && medicalInfo.hospitalPriceList.length > 0 && (
        <div className={cx(theme.tileCls, "rounded-xl p-3 space-y-2")}>
          <div className={cx("text-xs font-bold", theme.titleCls)}>
            {t("अस्पताल फ़ार्मेसी मूल्य सूची — PTR व PTC/MRP", "Hospital Pharmacy Price List — PTR & PTC (MRP)")}
          </div>
          <div className="overflow-x-auto">
            <table className={cx("w-full text-left text-xs", theme.bodyCls)}>
              <thead className={cx("border-b", theme.dividerCls, theme.mutedCls)}>
                <tr>
                  <th className="py-1.5 pr-3">{t("ब्रांड / जेनेरिक", "Brand / Generic")}</th>
                  <th className="py-1.5 pr-3">{t("निर्माता", "Manufacturer")}</th>
                  <th className="py-1.5 pr-3">PTR ₹</th>
                  <th className="py-1.5 pr-3">PTC / MRP ₹</th>
                  <th className="py-1.5">{t("स्टॉक", "Stock")}</th>
                </tr>
              </thead>
              <tbody>
                {medicalInfo.hospitalPriceList.map((row, idx) => (
                  <tr key={`${row.brandName}-${idx}`} className={cx("border-b last:border-0", theme.dividerCls)}>
                    <td className="py-1.5 pr-3 font-medium">
                      <div>{row.brandName}</div>
                      <div className={cx("text-[11px]", theme.mutedCls)}>{row.genericName}</div>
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
    </SectionCard>
  ) : null;

  const catalogSection = isServiceType ? (
    serviceEntries.length > 0 || categoryConfig.id === "other" ? (
      <SectionCard
        theme={theme}
        title={lang === "hi" ? bizProfile.publicSectionTitleHi : bizProfile.publicSectionTitleEn}
        right={shop.serviceProfile?.serviceAreas ? <span className={cx("text-xs font-semibold", theme.mutedCls)}>📍 {shop.serviceProfile.serviceAreas}</span> : null}
      >
        {serviceEntries.length === 0 ? (
          <p className={cx("text-xs", theme.mutedCls)}>{t("रेट और बुकिंग के लिए ऊपर कॉल या WhatsApp बटन से संपर्क करें।", "Call or WhatsApp for rates & booking.")}</p>
        ) : (
          <CatalogView theme={theme} entries={serviceEntries} />
        )}
      </SectionCard>
    ) : null
  ) : (
    <SectionCard
      theme={theme}
      title={t(`उपलब्ध दवाएँ (${filteredItems.length})`, `Medicines in stock (${filteredItems.length})`)}
    >
      {itemCategories.length > 1 && (
        <FilterChips
          theme={theme}
          active={activeCatTab}
          onPick={setActiveCatTab}
          options={[{ id: "ALL", label: t("सभी", "All") }, ...itemCategories.map((c) => ({ id: c, label: c }))]}
        />
      )}
      {catalogEntries.length === 0 ? (
        <p className={cx("text-xs", theme.mutedCls)}>
          {availableItems.length === 0
            ? t("अभी दवाएँ नहीं जोड़ी गई हैं। सीधे WhatsApp पर पूछें।", "No medicines listed yet. Ask on WhatsApp.")
            : t("इस खोज में कोई दवा नहीं मिली।", "No matching medicines.")}
        </p>
      ) : (
        <CatalogView theme={theme} entries={catalogEntries} />
      )}
    </SectionCard>
  );

  return (
    <div
      style={categoryConfig.accent.cssVars as React.CSSProperties}
      className={cx("max-w-5xl mx-auto space-y-4 pb-28 md:pb-8", theme.pageCls)}
    >
      {/* 108 emergency banner for hospitals / ambulances */}
      {categoryConfig.publicPage.sections.includes("emergency_108_banner") &&
        (() => {
          const Banner = PUBLIC_SECTION_REGISTRY.emergency_108_banner;
          return <Banner shop={shop} categoryConfig={categoryConfig} featureFlags={featureFlags} />;
        })()}

      {isDesignPreview && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-semibold text-amber-900">
          {t("डिज़ाइन प्रीव्यू:", "Design preview:")} {lang === "hi" ? theme.labelHi : theme.labelEn}.{" "}
          {t("यह सिर्फ़ झलक है, सेव नहीं हुआ है।", "This is only a preview, nothing is saved.")}
        </div>
      )}

      {/* Owner preview bar (template is changed in the dashboard settings) */}
      {data.isOwner && (
        <div className="bg-white rounded-2xl border border-[#D4E6EC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-card text-slate-800">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-[#0A5A72]">{t("आपका पब्लिक पेज", "Your public page")}</span>
            <span className="px-2 py-0.5 rounded-full bg-[#E7F3F6] text-[#0A5A72] font-semibold text-[11px]">
              {t("डिज़ाइन:", "Design:")} {lang === "hi" ? theme.labelHi : theme.labelEn}
            </span>
            {data.isOwnerPreview && data.previewMessageHi && (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-semibold text-[11px]">{data.previewMessageHi}</span>
            )}
          </div>
          <Link href="/shopkeeper?tab=settings" className="inline-flex items-center gap-1.5 font-bold text-[#0A5A72] hover:underline">
            <Settings className="w-3.5 h-3.5" />
            {t("डिज़ाइन बदलें →", "Change design →")}
          </Link>
        </div>
      )}

      <StoreHero
        theme={theme}
        kind={kind}
        name={shop.name}
        kindLabel={kindLabel}
        address={cleanAddress}
        hoursLabel={formatHoursHi(shop.openingHours)}
        open={is24x7 || shop.openNow}
        openLabel={openLabel}
        tagline={tagline}
        badges={badges}
        actions={heroActions}
        stats={stats}
        verifiedCount={verifiedDocsCount}
        rating={typeof shop.reviewsCount === "number" && shop.rating != null ? { value: shop.rating, count: shop.reviewsCount } : null}
        topRight={langToggle}
        search={searchBox}
      />

      {theme.trustFirst && licencePanel}
      {theme.trustFirst && medicalSection}

      {/* Booking banner for non-health categories when booking is on */}
      {categoryConfig.id !== "health" && bookingAllowed && effectiveSpec && (
        <SectionCard theme={theme}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className={cx("font-bold text-base", theme.titleCls)}>{effectiveSpec.dashboardLabelHi} उपलब्ध है</p>
              <p className={cx("text-xs", theme.mutedCls)}>ऑनलाइन समय चुनें और तुरंत अनुरोध भेजें</p>
            </div>
            <button
              type="button"
              onClick={() => setBookingOpen(true)}
              className={cx("min-h-[48px] px-5 font-bold text-sm cursor-pointer", theme.btnRadiusCls, theme.accentBtnCls)}
            >
              अभी बुक करें
            </button>
          </div>
        </SectionCard>
      )}

      {catalogSection}

      {!theme.trustFirst && medicalSection}

      <div className={cx("grid grid-cols-1 gap-4", theme.trustFirst ? "" : "md:grid-cols-2")}>
        {!theme.trustFirst && licencePanel}
        <MapCard theme={theme} title={shop.name} embedUrl={osmEmbed} directionsUrl={directionsUrl} />
      </div>

      {/* Category sections (doctors, facilities, fleet, offers...) */}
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

      <MobileActionBar theme={theme} actions={barActions} />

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
              <h3 className="text-lg font-bold text-slate-900">
                {categoryConfig.id === "health"
                    ? "OPD / अपॉइंटमेंट पूछताछ"
                    : "सीधी पूछताछ भेजें"}
              </h3>
              <button type="button" onClick={() => setInquiryOpen(false)} className="text-sm text-slate-500 font-semibold">
                बंद करें
              </button>
            </div>
            <input
              required
              value={inqName}
              onChange={(e) => setInqName(e.target.value)}
              placeholder="आपका नाम *"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base"
            />
            <input
              required
              value={inqPhone}
              onChange={(e) => setInqPhone(e.target.value)}
              placeholder="मोबाइल नंबर *"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base"
            />
            <input
              value={inqTime}
              onChange={(e) => setInqTime(e.target.value)}
              placeholder="पसंदीदा समय (जैसे सुबह 11 बजे)"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base"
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
              className="w-full p-3 rounded-xl border border-slate-300 text-base"
            />
            {inqMsg && <p className="text-sm font-semibold text-teal-800">{inqMsg}</p>}
            <button
              type="submit"
              disabled={inqBusy}
              className="w-full min-h-[48px] rounded-xl bg-slate-900 text-white font-bold text-base"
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
