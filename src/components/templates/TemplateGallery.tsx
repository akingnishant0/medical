"use client";

/**
 * Public gallery of the 10 page designs (/templates) and a compact strip
 * for the home page. Thumbnails are drawn with boxes (TemplateThumb), and
 * every card links to a full sample page at /templates/[id].
 */
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Eye, Hospital, Pill, Truck, RefreshCcw, ShieldCheck, Smartphone } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { SHOP_THEMES, type ShopThemeDef } from "@/lib/shop-themes";
import { TemplateThumb } from "@/components/storefront/TemplatePicker";
import { DEMO_KINDS, type DemoKind } from "@/data/template-demo";

const KIND_ICON = { pharmacy: Pill, hospital: Hospital, wholesaler: Truck } as const;

function cleanLabel(label: string): string {
  return label.replace(/^\d+\.\s*/, "");
}

function TemplateCard({ theme, kind, index }: { theme: ShopThemeDef; kind: DemoKind; index: number }) {
  const { lang, t } = useI18n();
  return (
    <Link
      href={`/templates/${theme.id}?kind=${kind}`}
      className="group bg-white rounded-3xl border border-[var(--border)] p-2.5 shadow-card hover:shadow-lift hover:-translate-y-0.5 transition flex flex-col"
    >
      <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-black/5 bg-slate-50">
        <TemplateThumb theme={theme} />
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-white/95 text-[11px] font-extrabold text-slate-800 shadow-sm tabular-nums">
          {index + 1}
        </span>
        <span className="absolute inset-x-2 bottom-2 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition rounded-xl bg-slate-900/85 text-white text-xs font-bold py-2 inline-flex items-center justify-center gap-1.5">
          <Eye className="w-3.5 h-3.5" aria-hidden /> {t("पूरा नमूना देखें", "Open full sample")}
        </span>
      </div>
      <div className="pt-2.5 px-1 pb-1 space-y-1 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-slate-900 leading-tight">{cleanLabel(lang === "hi" ? theme.labelHi : theme.labelEn)}</p>
          <span className="flex items-center gap-0.5 shrink-0" aria-hidden>
            {theme.swatches.map((c) => (
              <span key={c} className="w-3 h-3 rounded-full border border-black/10" style={{ background: c }} />
            ))}
          </span>
        </div>
        <p className="text-xs text-slate-500 leading-snug line-clamp-2">{lang === "hi" ? theme.descHi : theme.descEn}</p>
        <p className="mt-auto pt-1 text-[11px] font-semibold text-[var(--emerald-dark)]">{theme.bestForHi}</p>
      </div>
    </Link>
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
            {t("10 डिज़ाइन, सब मोबाइल पर बढ़िया", "10 designs, all made for mobile")}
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
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {SHOP_THEMES.map((th, i) => (
            <TemplateCard key={th.id} theme={th} kind={kind} index={i} />
          ))}
        </div>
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

/** Small strip for the home page: 10 thumbnails that scroll sideways on phones. */
export function TemplateStrip() {
  const { lang, t } = useI18n();
  return (
    <div className="space-y-3">
      <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1 -mx-1 px-1 lg:grid lg:grid-cols-5 lg:overflow-visible">
        {SHOP_THEMES.map((th) => (
          <Link
            key={th.id}
            href={`/templates/${th.id}`}
            className="snap-start shrink-0 w-32 sm:w-36 lg:w-auto group rounded-2xl bg-white border border-[var(--border)] p-1.5 hover:shadow-lift transition"
          >
            <div className="aspect-[3/4] rounded-xl overflow-hidden border border-black/5">
              <TemplateThumb theme={th} />
            </div>
            <p className="pt-1.5 px-0.5 text-[11px] font-bold text-slate-800 leading-tight truncate">
              {cleanLabel(lang === "hi" ? th.labelHi : th.labelEn)}
            </p>
          </Link>
        ))}
      </div>
      <Link href="/templates" className="text-sm font-bold text-[var(--navy)] inline-flex items-center gap-1 hover:underline">
        {t("सभी 10 डिज़ाइन बड़े में देखें", "See all 10 designs in full")} <ArrowRight className="w-4 h-4" aria-hidden />
      </Link>
    </div>
  );
}
