import { getBusinessProfile } from "@/config/business-profiles";

/**
 * The 5 public page templates for medical stores, wholesalers, hospitals, clinics, labs and ambulances.
 * Each template changes the layout (hero, catalog and section order), colours and typography,
 * not only the colour. Licence / verification info is shown on every template.
 *
 * Shops keep their choice in `onboardingChecklist.uiTheme` (JSON, no migration needed).
 * Wholesalers keep it in `wholesaler.ui_theme` (see supabase/migrations/20261223000100_wholesaler_ui_theme.sql).
 */
export const SHOP_THEME_IDS = ["care", "clinic", "trust", "minimal", "night"] as const;

export type ShopUiTheme = (typeof SHOP_THEME_IDS)[number];

/** Hero layout. One distinct layout per template. */
export type HeroLayout = "care" | "clinic" | "trust" | "minimal" | "night";
/** How medicines / services are listed. */
export type CatalogLayout = "grid" | "rows" | "cards" | "list" | "tiles";

export interface ShopThemeDef {
  id: ShopUiTheme;
  labelHi: string;
  labelEn: string;
  descHi: string;
  descEn: string;
  bestForHi: string;
  /** Three preview colours for the picker (primary, accent, background). */
  swatches: [string, string, string];
  dark: boolean;
  hero: HeroLayout;
  catalog: CatalogLayout;
  /** Licence / trust block placed right after the hero (still shown on every template). */
  trustFirst: boolean;
  /** Heading font utility (see globals.css @theme). */
  fontHeading: string;
  /** Page wrapper (background, padding, font). */
  pageCls: string;
  /** Section card. */
  cardCls: string;
  /** Inner tile / row inside a card. */
  tileCls: string;
  titleCls: string;
  mutedCls: string;
  bodyCls: string;
  accentBtnCls: string;
  secondaryBtnCls: string;
  accentTextCls: string;
  /** Small soft chip (e.g. "In stock"). */
  chipCls: string;
  /** Active filter chip. */
  chipActiveCls: string;
  chipIdleCls: string;
  inputCls: string;
  dividerCls: string;
  /** Mobile bottom bar. */
  barCls: string;
  barPrimaryCls: string;
  barSecondaryCls: string;
  /** Corner radius for cards and buttons. */
  radiusCls: string;
  btnRadiusCls: string;
}

