import { Suspense } from "react";
import type { Metadata } from "next";
import { CityLandingPage, buildCityMetadata } from "@/components/seo/CityLandingPage";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ city: string }>;
}): Promise<Metadata> {
  const { city } = await params;
  return buildCityMetadata("doctor", city);
}

async function Inner({ params }: { params: Promise<{ city: string }> }) {
  const { city } = await params;
  return <CityLandingPage vertical="doctor" citySlug={city} />;
}

export default function DoctorCityPage({
  params,
}: {
  params: Promise<{ city: string }>;
}) {
  return (
    <Suspense fallback={<div className="h-64 rounded-3xl skeleton" />}>
      <Inner params={params} />
    </Suspense>
  );
}
