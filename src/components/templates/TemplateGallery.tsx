"use client";

/**
 * Public gallery of the 15 page designs (/templates) and the same carousel
 * for the home and features pages. Each card shows a small website-like
 * preview (TemplateMiniSite) and links to a full sample page at /templates/[id].
 */
import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Eye, Hospital, Pill, Truck, RefreshCcw, ShieldCheck, Smartphone } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { SHOP_THEMES, type ShopThemeDef } from "@/lib/shop-themes";
import { TemplateMiniSite } from "@/components/templates/TemplateMiniSite";
import { DEMO_KINDS, type DemoKind } from "@/data/template-demo";

const KIND_ICON = { pharmacy: Pill, hospital: Hospital, wholesaler: Truck } as const;

function cleanLabel(label: string): string {
  return label.replace(/^\d+\.\s*/, "");
}

function TemplateCard({ theme, kind, index }: { theme: ShopThemeDef; kind?: DemoKind; index: number }) {
  const { lang, t } = useI18n();
  return (
    <Link
      href={`/templates/${theme.id}${kind ? `?kind=${kind}` : ""}`}
      className="group snap-start shrink-0 w-[80%] sm:w-[300px] bg-white rounded-3xl border border-[var(--border)] p-3 shadow-card hover:shadow-lift transition flex flex-col"
    >
      <div className="relative rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="aspect-[16/11]">
          <TemplateMiniSite theme={theme} lang={lang} />
        </div>
        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-black/60 text-[10px] font-bold text-white tabular-nums">
          {index + 1}/{SHOP_THEMES.length}
        </span>
        <span className="absolute inset-x-2 bottom-2 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition rounded-xl bg-slate-900/85 text-white text-xs font-bold py-2 inline-flex items-center justify-center gap-1.5">
          <Eye className="w-3.5 h-3.5" aria-hidden /> {t("पूरा नमूना देखें", "Open full sample")}
        </span>
      </div>
      <div className="pt-3 px-1 space-y-1 flex-1">
        <p className="text-base font-bold text-[var(--navy)] leading-tight">{cleanLabel(lang === "hi" ? theme.labelHi : theme.labelEn)}</p>
        <p className="text-sm text-slate-600 leading-snug line-clamp-2">{lang === "hi" ? theme.descHi : theme.descEn}</p>
      </div>
    </Link>
  );
}

/** Swipe on phones, arrows on bigger screens. One row, no column grid. */
export function TemplateCarousel({ kind }: { kind?: DemoKind }) {
  const { t } = useI18n();
  const rowRef = useRef<HTMLDivElement>(null);
  const move = (dir: 1 | -1) => {
    const row = rowRef.current;
    if (!row) return;
    const card = row.querySelector<HTMLElement>("a");
    const step = card ? card.offsetWidth + 12 : row.clientWidth * 0.8;
    row.scrollBy({ left: dir * step, behavior: "smooth" });
  };
  return (
    <div className="relative">
      <div
        ref={rowRef}
        className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth pb-2 -mx-1 px-1"
        aria-label={t("पेज डिज़ाइन", "Page designs")}
      >
        {SHOP_THEMES.map((th, i) => (
          <TemplateCard key={th.id} theme={th} kind={kind} index={i} />
        ))}
      </div>
      <button
        type="button"
        onClick={() => move(-1)}
        aria-label={t("पिछले डिज़ाइन", "Previous designs")}
        className="hidden sm:flex absolute -left-3 top-[38%] w-10 h-10 rounded-full bg-white border border-[var(--border)] shadow-lift items-center justify-center text-slate-700 hover:bg-slate-50 cursor-pointer"
      >
        <ChevronLeft className="w-5 h-5" aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => move(1)}
        aria-label={t("अगले डिज़ाइन", "Next designs")}
        className="hidden sm:flex absolute -right-3 top-[38%] w-10 h-10 rounded-full bg-white border border-[var(--border)] shadow-lift items-center justify-center text-slate-700 hover:bg-slate-50 cursor-pointer"
      >
        <ChevronRight className="w-5 h-5" aria-hidden />
      </button>
    </div>
  );
}