export const SHOP_THEMES: ShopThemeDef[] = [
  {
    id: "care",
    labelHi: "1. केयर ग्रीन",
    labelEn: "1. Care Green",
    descHi: "गोल, दोस्ताना डिज़ाइन, बड़ा हरा बैनर और दवाओं के कार्ड",
    descEn: "Rounded, friendly look with a big green banner and medicine cards",
    bestForHi: "मेडिकल स्टोर / फ़ार्मेसी",
    swatches: ["#0FA67A", "#0A5A72", "#ECFAF4"],
    dark: false,
    hero: "care",
    catalog: "grid",
    trustFirst: false,
    fontHeading: "font-care",
    pageCls: "bg-gradient-to-b from-emerald-50/70 to-transparent rounded-[2rem] p-2 sm:p-4",
    cardCls: "bg-white border border-emerald-100 shadow-card",
    tileCls: "bg-emerald-50/50 border border-emerald-100",
    titleCls: "text-emerald-950",
    mutedCls: "text-slate-500",
    bodyCls: "text-slate-700",
    accentBtnCls: "bg-emerald-600 hover:bg-emerald-700 text-white",
    secondaryBtnCls: "bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-200",
    accentTextCls: "text-emerald-700",
    chipCls: "bg-emerald-100 text-emerald-800",
    chipActiveCls: "bg-emerald-600 text-white",
    chipIdleCls: "bg-white text-emerald-900 border border-emerald-200",
    inputCls: "bg-white border border-emerald-200 text-slate-900 placeholder:text-slate-400",
    dividerCls: "border-emerald-100",
    barCls: "bg-white border-t border-emerald-100",
    barPrimaryCls: "bg-emerald-600 text-white",
    barSecondaryCls: "bg-emerald-50 text-emerald-900",
    radiusCls: "rounded-[1.75rem]",
    btnRadiusCls: "rounded-full",
  },
  {
    id: "clinic",
    labelHi: "2. क्लिनिक ब्लू",
    labelEn: "2. Clinic Blue",
    descHi: "अस्पताल जैसा साफ़ नीला हेडर, 4 बड़े बटन, साइड में समय और लाइसेंस",
    descEn: "Hospital-style blue header, 4 big action buttons, side panel for hours and licences",
    bestForHi: "अस्पताल / क्लिनिक / लैब",
    swatches: ["#0369A1", "#0EA5E9", "#F0F9FF"],
    dark: false,
    hero: "clinic",
    catalog: "rows",
    trustFirst: false,
    fontHeading: "font-sans",
    pageCls: "",
    cardCls: "bg-white border border-sky-100 shadow-card",
    tileCls: "bg-sky-50/60 border border-sky-100",
    titleCls: "text-sky-950",
    mutedCls: "text-slate-500",
    bodyCls: "text-slate-700",
    accentBtnCls: "bg-sky-700 hover:bg-sky-800 text-white",
    secondaryBtnCls: "bg-white hover:bg-sky-50 text-sky-900 border border-sky-200",
    accentTextCls: "text-sky-700",
    chipCls: "bg-sky-100 text-sky-800",
    chipActiveCls: "bg-sky-700 text-white",
    chipIdleCls: "bg-slate-100 text-slate-700",
    inputCls: "bg-sky-50 border border-sky-100 text-slate-900 placeholder:text-slate-400",
    dividerCls: "border-sky-100",
    barCls: "bg-white border-t border-sky-100",
    barPrimaryCls: "bg-sky-700 text-white",
    barSecondaryCls: "bg-sky-50 text-sky-900",
    radiusCls: "rounded-xl",
    btnRadiusCls: "rounded-lg",
  },
  {
    id: "trust",
    labelHi: "3. प्रीमियम नेवी",
    labelEn: "3. Premium Navy",
    descHi: "गहरा नेवी और सुनहरा, सुंदर सेरिफ़ फ़ॉन्ट, लाइसेंस सबसे ऊपर",
    descEn: "Deep navy with gold, elegant serif headings, licences shown first",
    bestForHi: "बड़ा अस्पताल / होलसेलर / प्रीमियम स्टोर",
    swatches: ["#0F1F3D", "#C9A24B", "#F8F6F1"],
    dark: false,
    hero: "trust",
    catalog: "cards",
    trustFirst: true,
    fontHeading: "font-trust",
    pageCls: "bg-[#F8F6F1] rounded-[1.5rem] p-2 sm:p-4",
    cardCls: "bg-white border border-[#E7E1D3] shadow-[0_1px_2px_rgb(15_31_61/0.05),0_12px_28px_-16px_rgb(15_31_61/0.25)]",
    tileCls: "bg-[#FBFAF6] border border-[#ECE6D8]",
    titleCls: "text-[#0F1F3D]",
    mutedCls: "text-[#6B6656]",
    bodyCls: "text-[#2C3446]",
    accentBtnCls: "bg-[#0F1F3D] hover:bg-[#08142B] text-[#F3E3B5]",
    secondaryBtnCls: "bg-transparent hover:bg-[#F3EEDF] text-[#0F1F3D] border border-[#C9A24B]",
    accentTextCls: "text-[#8A6A1F]",
    chipCls: "bg-[#F3EEDF] text-[#6B5418]",
    chipActiveCls: "bg-[#0F1F3D] text-[#F3E3B5]",
    chipIdleCls: "bg-white text-[#0F1F3D] border border-[#E7E1D3]",
    inputCls: "bg-white border border-[#E7E1D3] text-[#0F1F3D] placeholder:text-[#A39C88]",
    dividerCls: "border-[#ECE6D8]",
    barCls: "bg-[#0F1F3D] border-t border-[#1D3260]",
    barPrimaryCls: "bg-[#C9A24B] text-[#0F1F3D]",
    barSecondaryCls: "bg-white/10 text-[#F3E3B5]",
    radiusCls: "rounded-2xl",
    btnRadiusCls: "rounded-md",
  },
  {
    id: "minimal",
    labelHi: "4. मिनिमल व्हाइट",
    labelEn: "4. Minimal White",
    descHi: "बिल्कुल साफ़ सफ़ेद, बीच में नाम, बड़े अक्षर, दवाओं की सीधी लिस्ट",
    descEn: "Clean white, centred name, large type and a simple medicine list",
    bestForHi: "छोटा स्टोर / डॉक्टर क्लिनिक",
    swatches: ["#111827", "#0D9488", "#FFFFFF"],
    dark: false,
    hero: "minimal",
    catalog: "list",
    trustFirst: false,
    fontHeading: "font-minimal",
    pageCls: "bg-white rounded-[1.5rem] px-3 py-4 sm:px-8 sm:py-6 border border-slate-100",
    cardCls: "bg-white border-t border-slate-200 shadow-none! rounded-none!",
    tileCls: "bg-white border-b border-slate-100 rounded-none!",
    titleCls: "text-slate-900",
    mutedCls: "text-slate-500",
    bodyCls: "text-slate-700",
    accentBtnCls: "bg-slate-900 hover:bg-black text-white",
    secondaryBtnCls: "bg-white hover:bg-slate-50 text-slate-900 border border-slate-300",
    accentTextCls: "text-teal-700",
    chipCls: "bg-teal-50 text-teal-800",
    chipActiveCls: "bg-slate-900 text-white",
    chipIdleCls: "bg-white text-slate-700 border border-slate-200",
    inputCls: "bg-white border-b-2 border-slate-200 rounded-none! text-slate-900 placeholder:text-slate-400",
    dividerCls: "border-slate-200",
    barCls: "bg-white border-t border-slate-200",
    barPrimaryCls: "bg-slate-900 text-white",
    barSecondaryCls: "bg-white text-slate-900 border border-slate-300",
    radiusCls: "rounded-none",
    btnRadiusCls: "rounded-full",
  },
  {
    id: "night",
    labelHi: "5. 24x7 इमरजेंसी",
    labelEn: "5. 24x7 Emergency",
    descHi: "डार्क डिज़ाइन, सबसे ऊपर बड़ा कॉल बटन, रात भर खुले स्टोर के लिए",
    descEn: "Dark look with a huge call button on top, for 24x7 stores and emergency",
    bestForHi: "24x7 फ़ार्मेसी / एम्बुलेंस / इमरजेंसी",
    swatches: ["#0B1220", "#22C55E", "#EF4444"],
    dark: true,
    hero: "night",
    catalog: "tiles",
    trustFirst: false,
    fontHeading: "font-sans",
    pageCls: "bg-[#0B1220] text-slate-100 rounded-[1.75rem] p-2 sm:p-4",
    cardCls: "bg-[#111A2E] border border-[#1E2A44] text-slate-100",
    tileCls: "bg-[#0F1729] border border-[#1E2A44]",
    titleCls: "text-white",
    mutedCls: "text-slate-400",
    bodyCls: "text-slate-300",
    accentBtnCls: "bg-green-500 hover:bg-green-400 text-[#05210F]",
    secondaryBtnCls: "bg-[#1A2540] hover:bg-[#22304F] text-slate-100 border border-[#2A3A5E]",
    accentTextCls: "text-green-400",
    chipCls: "bg-green-500/15 text-green-300",
    chipActiveCls: "bg-green-500 text-[#05210F]",
    chipIdleCls: "bg-[#1A2540] text-slate-300",
    inputCls: "bg-[#0F1729] border border-[#2A3A5E] text-white placeholder:text-slate-500",
    dividerCls: "border-[#1E2A44]",
    barCls: "bg-[#0B1220] border-t border-[#1E2A44]",
    barPrimaryCls: "bg-red-600 text-white",
    barSecondaryCls: "bg-[#1A2540] text-slate-100",
    radiusCls: "rounded-2xl",
    btnRadiusCls: "rounded-xl",
  },
];

