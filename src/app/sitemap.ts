import type { MetadataRoute } from "next";
import { listShops, listWholesalersRepo } from "@/lib/repo";
import { evaluateShopVisibility } from "@/lib/compliance";
import { SITE_URL } from "@/lib/seo/schema";
import {
  APPROVED_SEO_CITIES,
  SEO_VERTICALS,
  filterSeoCityItemsFromData,
} from "@/components/seo/CityLandingPage";
import { PHARMACY_GUIDES } from "@/data/pharmacy-guides";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${SITE_URL}/category/medical`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/category/healthcare`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/category/ambulance`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/doctors`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/shops`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/features`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/fsda-order`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/guides`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    ...PHARMACY_GUIDES.map((g) => ({
      url: `${SITE_URL}/guides/${g.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    { url: `${SITE_URL}/support`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
  ];

  let shops: Awaited<ReturnType<typeof listShops>> = [];
  let wholesalers: Awaited<ReturnType<typeof listWholesalersRepo>> = [];
  try {
    [shops, wholesalers] = await Promise.all([listShops(), listWholesalersRepo()]);
  } catch {
    shops = [];
    wholesalers = [];
  }

  // Only include city-vertical pages that actually have >= 1 indexable listing
  const cityRoutes: MetadataRoute.Sitemap = SEO_VERTICALS.flatMap((vertical) =>
    APPROVED_SEO_CITIES.filter(
      (city) => filterSeoCityItemsFromData(vertical, city, shops, wholesalers).length > 0
    ).map((city) => ({
      url: `${SITE_URL}/${vertical}/${city}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.75,
    }))
  );

  const shopRoutes: MetadataRoute.Sitemap = shops
    .filter((s) => evaluateShopVisibility(s).publiclyVisible)
    .slice(0, 500)
    .map((s) => ({
      url: `${SITE_URL}/s/${encodeURIComponent(s.slug || s.id)}`,
      lastModified: s.updatedAt ? new Date(s.updatedAt) : now,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));

  return [...staticRoutes, ...cityRoutes, ...shopRoutes];
}
