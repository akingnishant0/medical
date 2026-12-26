import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TemplatePreview } from "@/components/templates/TemplatePreview";
import { SHOP_THEMES, isShopThemeId } from "@/lib/shop-themes";

export function generateStaticParams() {
  return SHOP_THEMES.map((th) => ({ id: th.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const theme = SHOP_THEMES.find((th) => th.id === id);
  if (!theme) return { title: "Design not found | MediList", robots: { index: false, follow: false } };
  const name = theme.labelEn.replace(/^\d+\.\s*/, "");
  return {
    title: `${name} — sample page design | MediList`,
    description: theme.descEn,
    alternates: { canonical: `/templates/${theme.id}` },
  };
}

export default async function TemplatePreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isShopThemeId(id)) notFound();
  return (
    <div className="max-w-5xl mx-auto">
      <TemplatePreview id={id} />
    </div>
  );
}