/** Older theme ids (from Dukaan Yaar) mapped to the new medical templates. */
const LEGACY_THEME_MAP: Record<string, ShopUiTheme> = {
  medical: "care",
  warm: "care",
  agro: "care",
  ocean: "clinic",
  classic: "clinic",
  modern: "trust",
  royal: "trust",
  festive: "trust",
  minimal: "minimal",
  kirana: "minimal",
  dark: "night",
  amber: "night",
};

export function isShopThemeId(v: unknown): v is ShopUiTheme {
  return typeof v === "string" && (SHOP_THEME_IDS as readonly string[]).includes(v);
}

/** Turns any stored value (new id, legacy id or nothing) into one of the 5 templates. */
export function normalizeTemplateId(
  raw: string | null | undefined,
  category?: string | null
): ShopUiTheme {
  if (isShopThemeId(raw)) return raw;
  if (raw && LEGACY_THEME_MAP[raw]) return LEGACY_THEME_MAP[raw];
  return defaultTemplateFor(category);
}

export function defaultTemplateFor(category?: string | null): ShopUiTheme {
  if (category === "wholesaler") return "trust";
  const d = getBusinessProfile(category).defaultTheme;
  return isShopThemeId(d) ? d : "care";
}

export function getShopTheme(raw: string | null | undefined, category?: string | null): ShopThemeDef {
  const id = normalizeTemplateId(raw, category);
  return SHOP_THEMES.find((t) => t.id === id) || SHOP_THEMES[0];
}

/**
 * All 5 templates for every medical category, with the category's best fit first.
 * (Kept under the old name so existing callers keep working.)
 */
export function getTemplatesForCategory(category: string | null | undefined): ShopThemeDef[] {
  const first = defaultTemplateFor(category);
  return [...SHOP_THEMES].sort((a, b) => (a.id === first ? -1 : b.id === first ? 1 : 0));
}
