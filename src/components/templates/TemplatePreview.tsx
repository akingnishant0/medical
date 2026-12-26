"use client";

/**
 * Full sample page for one design, drawn with the same storefront blocks that
 * real listings use, filled with made-up data from @/data/template-demo.
 * Buttons on the sample do nothing (no real phone numbers).
 */
import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Info } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { SHOP_THEMES, getShopTheme, type ShopUiTheme } from "@/lib/shop-themes";
import {
  CatalogView,
  InfoTiles,
  LicencePanel,
  SectionCard,
  StoreHero,
  cx,
  type StoreAction,
} from "@/components/storefront/Storefront";
import { DEMO_KINDS, getDemoStore, isDemoKind, type DemoKind } from "@/data/template-demo";

function PreviewInner({ id }: { id: ShopUiTheme }) {
  const { lang, t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const rawKind = params.get("kind");
  const kind: DemoKind = isDemoKind(rawKind) ? rawKind : "pharmacy";
  const theme = getShopTheme(id);
  const demo = getDemoStore(kind, lang);
  const idx = SHOP_THEMES.findIndex((th) => th.id === theme.id);
  const prev = SHOP_THEMES[(idx - 1 + SHOP_THEMES.length) % SHOP_THEMES.length];
  const next = SHOP_THEMES[(idx + 1) % SHOP_THEMES.length];
  const label = (lang === "hi" ? theme.labelHi : theme.labelEn).replace(/^\d+\.\s*/, "");

  const noop = () => {};
  const actions: StoreAction[] =
    kind === "hospital"
      ? [
          { key: "call", label: t("कॉल करें", "Call"), icon: "call", onClick: noop, primary: true },
          { key: "book", label: t("OPD बुक करें", "Book OPD"), icon: "book", onClick: noop },
          { key: "emergency", label: "108", icon: "emergency", onClick: noop },
        ]
      : [
          { key: "call", label: t("कॉल करें", "Call"), icon: "call", onClick: noop, primary: true },
          { key: "whatsapp", label: "WhatsApp", icon: "whatsapp", onClick: noop },
          { key: "directions", label: t("रास्ता", "Directions"), icon: "directions", onClick: noop },
        ];

  const licencePanel = (
    <LicencePanel
      theme={theme}
      entries={demo.licences}
      heading={t("लाइसेंस और जाँच", "Licences and checks")}
      emptyText={t("अभी कोई पब्लिक दस्तावेज़ नहीं जोड़ा गया है।", "No public documents added yet.")}
      note={t("आधार, PAN जैसे निजी नंबर इस पेज पर कभी नहीं दिखाए जाते।", "Private IDs like Aadhaar and PAN are never shown on this page.")}
      lang={lang}
    />
  );

  return (
    <div className="space-y-4 pb-10">
      {/* Gallery controls (outside the sample page itself) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href="/templates" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[var(--navy)]">
            <ArrowLeft className="w-4 h-4" aria-hidden /> {t("सभी डिज़ाइन", "All designs")}
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href={`/templates/${prev.id}?kind=${kind}`}
              aria-label={t("पिछला डिज़ाइन", "Previous design")}
              className="min-h-[40px] px-3 rounded-xl bg-white border border-[var(--border)] text-xs font-bold text-slate-700 inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden />
            </Link>
            <span className="text-xs font-bold text-slate-700 tabular-nums">
              {idx + 1} / {SHOP_THEMES.length}
            </span>
            <Link
              href={`/templates/${next.id}?kind=${kind}`}
              aria-label={t("अगला डिज़ाइन", "Next design")}
              className="min-h-[40px] px-3 rounded-xl bg-white border border-[var(--border)] text-xs font-bold text-slate-700 inline-flex items-center gap-1"
            >
              <ArrowRight className="w-3.5 h-3.5" aria-hidden />
            </Link>
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--border)] p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-bold text-slate-900">{label}</p>
            <p className="text-xs text-slate-500">{lang === "hi" ? theme.descHi : theme.descEn}</p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-50 border border-slate-200 p-1 gap-1" role="tablist" aria-label={t("बिज़नेस का प्रकार", "Business type")}>
            {DEMO_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                role="tab"
                aria-selected={kind === k.id}
                onClick={() => router.replace(`/templates/${theme.id}?kind=${k.id}`, { scroll: false })}
                className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                  kind === k.id ? "bg-[var(--navy)] text-white" : "text-slate-700 hover:bg-white"
                }`}
              >
                {t(k.hi, k.en)}
              </button>
            ))}
          </div>
        </div>
        <p className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-900 inline-flex items-start gap-1.5">
          <Info className="w-4 h-4 shrink-0 mt-px" aria-hidden />
          {t(
            "यह नमूना पेज है। नाम, नंबर और रेट काल्पनिक हैं, बटन काम नहीं करते।",
            "This is a sample page. Names, numbers and rates are made up, and the buttons don't work."
          )}
        </p>
      </div>

      {/* The sample page */}
      <div className={cx("rounded-[2rem] border border-black/5 overflow-hidden p-3 sm:p-5 space-y-4", theme.pageCls)}>
        <StoreHero
          theme={theme}
          kind={demo.kind}
          name={demo.name}
          kindLabel={lang === "hi" ? demo.kindLabelHi : demo.kindLabelEn}
          address={demo.address}
          hoursLabel={demo.hoursHi}
          open
          openLabel={t("अभी खुला है", "Open now")}
          tagline={lang === "hi" ? demo.taglineHi : demo.taglineEn}
          badges={demo.badges}
          actions={actions}
          stats={demo.stats}
          verifiedCount={demo.licences.filter((l) => l.verified).length}
          rating={demo.rating}
        />
        {theme.trustFirst && licencePanel}
        <SectionCard theme={theme} title={lang === "hi" ? demo.catalogTitleHi : demo.catalogTitleEn}>
          <CatalogView theme={theme} entries={demo.catalog} />
        </SectionCard>
        {!theme.trustFirst && licencePanel}
        <SectionCard theme={theme} title={t("जानकारी", "Details")}>
          <InfoTiles
            theme={theme}
            items={[
              { label: t("समय", "Hours"), value: demo.hoursHi },
              { label: t("पता", "Address"), value: demo.address },
              { label: t("पेज", "Page"), value: "medilist.in/s/…", mono: true },
            ]}
          />
        </SectionCard>
      </div>

      <div className="rounded-3xl bg-white border border-[var(--border)] p-5 flex flex-wrap items-center justify-between gap-3 shadow-card">
        <p className="text-sm font-bold text-slate-900">{t("यही डिज़ाइन अपने पेज के लिए चाहिए?", "Want this design for your page?")}</p>
        <Link href="/vendor" className="min-h-[48px] px-5 rounded-xl bg-[var(--navy)] hover:bg-[var(--navy-dark)] text-white font-bold inline-flex items-center gap-2">
          {t("रजिस्टर करें", "Register")} <ArrowRight className="w-4 h-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

export function TemplatePreview({ id }: { id: ShopUiTheme }) {
  return (
    <Suspense fallback={<div className="h-96 rounded-3xl skeleton" />}>
      <PreviewInner id={id} />
    </Suspense>
  );
}
