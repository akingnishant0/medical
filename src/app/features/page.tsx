import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PlatformFeaturesShowcase } from "@/components/features/PlatformFeaturesShowcase";
import { buildBreadcrumbSchema, SITE_URL } from "@/lib/seo/schema";

export const metadata: Metadata = {
  title: "MediList Features — Pharmacy Websites, UP FSDA Compliance, QR & Stock Sync",
  description:
    "Explore all MediList.in features for medical stores, hospitals, clinics, doctors, and wholesalers: 10 designs, custom domains, UP FSDA compliance, counter QR posters, Marg CSV stock import, and GST billing.",
  alternates: { canonical: "/features" },
  openGraph: {
    title: "MediList Features — Pharmacy & Healthcare Platform",
    description:
      "Everything your medical store, hospital, or clinic can do on MediList.in with zero commission.",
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

      <PlatformFeaturesShowcase
        headingHi="MediList.in के सभी फीचर्स — मेडिकल स्टोर, अस्पताल, क्लिनिक और होलसेलर के लिए"
        headingEn="All MediList.in Features for Medical Stores, Hospitals, Clinics & Wholesalers"
        showSteps
        isFullPage
      />
    </div>
  );
}
