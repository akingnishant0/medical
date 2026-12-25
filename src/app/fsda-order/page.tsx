import type { Metadata } from "next";
import { FsdaOrderView } from "@/components/guides/GuideViews";
import { UP_FSDA_FAQS } from "@/data/pharmacy-guides";
import { buildBreadcrumbSchema, SITE_URL } from "@/lib/seo/schema";

export const metadata: Metadata = {
  title: "UP FSDA Pharmacy Website & Counter Compliance Guide | MediList",
  description:
    "Complete Hindi & English guide to UP pharmacy website, drug licence (Form 20/21/20B/21B), registered pharmacist, weekly stock updates, hospital PTR/PTC, and PvPI ADR helpline.",
  alternates: { canonical: "/fsda-order" },
  openGraph: {
    title: "UP FSDA Pharmacy Website & Counter Compliance Guide | MediList",
    description:
      "Bilingual guide for medical stores and hospital pharmacies on licence, pharmacist, weekly stock, and counter QR compliance.",
    url: `${SITE_URL}/fsda-order`,
    type: "article",
    siteName: "MediList (मेडिलिस्ट)",
  },
};

export default function FsdaOrderPage() {
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: UP_FSDA_FAQS.map((f) => ({
      "@type": "Question",
      name: f.qEn,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.aEn,
      },
    })),
  };

  const breadcrumb = buildBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "UP FSDA Compliance Guide", url: "/fsda-order" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      <FsdaOrderView />
    </>
  );
}
