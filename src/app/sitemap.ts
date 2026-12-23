import type { MetadataRoute } from "next";
import { listShops } from "@/lib/repo";
import { evaluateShopVisibility } from "@/lib/compliance";
import { SITE_URL } from "@/lib/seo/schema";

const SEO_CITIES = [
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
];

const SEO_VERTICALS = [
  "medical-store",
  "hospital",
  "clinic",
  "doctor",
  "ambulance",
  "wholesaler",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${SITE_URL}/category/medical`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/category/healthcare`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/category/ambulance`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/doctors`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/shops`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/support`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
  ];

  const cityRoutes: MetadataRoute.Sitemap = SEO_VERTICALS.flatMap((vertical) =>
    SEO_CITIES.map((city) => ({
      url: `${SITE_URL}/${vertical}/${city}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.75,
    }))
  );

  let shopRoutes: MetadataRoute.Sitemap = [];
  try {
    const shops = await listShops();
    shopRoutes = shops
      .filter((s) => evaluateShopVisibility(s).publiclyVisible)
      .slice(0, 500)
      .map((s) => ({
        url: `${SITE_URL}/s/${encodeURIComponent(s.slug || s.id)}`,
        lastModified: s.updatedAt ? new Date(s.updatedAt) : now,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      }));
  } catch {
    shopRoutes = [];
  }

  return [...staticRoutes, ...cityRoutes, ...shopRoutes];
}
