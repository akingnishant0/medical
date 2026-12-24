import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideDetailView } from "@/components/guides/GuideViews";
import { getPharmacyGuideBySlug, PHARMACY_GUIDES } from "@/data/pharmacy-guides";
import { buildBreadcrumbSchema, SITE_URL } from "@/lib/seo/schema";

export function generateStaticParams() {
  return PHARMACY_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getPharmacyGuideBySlug(slug);
  if (!guide) {
    return {
      title: "Guide Not Found | MediList",
      robots: { index: false, follow: false },
    };
  }
  const canonical = `/guides/${encodeURIComponent(guide.slug)}`;
  return {
    title: `${guide.titleEn} | ${guide.titleHi} — MediList`,
    description: guide.summaryEn,
    alternates: { canonical },
    openGraph: {
      title: `${guide.titleEn} — MediList`,
      description: guide.summaryEn,
      url: `${SITE_URL}${canonical}`,
      type: "article",
      siteName: "MediList (मेडिलिस्ट)",
    },
  };
}

async function Inner({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = getPharmacyGuideBySlug(slug);
  if (!guide) notFound();

  const breadcrumb = buildBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "Guides", url: "/guides" },
    { name: guide.titleEn, url: `/guides/${guide.slug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      <GuideDetailView guide={guide} />
    </>
  );
}

export default function GuideSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div className="h-64 rounded-3xl skeleton" />}>
      <Inner params={params} />
    </Suspense>
  );
}
