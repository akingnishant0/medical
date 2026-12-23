import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo/schema";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/category/",
          "/doctors",
          "/shops",
          "/medical-store/",
          "/hospital/",
          "/clinic/",
          "/doctor/",
          "/ambulance/",
          "/wholesaler/",
          "/s/",
          "/support",
          "/privacy",
        ],
        disallow: [
          "/admin",
          "/shopkeeper",
          "/wholesaler",
          "/vendor",
          "/account",
          "/assistant",
          "/api/",
          "/a/",
          "/b/",
          "/q/",
          "/search?",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