/** Full gallery with a business-type switch. */
export function TemplateGallery() {
  const { t } = useI18n();
  const [kind, setKind] = useState<DemoKind>("pharmacy");

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-[var(--radius-sheet)] bg-gradient-to-br from-[#0F1F3D] via-[#0A5A72] to-[#0B8763] text-white p-5 sm:p-8">
        <div className="absolute inset-0 bg-cross-grid opacity-50" aria-hidden />
        <div className="relative max-w-2xl space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
            {t(`${SHOP_THEMES.length} डिज़ाइन, सब मोबाइल पर बढ़िया`, `${SHOP_THEMES.length} designs, all made for mobile`)}
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold leading-snug">
            {t("अपने पेज का डिज़ाइन पहले देखें, फिर चुनें", "See your page design first, then pick")}
          </h1>
          <p className="text-sm sm:text-base text-emerald-50/90">
            {t(
              "हर डिज़ाइन पर क्लिक करके पूरा नमूना पेज खोलें। डिज़ाइन कभी भी बदल सकते हैं, आपकी जानकारी वही रहती है।",
              "Tap any design to open a full sample page. You can switch designs any time and your details stay the same."
            )}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {[
          { Icon: RefreshCcw, hi: "डिज़ाइन कभी भी बदलें, एक क्लिक में", en: "Switch design any time, in one tap" },
          { Icon: ShieldCheck, hi: "लाइसेंस और फ़ार्मासिस्ट हर डिज़ाइन में दिखते हैं", en: "Licence and pharmacist shown on every design" },
          { Icon: Smartphone, hi: "कॉल, WhatsApp और रास्ता बटन हर डिज़ाइन में", en: "Call, WhatsApp and directions on every design" },
        ].map(({ Icon, hi, en }) => (
          <div key={en} className="rounded-2xl bg-[var(--navy-soft)] border border-[var(--border)] px-3.5 py-3 flex items-center gap-2.5">
            <Icon className="w-5 h-5 text-[var(--navy)] shrink-0" aria-hidden />
            <p className="text-xs font-semibold text-[var(--navy)] leading-snug">{t(hi, en)}</p>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">{t("नमूना किसके लिए देखें?", "Show samples for")}</h2>
          <div role="tablist" aria-label={t("बिज़नेस का प्रकार", "Business type")} className="inline-flex rounded-2xl bg-white border border-[var(--border)] p-1 gap-1">
            {DEMO_KINDS.map((k) => {
              const Icon = KIND_ICON[k.id];
              const active = kind === k.id;
              return (
                <button
                  key={k.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setKind(k.id)}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    active ? "bg-[var(--navy)] text-white" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden /> {t(k.hi, k.en)}
                </button>
              );
            })}
          </div>
        </div>
        <TemplateCarousel kind={kind} />
      </div>

      <section className="rounded-3xl bg-white border border-[var(--border)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-card">
        <div className="space-y-1">
          <p className="font-bold text-slate-900">{t("पसंद आया? 5 मिनट में अपना पेज बनाएँ", "Like one? Make your page in 5 minutes")}</p>
          <p className="text-xs text-slate-600">
            {t("रजिस्टर करते समय डिज़ाइन चुनें। लाइसेंस जाँच के बाद पेज सबको दिखने लगता है।", "Pick a design while registering. Your page goes public after the licence check.")}
          </p>
        </div>
        <Link href="/vendor" className="min-h-[48px] px-5 rounded-xl bg-[var(--navy)] hover:bg-[var(--navy-dark)] text-white font-bold inline-flex items-center gap-2">
          {t("अपना पेज बनाएँ", "Create your page")} <ArrowRight className="w-4 h-4" aria-hidden />
        </Link>
      </section>
    </div>
  );
}

/** Carousel plus a link to the full gallery, for the home and features pages. */
export function TemplateStrip() {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      <TemplateCarousel />
      <Link href="/templates" className="text-sm font-bold text-[var(--navy)] inline-flex items-center gap-1 hover:underline">
        {t(`सभी ${SHOP_THEMES.length} डिज़ाइन बड़े में देखें`, `See all ${SHOP_THEMES.length} designs in full`)} <ArrowRight className="w-4 h-4" aria-hidden />
      </Link>
    </div>
  );
}
