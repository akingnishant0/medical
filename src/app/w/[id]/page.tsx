import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Truck, ArrowLeft, IndianRupee, ShieldAlert, ExternalLink } from "lucide-react";
import { getShopTheme, isShopThemeId } from "@/lib/shop-themes";
import {
  CatalogView,
  LicencePanel,
  MapCard,
  MobileActionBar,
  SectionCard,
  StoreHero,
  cx,
  type CatalogEntry,
  type StoreAction,
  type StoreBadge,
  type StoreStat,
} from "@/components/storefront/Storefront";
import { findWholesalerByIdRepo, listFreshWholesaleRatesRepo, listCatalogItems } from "@/lib/repo";
import { getStore } from "@/lib/store";
import { verifySessionToken } from "@/lib/security";
import {
  emptyWholesalerCompliance,
  isWholesalerPubliclyVisible,
  licenceExpired,
  wholesalerDealsInMedicine,
} from "@/lib/wholesaler-compliance";

export default function WholesalerPublicPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ design?: string }>;
}) {
  return (
    <Suspense fallback={<div className="max-w-3xl mx-auto p-6 text-sm text-slate-500">लोड हो रहा है...</div>}>
      <WholesalerPublicInner params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function WholesalerPublicInner({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ design?: string }>;
}) {
  await connection();
  const { id } = await params;
  const { design } = await searchParams;
  const ws = await findWholesalerByIdRepo(id);
  if (!ws) notFound();

  if (!isWholesalerPubliclyVisible(ws)) {
    const cookieStore = await cookies();
    const wsSess = verifySessionToken(cookieStore.get("dy_wholesaler_session")?.value);
    const admSess = verifySessionToken(cookieStore.get("dy_admin_session")?.value);
    const isOwner = Boolean(wsSess && wsSess.role === "wholesaler" && wsSess.wholesalerId === ws.id);
    const isAdmin = Boolean(admSess && (admSess.role === "admin" || admSess.role === "ops"));
    if (!isOwner && !isAdmin) {
      return (
        <div className="max-w-xl mx-auto px-4 py-12 text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
            <ShieldAlert className="w-4 h-4" /> एडमिन सत्यापन लंबित
          </div>
          <h1 className="text-xl font-bold text-slate-900">{ws.name}</h1>
          <p className="text-sm text-slate-600">
            यह होलसेल / मेडिकल लिस्टिंग अभी एडमिन जाँच की प्रक्रिया में है — सत्यापन पूरा होने के बाद ही पब्लिक साइट पर दिखेगी।
          </p>
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0A5A72] hover:underline">
            <ArrowLeft className="w-4 h-4" /> होमपेज पर वापस जाएँ
          </Link>
        </div>
      );
    }
  }

  const [allRates, catalog] = await Promise.all([
    listFreshWholesaleRatesRepo().catch(() => []),
    listCatalogItems().catch(() => []),
  ]);

  const myRates = allRates
    .filter((r) => r.wholesalerId === ws.id)
    .map((r) => {
      const cat = catalog.find((c) => c.id === r.catalogItemId);
      return {
        ...r,
        itemName: cat?.nameHi || r.catalogItemId,
      };
    });

  const compliance = ws.compliance || emptyWholesalerCompliance();
  const medicine = wholesalerDealsInMedicine(ws.categories);
  // Licence details and photos are public only after an admin has checked them.
  const verified = compliance.status === "verified" && Boolean(compliance.verifiedAt);
  const expired = verified && licenceExpired(compliance);
  const photoBase = `/api/wholesaler/photo/${encodeURIComponent(ws.id)}`;
  const promoCard = getStore().adCampaigns.find((c) => c.active && c.placement === "shop_banner");

  const hasCoords = Boolean(ws.location && (ws.location.lat !== 0 || ws.location.lng !== 0));
  const osmEmbed = hasCoords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${ws.location.lng - 0.006},${ws.location.lat - 0.005},${ws.location.lng + 0.006},${ws.location.lat + 0.005}&layer=mapnik&marker=${ws.location.lat},${ws.location.lng}`
    : null;
  const directionsUrl = hasCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${ws.location.lat},${ws.location.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${ws.name} ${ws.area}`)}`;

  // "?design=<id>" shows a template as a preview only (nothing is saved).
  const isDesignPreview = isShopThemeId(design) && design !== ws.uiTheme;
  const theme = getShopTheme(isDesignPreview ? design : ws.uiTheme, "wholesaler");
  const fullAddress = compliance.address
    ? `${compliance.address}${compliance.pincode ? ` - ${compliance.pincode}` : ""}`
    : ws.area;
  const waOrder = `https://wa.me/${ws.phone}?text=${encodeURIComponent(`नमस्ते ${ws.name}, मुझे थोक रेट/ऑर्डर की जानकारी चाहिए।`)}`;
  const actions: StoreAction[] = [
    { key: "whatsapp", label: "WhatsApp ऑर्डर", icon: "whatsapp", href: waOrder, external: true },
    { key: "call", label: "कॉल करें", icon: "call", href: `tel:+${ws.phone}` },
    { key: "directions", label: "रास्ता देखें", icon: "directions", href: directionsUrl, external: true },
  ];
  const badges: StoreBadge[] = [];
  if (verified && !expired) badges.push({ label: "एडमिन सत्यापित", tone: "ok" });
  if (expired) badges.push({ label: "लाइसेंस की तारीख़ निकल गई", tone: "danger" });
  if (ws.delivers) badges.push({ label: "डिलीवरी उपलब्ध", tone: "info" });
  if (ws.minOrder > 0) badges.push({ label: `न्यूनतम ऑर्डर ₹${ws.minOrder}`, tone: "warn" });
  const stats: StoreStat[] = [
    { label: "आज के रेट", value: String(myRates.length) },
    { label: ws.delivers ? "डिलीवरी" : "पिकअप", value: ws.delivers ? "हाँ" : "दुकान से" },
    { label: "लाइसेंस", value: verified ? (expired ? "नवीनीकरण बाकी" : "सत्यापित") : "जाँच बाकी" },
  ];
  const rateEntries: CatalogEntry[] = myRates.map((r) => ({
    key: r.id,
    title: r.itemName,
    sub: `${r.packSize} • ${r.validOn}`,
    price: r.rate,
    href: `https://wa.me/${ws.phone}?text=${encodeURIComponent(`नमस्ते ${ws.name}, मुझे "${r.itemName} (${r.packSize})" ₹${r.rate} के रेट पर चाहिए।`)}`,
    hrefLabel: "ऑर्डर करें",
    icon: "pill",
  }));

  const licenceRows: Array<{ label: string; value: string; mono?: boolean }> = [
    compliance.licenceHolderName && { label: "लाइसेंस होल्डर", value: compliance.licenceHolderName },
    compliance.pharmacistName && {
      label: "फ़ार्मासिस्ट / सक्षम व्यक्ति",
      value: `${compliance.pharmacistName}${compliance.pharmacistRegNo ? ` (${compliance.pharmacistRegNo})` : ""}`,
    },
    compliance.drugLicense20b && { label: "ड्रग लाइसेंस (Form 20B)", value: compliance.drugLicense20b, mono: true },
    compliance.drugLicense21b && { label: "ड्रग लाइसेंस (Form 21B)", value: compliance.drugLicense21b, mono: true },
    compliance.drugLicenseValidTill && { label: "वैध तारीख़ तक", value: compliance.drugLicenseValidTill },
    compliance.gstin && { label: "GSTIN", value: compliance.gstin, mono: true },
  ].filter((x): x is { label: string; value: string; mono?: boolean } => Boolean(x));

  const licencePanel = (
    <LicencePanel theme={theme} entries={[]} heading="ड्रग लाइसेंस और GSTIN">
      {verified ? (
        <div className="space-y-3">
          <span className={cx("inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold", expired ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800")}>
            {expired
              ? "ड्रग लाइसेंस की तारीख़ निकल चुकी है"
              : `✓ एडमिन से सत्यापित${compliance.verifiedAt ? ` • ${compliance.verifiedAt.slice(0, 10)}` : ""}`}
          </span>
          <div className="flex flex-col sm:flex-row gap-3">
            {compliance.vendorPhotoPath && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`${photoBase}/vendor`}
                alt={`${compliance.licenceHolderName || ws.name} की फ़ोटो`}
                className="w-20 h-20 rounded-2xl object-cover border border-black/10 shrink-0"
              />
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
              {licenceRows.map((row) => (
                <div key={row.label} className={cx(theme.tileCls, "rounded-xl p-2.5 text-xs")}>
                  <div className={cx("text-[11px]", theme.mutedCls)}>{row.label}</div>
                  <div className={cx("font-semibold", theme.titleCls, row.mono && "font-mono")}>{row.value}</div>
                </div>
              ))}
            </div>
          </div>
          {compliance.licencePhotoPath && (
            <a
              href={`${photoBase}/licence`}
              target="_blank"
              rel="noreferrer"
              className={cx("inline-flex items-center gap-1 text-xs font-bold hover:underline", theme.accentTextCls)}
            >
              लाइसेंस की फ़ोटो देखें <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      ) : medicine ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
          <span>इस होलसेलर के ड्रग लाइसेंस की एडमिन जाँच अभी बाकी है। ख़रीद से पहले लाइसेंस की कॉपी माँग लें।</span>
        </div>
      ) : (
        <p className={cx("text-xs", theme.mutedCls)}>थोक विक्रेता ने अभी कोई पब्लिक लाइसेंस / GSTIN दस्तावेज़ नहीं जोड़ा है।</p>
      )}
    </LicencePanel>
  );

  return (
    <div className={cx("max-w-4xl mx-auto space-y-4 pb-28 md:pb-10", theme.pageCls)}>
      <Link
        href="/shops"
        className={cx("inline-flex items-center gap-1.5 text-xs font-semibold hover:underline", theme.mutedCls)}
      >
        <ArrowLeft className="w-3.5 h-3.5" /> सभी दुकानें
      </Link>

      {isDesignPreview && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-semibold text-amber-900">
          डिज़ाइन प्रीव्यू: {theme.labelHi}. यह सिर्फ़ झलक है, सेव नहीं हुआ है।
        </div>
      )}

      <StoreHero
        theme={theme}
        kind="wholesaler"
        name={ws.name}
        kindLabel={medicine ? "दवा होलसेलर (थोक विक्रेता)" : "थोक विक्रेता"}
        address={fullAddress}
        hoursLabel={ws.delivers ? "डिलीवरी उपलब्ध" : "दुकान से पिकअप"}
        open
        openLabel={verified && !expired ? "सत्यापित होलसेलर" : "होलसेलर"}
        tagline={
          medicine
            ? "दवाइयों के आज के थोक रेट देखें, ड्रग लाइसेंस जाँचें और सीधे WhatsApp पर ऑर्डर भेजें।"
            : "आज के थोक रेट देखें और सीधे मालिक से WhatsApp या कॉल पर ऑर्डर बुक करें।"
        }
        badges={badges}
        actions={actions}
        stats={stats}
        verifiedCount={verified && !expired ? 1 : 0}
        photoUrl={verified && compliance.vendorPhotoPath ? `${photoBase}/vendor` : null}
      />

      {promoCard && (
        <SectionCard theme={theme} title={promoCard.titleHi || promoCard.title}>
          {promoCard.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={promoCard.imageUrl}
              alt={promoCard.titleHi || promoCard.title}
              className="w-full h-40 sm:h-48 rounded-2xl object-cover"
            />
          )}
          <p className={cx("text-xs", theme.mutedCls)}>
            {promoCard.sponsorName || "प्रायोजित ऑफर"} • {promoCard.body}
          </p>
        </SectionCard>
      )}

      {theme.trustFirst && licencePanel}

      <SectionCard
        theme={theme}
        title={`आज के थोक रेट (${myRates.length})`}
        icon={<IndianRupee className={cx("w-5 h-5", theme.accentTextCls)} />}
        right={
          ws.delivers ? (
            <span className={cx("text-xs font-semibold inline-flex items-center gap-1", theme.mutedCls)}>
              <Truck className="w-3.5 h-3.5" /> डिलीवरी उपलब्ध
            </span>
          ) : null
        }
      >
        {rateEntries.length === 0 ? (
          <p className={cx("text-xs sm:text-sm", theme.mutedCls)}>आज के थोक रेट अभी अपडेट नहीं हुए हैं। सीधे कॉल या WhatsApp पर पूछें।</p>
        ) : (
          <CatalogView theme={theme} entries={rateEntries} />
        )}
      </SectionCard>

      <div className={cx("grid grid-cols-1 gap-4", theme.trustFirst ? "" : "md:grid-cols-2")}>
        {!theme.trustFirst && licencePanel}
        <MapCard theme={theme} title={ws.name} embedUrl={osmEmbed} directionsUrl={directionsUrl} />
      </div>

      <MobileActionBar theme={theme} actions={actions} />
    </div>
  );
}
