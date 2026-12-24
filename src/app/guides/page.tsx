import type { Metadata } from "next";
import { GuidesIndexView } from "@/components/guides/GuideViews";
import { buildBreadcrumbSchema, SITE_URL } from "@/lib/seo/schema";

export const metadata: Metadata = {
  title: "Pharmacy & Healthcare Owner Guides | MediList (मेडिलिस्ट)",
  description:
    "8 practical Hindi & English guides for medical store and hospital pharmacy owners: UP FSDA checklist, Form 20/21, pharmacist rules, weekly stock, Marg CSV import, PTR/PTC, counter QR, and PvPI helpline.",
  alternates: { canonical: "/guides" },
  openGraph: {
    title: "Pharmacy & Healthcare Owner Guides | MediList",
    description:
      "Practical bilingual guides for pharmacy owners on compliance, CSV stock imports, counter QR posters, and PvPI reporting.",
    url: `${SITE_URL}/guides`,
    type: "website",
    siteName: "MediList (मेडिलिस्ट)",
  },
};

export default function GuidesPage() {
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "Guides", url: "/guides" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      <GuidesIndexView />
    </>
  );
}
