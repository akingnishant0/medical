import Link from "next/link";
import type { Metadata } from "next";
import { MapPin, ShieldCheck, ArrowRight, Phone, Building2 } from "lucide-react";
import { listShops, listWholesalersRepo } from "@/lib/repo";
import { evaluateShopVisibility } from "@/lib/compliance";
import { isWholesalerPubliclyVisible } from "@/lib/wholesaler-compliance";
import { resolveCategoryId } from "@/config/categories";
import { buildBreadcrumbSchema, SITE_URL } from "@/lib/seo/schema";
import type { Shop, Wholesaler } from "@/lib/types";

export type SeoVertical =
  | "medical-store"
  | "hospital"
  | "clinic"
  | "doctor"
  | "ambulance"
  | "wholesaler";

export const APPROVED_SEO_CITIES = [
  "lucknow",
  "kanpur",
  "varanasi",
  "agra",
  "prayagraj",
  "meerut",
  "ghaziabad",
  "noida",
  "bareilly",
  "moradabad",
  "aligarh",
  "gorakhpur",
  "sambhal",
  "delhi",
  "jaipur",
  "patna",
] as const;

export const SEO_VERTICALS: SeoVertical[] = [
  "medical-store",
  "hospital",
  "clinic",
  "doctor",
  "ambulance",
  "wholesaler",
];

const APPROVED_CITY_SET = new Set<string>(APPROVED_SEO_CITIES);

export function isApprovedSeoCity(citySlug: string): boolean {
  return APPROVED_CITY_SET.has(decodeURIComponent(citySlug || "").trim().toLowerCase());
}

const VERTICAL_META: Record<
  SeoVertical,
  {
    titleEn: string;
    titleHi: string;
    descEn: string;
    hubHref: string;
  }
> = {
  "medical-store": {
    titleEn: "Medical Stores & Pharmacies",
    titleHi: "मेडिकल स्टोर और फ़ार्मेसी",
    descEn: "Find verified medical stores, 24x7 chemists, and medicine availability",
    hubHref: "/category/medical",
  },
  hospital: {
    titleEn: "Hospitals & Nursing Homes",
    titleHi: "अस्पताल और नर्सिंग होम",
    descEn: "Find hospitals, 24x7 emergency care, OPD timings, and bed availability",
    hubHref: "/category/healthcare",
  },
  clinic: {
    titleEn: "Clinics & Diagnostics",
    titleHi: "क्लिनिक और पैथोलॉजी लैब",
    descEn: "Find nearby clinics, polyclinics, dental care, and pathology labs",
    hubHref: "/category/healthcare",
  },
  doctor: {
    titleEn: "Doctors & OPD Timings",
    titleHi: "डॉक्टर और OPD अपॉइंटमेंट",
    descEn: "Find qualified doctors, OPD timings, and clinic addresses",
    hubHref: "/doctors",
  },
  ambulance: {
    titleEn: "24x7 Ambulance Services",
    titleHi: "24×7 एम्बुलेंस सेवाएँ",
    descEn: "Find BLS, ALS, and ICU ambulance operators and emergency 108 details",
    hubHref: "/category/ambulance",
  },
  wholesaler: {
    titleEn: "Medicine Wholesalers & Distributors",
    titleHi: "दवा थोक विक्रेता और डिस्ट्रीब्यूटर्स",
    descEn: "Find licensed wholesale medicine distributors and pharma stockists",
    hubHref: "/category/medical",
  },
};

export function matchesSeoVertical(shop: Shop, vertical: SeoVertical): boolean {
  const cat = resolveCategoryId(shop.categoryId || shop.category, shop.name);
  if (vertical === "medical-store") return cat === "medical";
  if (vertical === "ambulance") return cat === "ambulance";
  if (vertical === "wholesaler") return false;
  if (cat !== "health") return false;

  const facilityType = String(shop.profile?.facilityType || "").toLowerCase();
  const hay = `${shop.category} ${shop.name}`.toLowerCase();

  if (vertical === "hospital") {
    if (facilityType === "hospital" || facilityType === "nursing_home") return true;
    if (facilityType === "clinic" || facilityType === "lab" || facilityType === "diagnostic" || facilityType === "doctor") {
      return false;
    }
    return /hospital|nursing\s*home|अस्पताल|हॉस्पिटल|नर्सिंग\s*होम|trauma|multispeciality/.test(hay);
  }

  if (vertical === "clinic") {
    if (facilityType === "clinic" || facilityType === "lab" || facilityType === "diagnostic") return true;
    if (facilityType === "hospital" || facilityType === "nursing_home" || facilityType === "doctor") return false;
    return /clinic|polyclinic|diagnostic|pathology|lab|dental|क्लिनिक|लैब|डेंटल/.test(hay);
  }

  // vertical === "doctor"
  if (facilityType === "doctor") return true;
  if (Array.isArray(shop.profile?.doctors) && shop.profile.doctors.length > 0) return true;
  return /(^|\s)(dr\.?|doctor|डॉ\.?|डॉक्टर|physician|surgeon|specialist)\b/.test(hay);
}

export interface SeoCityListingItem {
  id: string;
  name: string;
  area: string;
  address: string;
  openingHours?: string;
  href: string;
  verified: boolean;
}

