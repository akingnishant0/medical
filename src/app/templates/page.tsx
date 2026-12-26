import type { Metadata } from "next";
import { TemplateGallery } from "@/components/templates/TemplateGallery";
import { buildBreadcrumbSchema, SITE_URL } from "@/lib/seo/schema";

export const metadata: Metadata = {
  title: "15 Page Designs for Medical Stores, Hospitals & Wholesalers | MediList",
  description:
    "See all 15 MediList public page designs with full sample pages for medical stores, hospitals, clinics and medicine wholesalers. Switch designs any time.",
  alternates: { canonical: "/templates" },
  openGraph: {
    title: "MediList — 15 page designs",
    description: "Full sample pages for every design. Pick one when you register.",
    url: `${SITE_URL}/templates`,
    type: "website",
    siteName: "MediList (मेडिलिस्ट)",
  },
};

export default function TemplatesPage() {
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "Designs", url: "/templates" },
  ]);
  return (
    <div className="max-w-6xl mx-auto pb-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      <TemplateGallery />
    </div>
  );
}
