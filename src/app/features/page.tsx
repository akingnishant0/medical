import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PlatformFeaturesShowcase } from "@/components/features/PlatformFeaturesShowcase";
import { buildBreadcrumbSchema, SITE_URL } from "@/lib/seo/schema";

export const metadata: Metadata = {
  title: "What MediList Offers & How to Register | MediList",
  description:
    "What medical stores, hospitals, clinics and wholesalers get on MediList: a public page with 15 designs, listing in search, counter QR poster and business panels. Registration in 6 steps.",
  alternates: { canonical: "/features" },
  openGraph: {
    title: "MediList — what you get and how to register",
    description:
      "Public page, listing, QR poster and business panels for medical stores, hospitals and wholesalers.",
    url: `${SITE_URL}/features`,
    type: "website",
    siteName: "MediList (मेडिलिस्ट)",
  },
};

export default function FeaturesPage() {
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "Features", url: "/features" },
  ]);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />

      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[var(--navy)]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>होम पर वापस जाएँ / Back to Home</span>
      </Link>

      <PlatformFeaturesShowcase />
    </div>
  );
}
