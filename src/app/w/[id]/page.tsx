import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Phone, MessageCircle, Truck, MapPin, ArrowLeft, IndianRupee, ShieldCheck, ShieldAlert, ExternalLink } from "lucide-react";
import { findWholesalerByIdRepo, listFreshWholesaleRatesRepo, listCatalogItems } from "@/lib/repo";
import { getStore } from "@/lib/store";
import {
  emptyWholesalerCompliance,
  licenceExpired,
  wholesalerDealsInMedicine,
} from "@/lib/wholesaler-compliance";

export default function WholesalerPublicPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="max-w-3xl mx-auto p-6 text-sm text-stone-500">लोड हो रहा है...</div>}>
      <WholesalerPublicInner params={params} />
    </Suspense>
  );
}

async function WholesalerPublicInner({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const ws = await findWholesalerByIdRepo(id);
  if (!ws) notFound();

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

  return (
    <div className="max-w-4xl mx-auto space-y-4 pb-10">
      <Link
        href="/shops"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-[#0B2454]"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> सभी दुकानें
      </Link>

      {/* Clean Shop-Style Header Card matching /s/[slug] */}
      <section className="rounded-3xl bg-white border border-stone-200 shadow-card overflow-hidden">
        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#0B2454] text-white flex items-center justify-center font-bold text-xl shrink-0">
              {ws.name.trim().charAt(0).toUpperCase() || "W"}
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold text-stone-900 truncate" translate="no">
                  {ws.name}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                  🚛 थोक विक्रेता
                </span>
              </div>
              <p className="text-xs text-stone-500 flex flex-wrap items-center gap-1.5">
                <span>{(ws.categories || ["Kirana"]).join(", ")}</span>
                <span>•</span>
                <span>{ws.area}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={`tel:+${ws.phone}`}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-900 text-xs font-bold"
            >
              <Phone className="w-4 h-4" /> कॉल
            </a>
            <a
              href={`https://wa.me/${ws.phone}`}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#16B83A] hover:bg-[#11932E] text-white text-xs font-bold"
            >
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </a>
          </div>
        </div>

        <div className="bg-[#0B2454] text-white px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#16B83A] shrink-0" />
            {compliance.address ? `${compliance.address}${compliance.pincode ? ` - ${compliance.pincode}` : ""}` : ws.area}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Truck className="w-3.5 h-3.5 text-[#16B83A]" />
              {ws.delivers ? "डिलीवरी उपलब्ध" : "दुकान से पिकअप"}
            </span>
            {ws.minOrder > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-white/15">न्यूनतम ऑर्डर: ₹{ws.minOrder}</span>
            )}
          </div>
        </div>
      </section>

      {/* Promo / Hero + Highlights Bento matching /s/[slug] */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          className={`md:col-span-2 rounded-3xl p-5 sm:p-6 shadow-card flex flex-col justify-between gap-4 relative overflow-hidden ${
            medicine
              ? "bg-gradient-to-br from-emerald-700 via-teal-700 to-[#0B2454] text-white"
              : "bg-gradient-to-br from-[#0B2454] via-slate-800 to-teal-800 text-white"
          }`}
        >
          {promoCard?.imageUrl && (
            <img
              src={promoCard.imageUrl}
              alt={promoCard.titleHi || promoCard.title}
              className="w-full h-40 sm:h-48 rounded-2xl object-cover border border-white/20"
            />
          )}
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-bold">
              {promoCard
                ? `✨ ${promoCard.sponsorName || "प्रायोजित ऑफर"}`
                : medicine
                  ? "💊 लाइसेंस प्राप्त मेडिकल थोक विक्रेता"
                  : "🚛 सीधा थोक विक्रेता (Wholesaler)"}
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold leading-snug" translate="no">
              {promoCard ? promoCard.titleHi || promoCard.title : `${ws.name} — थोक सप्लाई`}
            </h2>
            <p className="text-xs sm:text-sm text-white/85">
              {promoCard
                ? promoCard.body
                : medicine
                  ? "दवाइयों के आज के थोक रेट देखें, ड्रग लाइसेंस सत्यापित करें और सीधे WhatsApp पर ऑर्डर भेजें।"
                  : "आज के थोक रेट देखें और सीधे दुकान मालिक से WhatsApp या कॉल पर ऑर्डर बुक करें।"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://wa.me/${ws.phone}`}
              target="_blank"
              rel="noreferrer"
              className="min-h-[42px] px-4 rounded-xl bg-[#16B83A] hover:bg-[#11932E] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" /> WhatsApp पर ऑर्डर करें
            </a>
            <a
              href={directionsUrl}
              target="_blank"
              rel="noreferrer"
              className="min-h-[42px] px-4 rounded-xl bg-white text-[#0B2454] hover:bg-stone-100 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <MapPin className="w-4 h-4" /> रास्ता देखें
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3">
          <div className="rounded-3xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col justify-center">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              डिलीवरी व ऑर्डर
            </div>
            <div className="text-base font-extrabold text-stone-900 mt-1">
              {ws.delivers ? "✓ डिलीवरी उपलब्ध" : "दुकान से पिकअप"}
            </div>
            <div className="text-xs text-stone-600 mt-0.5">
              {ws.minOrder > 0 ? `न्यूनतम ऑर्डर: ₹${ws.minOrder}` : "सीधा थोक भाव, बिना बिचौलिए"}
            </div>
          </div>

          <div className="rounded-3xl bg-stone-900 text-white p-4 flex flex-col justify-center">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              {verified ? "✓ एडमिन सत्यापित व्यापार" : "लाइसेंस व पहचान"}
            </div>
            <div className="text-base font-extrabold mt-1">
              {verified
                ? expired
                  ? "लाइसेंस नवीनीकरण बाकी"
                  : "सत्यापित थोक विक्रेता"
                : medicine
                  ? "20B / 21B लाइसेंस जाँच"
                  : "दस्तावेज़ अपडेट"}
            </div>
            <div className="text-xs text-stone-300 mt-0.5">
              {compliance.drugLicense20b || compliance.gstin
                ? [compliance.drugLicense20b && `20B: ${compliance.drugLicense20b}`, compliance.gstin && `GST: ${compliance.gstin}`]
                    .filter(Boolean)
                    .join(" • ")
                : "सीधा मालिक से संपर्क, 0% कमीशन"}
            </div>
          </div>
        </div>
      </section>

      {/* Map + Licenses 2-column section matching /s/[slug] */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="bg-white rounded-3xl border border-stone-200 shadow-card overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between border-b border-stone-100">
            <h2 className="font-bold text-sm text-[#0B2454]">नक्शा</h2>
            <a
              href={directionsUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-[#0B2454] font-semibold inline-flex items-center gap-1 hover:underline"
            >
              Google Maps <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          {osmEmbed ? (
            <iframe title={ws.name} src={osmEmbed} className="w-full h-56 border-0" loading="lazy" />
          ) : (
            <div className="p-6 text-xs text-stone-500">लोकेशन पिन अभी सेट नहीं है — ऊपर Google Maps से खोजें।</div>
          )}
        </section>

        <section id="licences" className="bg-white rounded-3xl border border-stone-200 shadow-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-sm text-[#0B2454] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-600" /> लाइसेंस और सर्टिफ़िकेट
            </h2>
            {verified ? (
              expired ? (
                <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">
                  ड्रग लाइसेंस की तारीख़ निकल चुकी है
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                  ✓ एडमिन से सत्यापित{compliance.verifiedAt ? ` • ${compliance.verifiedAt.slice(0, 10)}` : ""}
                </span>
              )
            ) : null}
          </div>

          {verified ? (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                {compliance.vendorPhotoPath && (
                  <img
                    src={`${photoBase}/vendor`}
                    alt={`${compliance.licenceHolderName || ws.name} की फ़ोटो`}
                    className="w-20 h-20 rounded-2xl object-cover border border-stone-200 shrink-0"
                  />
                )}
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs flex-1">
                  {compliance.licenceHolderName && (
                    <div>
                      <dt className="text-stone-500">लाइसेंस होल्डर</dt>
                      <dd className="font-semibold text-stone-900">{compliance.licenceHolderName}</dd>
                    </div>
                  )}
                  {compliance.pharmacistName && (
                    <div>
                      <dt className="text-stone-500">फ़ार्मासिस्ट / सक्षम व्यक्ति</dt>
                      <dd className="font-semibold text-stone-900">
                        {compliance.pharmacistName}
                        {compliance.pharmacistRegNo ? ` (${compliance.pharmacistRegNo})` : ""}
                      </dd>
                    </div>
                  )}
                  {compliance.drugLicense20b && (
                    <div>
                      <dt className="text-stone-500">ड्रग लाइसेंस (Form 20B)</dt>
                      <dd className="font-mono font-semibold text-stone-900">{compliance.drugLicense20b}</dd>
                    </div>
                  )}
                  {compliance.drugLicense21b && (
                    <div>
                      <dt className="text-stone-500">ड्रग लाइसेंस (Form 21B)</dt>
                      <dd className="font-mono font-semibold text-stone-900">{compliance.drugLicense21b}</dd>
                    </div>
                  )}
                  {compliance.drugLicenseValidTill && (
                    <div>
                      <dt className="text-stone-500">वैध तारीख़ तक</dt>
                      <dd className="font-semibold text-stone-900">{compliance.drugLicenseValidTill}</dd>
                    </div>
                  )}
                  {compliance.gstin && (
                    <div>
                      <dt className="text-stone-500">GSTIN</dt>
                      <dd className="font-mono font-semibold text-stone-900">{compliance.gstin}</dd>
                    </div>
                  )}
                </dl>
              </div>
              {compliance.licencePhotoPath && (
                <a
                  href={`${photoBase}/licence`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0B2454] hover:underline"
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
            <p className="text-xs text-stone-500">
              थोक विक्रेता ने अभी कोई पब्लिक लाइसेंस / GSTIN दस्तावेज़ नहीं जोड़ा है।
            </p>
          )}
          <p className="text-[11px] text-stone-500">
            सुरक्षा सूचना: आधार, PAN जैसे निजी नंबर कभी भी इस पब्लिक पेज पर नहीं दिखाए जाते।
          </p>
        </section>
      </div>

      <section className="bg-white rounded-3xl border border-stone-200 shadow-card p-4 sm:p-5 space-y-3">
        <h2 className="font-bold text-sm sm:text-base text-[#0B2454] flex items-center gap-2">
          <IndianRupee className="w-4 h-4 text-[#16B83A]" /> आज के थोक रेट ({myRates.length})
        </h2>
        {myRates.length === 0 ? (
          <p className="text-xs sm:text-sm text-stone-500">आज के थोक रेट अभी अपडेट नहीं हुए हैं — सीधे कॉल या WhatsApp पर पूछें।</p>
        ) : (
          <div className="divide-y divide-stone-100">
            {myRates.map((r) => (
              <div key={r.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                <div>
                  <div className="font-semibold text-stone-900">{r.itemName}</div>
                  <div className="text-xs text-stone-500">
                    {r.packSize} • {r.validOn}
                  </div>
                </div>
                <div className="font-bold text-[#0B2454]">₹{r.rate}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