export function filterSeoCityItemsFromData(
  vertical: SeoVertical,
  citySlug: string,
  shops: Shop[],
  wholesalers: Wholesaler[]
): SeoCityListingItem[] {
  const cityLower = formatCityName(citySlug).toLowerCase();
  if (vertical === "wholesaler") {
    return wholesalers
      .filter((w) => isWholesalerPubliclyVisible(w) && (w.area.toLowerCase().includes(cityLower) || cityLower === "india"))
      .map((w) => ({
        id: w.id,
        name: w.name,
        area: w.area,
        address: w.compliance?.address || w.area,
        href: `/w/${w.id}`,
        verified: w.compliance?.status === "verified",
      }));
  }

  return shops
    .filter((s) => evaluateShopVisibility(s).publiclyVisible)
    .filter((s) => matchesSeoVertical(s, vertical))
    .filter((s) => {
      const hay = `${s.area} ${s.address}`.toLowerCase();
      return hay.includes(cityLower) || cityLower === "india";
    })
    .map((s) => ({
      id: s.id,
      name: s.name,
      area: s.area,
      address: s.address,
      openingHours: s.openingHours,
      href: `/s/${s.slug || s.id}`,
      verified: s.planStatus === "active",
    }));
}

export async function getSeoCityItems(
  vertical: SeoVertical,
  citySlug: string
): Promise<SeoCityListingItem[]> {
  try {
    if (vertical === "wholesaler") {
      const ws = await listWholesalersRepo();
      return filterSeoCityItemsFromData(vertical, citySlug, [], ws);
    }
    const all = await listShops();
    return filterSeoCityItemsFromData(vertical, citySlug, all, []);
  } catch {
    return [];
  }
}

function formatCityName(rawSlug: string): string {
  const decoded = decodeURIComponent(rawSlug || "").trim();
  if (!decoded) return "India";
  return decoded
    .replace(/-/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export async function buildCityMetadata(vertical: SeoVertical, citySlug: string): Promise<Metadata> {
  const city = formatCityName(citySlug);
  const meta = VERTICAL_META[vertical];
  const approved = isApprovedSeoCity(citySlug);
  const items = approved ? await getSeoCityItems(vertical, citySlug) : [];
  const indexable = approved && items.length > 0;

  const title = `${meta.titleEn} in ${city} | ${meta.titleHi} — MediList`;
  const description = `${meta.descEn} in ${city} on MediList (medilist.in). Direct contact, timings & verified listings with zero commission.`;
  const canonical = `/${vertical}/${encodeURIComponent(citySlug.toLowerCase())}`;

  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: indexable, follow: true },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}${canonical}`,
      type: "website",
      siteName: "MediList (मेडिलिस्ट)",
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export async function CityLandingPage({
  vertical,
  citySlug,
}: {
  vertical: SeoVertical;
  citySlug: string;
}) {
  const city = formatCityName(citySlug);
  const meta = VERTICAL_META[vertical];
  const items = await getSeoCityItems(vertical, citySlug);

  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: meta.titleEn, url: meta.hubHref },
    { name: city, url: `/${vertical}/${encodeURIComponent(citySlug.toLowerCase())}` },
  ]);

  const popularCities = ["lucknow", "kanpur", "varanasi", "noida", "delhi", "sambhal"];

  return (
    <div className="space-y-6 pb-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <nav aria-label="Breadcrumb" className="text-xs text-slate-600 flex items-center gap-1.5 flex-wrap">
        <Link href="/" className="hover:underline font-semibold text-[#0A5A72]">
          MediList
        </Link>
        <span>/</span>
        <Link href={meta.hubHref} className="hover:underline">
          {meta.titleEn}
        </Link>
        <span>/</span>
        <span className="font-semibold text-slate-900">{city}</span>
      </nav>

      <header className="rounded-3xl bg-gradient-to-br from-[#074457] via-[#0A5A72] to-[#0B8763] text-white p-6 space-y-2 shadow-lift">
        <h1 className="text-2xl sm:text-3xl font-bold">
          {meta.titleEn} in {city}
        </h1>
        <p className="text-sm text-emerald-50/90">
          {meta.titleHi} — {city} | {meta.descEn}
        </p>
      </header>

      {items.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className="bg-white rounded-2xl border border-[#DDEAEF] p-4 space-y-2 shadow-card hover:shadow-lift transition block"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-bold text-[#0A5A72] text-base">{item.name}</h2>
                {item.verified && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5" /> Verified
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {item.address} ({item.area})
                </span>
              </p>
              {item.openingHours && (
                <p className="text-xs text-slate-500">Timings: {item.openingHours}</p>
              )}
            </Link>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#DDEAEF] p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#0A5A72] font-bold">
            <Building2 className="w-5 h-5" />
            <span>Explore verified {meta.titleEn.toLowerCase()} near {city}</span>
          </div>
          <p className="text-sm text-slate-600">
            Search live availability, nearby verified stores, and hospitals around {city} or list your medical business for free.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href={meta.hubHref}
              className="min-h-[44px] px-4 rounded-xl bg-[#0A5A72] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              Browse All {meta.titleEn} <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/vendor"
              className="min-h-[44px] px-4 rounded-xl border border-[#0A5A72] text-[#0A5A72] text-xs font-bold inline-flex items-center gap-1.5"
            >
              List Your Business
            </Link>
            <a
              href="tel:108"
              className="min-h-[44px] px-4 rounded-xl bg-rose-50 text-rose-800 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Phone className="w-4 h-4" /> Emergency 108
            </a>
          </div>
        </div>
      )}

      <section className="bg-white rounded-2xl border border-[#DDEAEF] p-4 space-y-2">
        <h2 className="text-sm font-bold text-slate-900">Other Cities</h2>
        <div className="flex flex-wrap gap-2">
          {popularCities.map((c) => (
            <Link
              key={c}
              href={`/${vertical}/${c}`}
              className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 capitalize"
            >
              {meta.titleEn} in {c}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
