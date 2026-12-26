"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Search,
  MapPinned,
  Hospital,
  Stethoscope,
  User,
  Store,
  LogOut,
  LayoutDashboard,
  ExternalLink,
  Download,
  ShieldCheck,
  MapPin,
  ChevronDown,
  PlusCircle,
  Sparkles,
  MessageCircle,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useSearchRadius, useUserLocation } from "@/lib/location";
import { formatRadiusHi } from "@/lib/search-radius";
import { ConsentBanner } from "./ConsentBanner";
import { LocationSheet } from "./ui/LocationSheet";
import { RadiusSheet } from "./ui/RadiusSheet";
import { BrandMark } from "./brand/BrandMark";

interface AuthStatus {
  role: "buyer" | "shopkeeper" | "wholesaler" | "admin" | null;
  name: string | null;
  shopSlug?: string | null;
  userId?: string | null;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const NAV_ITEMS: Array<{ href: string; icon: typeof Home; hi: string; en: string; primary?: boolean }> = [
  { href: "/", icon: Home, hi: "होम", en: "Home" },
  { href: "/category/medical", icon: MapPinned, hi: "मेडिकल", en: "Medical" },
  { href: "/category/healthcare", icon: Hospital, hi: "अस्पताल", en: "Hospitals" },
  { href: "/doctors", icon: Stethoscope, hi: "क्लिनिक", en: "Clinics" },
  { href: "/search", icon: Search, hi: "सर्च", en: "Search", primary: true },
  { href: "/features", icon: Sparkles, hi: "फीचर्स", en: "Features" },
];

function useIsActive() {
  const pathname = usePathname() || "/";
  return (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
}

function useAuthStatus(): [AuthStatus, () => Promise<void>, (next: AuthStatus) => void] {
  const pathname = usePathname() || "/";
  const [auth, setAuth] = useState<AuthStatus>({ role: null, name: null, shopSlug: null });

  const refreshAuth = useCallback(async () => {
    try {
      const r = await fetch(`/api/auth/status?path=${encodeURIComponent(pathname)}`, { cache: "no-store" });
      if (r.ok) {
        const d = (await r.json()) as AuthStatus;
        setAuth(d);
      }
    } catch {
      // ignore transient network errors
    }
  }, [pathname]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      void refreshAuth();
    });
    const onAuthChanged = () => void refreshAuth();
    window.addEventListener("dy-auth-changed", onAuthChanged);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("dy-auth-changed", onAuthChanged);
    };
  }, [pathname, refreshAuth]);

  return [auth, refreshAuth, setAuth];
}

function DesktopNav({ auth, isAdminMode }: { auth: AuthStatus; isAdminMode: boolean }) {
  const isActive = useIsActive();
  const { lang, t } = useI18n();

  if (isAdminMode) {
    return (
      <nav className="hidden lg:flex items-center gap-1 bg-[#F3F8F9] border border-[#DDEAEF] rounded-2xl p-1 whitespace-nowrap shrink-0">
        <Link
          href="/admin"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-sm font-semibold bg-[#0A5A72] text-white shadow-card"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{t("एडमिन और ऑप्स पैनल", "Admin & Ops Panel")}</span>
        </Link>
      </nav>
    );
  }

  if (auth.role === "shopkeeper" || auth.role === "wholesaler") {
    const dashHref = auth.role === "shopkeeper" ? "/shopkeeper" : "/wholesaler";
    return (
      <nav className="hidden lg:flex items-center gap-1 bg-[#F3F8F9] border border-[#DDEAEF] rounded-2xl p-1 whitespace-nowrap shrink-0">
        <Link
          href={dashHref}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-sm font-semibold transition ${
            isActive(dashHref) ? "bg-[#0A5A72] text-white shadow-card" : "text-[#1E3440] hover:bg-white"
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>{auth.role === "shopkeeper" ? t("दुकान डैशबोर्ड", "Shop Dashboard") : t("होलसेलर डैशबोर्ड", "Wholesaler")}</span>
        </Link>
        {auth.role === "shopkeeper" && auth.shopSlug && (
          <Link
            href={`/s/${auth.shopSlug}`}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-sm font-semibold transition ${
              isActive("/s/") ? "bg-[#0F766E] text-white shadow-card" : "text-[#1E3440] hover:bg-white"
            }`}
          >
            <ExternalLink className="w-4 h-4" />
            <span>{t("मेरी शॉप", "My Shop")}</span>
          </Link>
        )}
        {auth.role === "wholesaler" && auth.userId && (
          <Link
            href={`/w/${auth.userId}`}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-sm font-semibold transition ${
              isActive("/w/") ? "bg-[#0F766E] text-white shadow-card" : "text-[#1E3440] hover:bg-white"
            }`}
          >
            <ExternalLink className="w-4 h-4" />
            <span>{t("मेरी शॉप", "My Shop")}</span>
          </Link>
        )}
      </nav>
    );
  }

  return (
    <nav className="hidden lg:flex items-center gap-1 bg-[#F3F8F9] border border-[#DDEAEF] rounded-2xl p-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isActive(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
              active ? "bg-[#0A5A72] text-white shadow-card" : "text-[#1E3440] hover:bg-white"
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{lang === "hi" ? item.hi : item.en}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function MobileBottomNav({
  auth,
  isAdminMode,
  hiddenOnScroll,
}: {
  auth: AuthStatus;
  isAdminMode: boolean;
  hiddenOnScroll: boolean;
}) {
  const isActive = useIsActive();
  const { lang, t } = useI18n();

  if (isAdminMode) return null;

  const translateClass = hiddenOnScroll ? "translate-y-full pointer-events-none" : "translate-y-0";

  if (auth.role === "shopkeeper" || auth.role === "wholesaler") {
    const dashHref = auth.role === "shopkeeper" ? "/shopkeeper" : "/wholesaler";
    return (
      <nav
        aria-label={t("मोबाइल नेविगेशन", "Mobile navigation")}
        className={`lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--surface)]/95 backdrop-blur border-t border-[var(--border)] transition-transform duration-200 ${translateClass}`}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className={`grid ${(auth.role === "shopkeeper" && auth.shopSlug) || (auth.role === "wholesaler" && auth.userId) ? "grid-cols-2" : "grid-cols-1"} min-h-[56px]`}>
          <Link
            href={dashHref}
            className={`min-h-[48px] flex items-center justify-center gap-2 text-[13px] font-bold ${
              isActive(dashHref) ? "text-[var(--navy)] bg-[var(--navy-soft)]" : "text-slate-600"
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>{t("डैशबोर्ड", "Dashboard")}</span>
          </Link>
          {auth.role === "shopkeeper" && auth.shopSlug && (
            <Link
              href={`/s/${auth.shopSlug}`}
              className={`min-h-[48px] flex items-center justify-center gap-2 text-[13px] font-bold ${
                isActive("/s/") ? "text-[#0F766E] bg-teal-50" : "text-slate-600"
              }`}
            >
              <Store className="w-4 h-4" />
              <span>{t("मेरी शॉप", "My Shop")}</span>
            </Link>
          )}
          {auth.role === "wholesaler" && auth.userId && (
            <Link
              href={`/w/${auth.userId}`}
              className={`min-h-[48px] flex items-center justify-center gap-2 text-[13px] font-bold ${
                isActive("/w/") ? "text-[#0F766E] bg-teal-50" : "text-slate-600"
              }`}
            >
              <Store className="w-4 h-4" />
              <span>{t("मेरी शॉप", "My Shop")}</span>
            </Link>
          )}
        </div>
      </nav>
    );
  }

  return (
    <nav
      aria-label={t("मोबाइल नेविगेशन", "Mobile navigation")}
      className={`md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--surface)]/95 backdrop-blur border-t border-[var(--border)] transition-transform duration-200 ${translateClass}`}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="grid grid-cols-5 h-[68px] items-end">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          if (item.primary) {
            return (
              <Link
                key={item.href}
                href={item.href}
                className="min-h-[48px] flex flex-col items-center justify-end pb-1.5 -mt-6 focus-visible:outline-2 focus-visible:outline-[var(--navy)]"
              >
                <span
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-lift ring-4 ring-white transition ${
                    active ? "bg-[var(--emerald)]" : "bg-[var(--navy)]"
                  }`}
                >
                  <Icon className="w-6 h-6" strokeWidth={2.5} />
                </span>
                <span className={`text-[13px] font-bold mt-0.5 leading-none ${active ? "text-[var(--emerald-dark)]" : "text-[var(--navy)]"}`}>
                  {lang === "hi" ? item.hi : item.en}
                </span>
              </Link>
            );
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 h-full text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-[var(--navy)] ${
                active ? "text-[var(--navy)]" : "text-slate-600"
              }`}
            >
              <span className={`px-3 py-1 rounded-full transition ${active ? "bg-[var(--navy-soft)]" : ""}`}>
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 2} />
              </span>
              <span className="leading-none">{lang === "hi" ? item.hi : item.en}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function AppShellConnected({ children }: { children: React.ReactNode }) {
  const { lang, setLang, t } = useI18n();
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [auth, , setAuth] = useAuthStatus();
  const { location } = useUserLocation();
  const [locationSheetOpen, setLocationSheetOpen] = useState(false);
  const { radiusKm } = useSearchRadius();
  const [radiusSheetOpen, setRadiusSheetOpen] = useState(false);
  const [headerQuery, setHeaderQuery] = useState("");
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [hideBottomNav, setHideBottomNav] = useState(false);
  const [openFooterSection, setOpenFooterSection] = useState<"explore" | "trust" | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onOpenLocation = () => setLocationSheetOpen(true);
    window.addEventListener("dy-open-location", onOpenLocation);
    return () => window.removeEventListener("dy-open-location", onOpenLocation);
  }, []);

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolledPastHero(y > 280);
      if (y > 120 && y > lastY + 8) {
        setHideBottomNav(true);
      } else if (y < lastY - 8 || y <= 80) {
        setHideBottomNav(false);
      }
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const RESERVED_ROOT_PREFIXES = new Set([
    "",
    "a",
    "account",
    "admin",
    "ambulance",
    "api",
    "assistant",
    "b",
    "category",
    "clinic",
    "coupons",
    "doctor",
    "doctors",
    "features",
    "fsda-order",
    "guides",
    "templates",
    "hospital",
    "medical-store",
    "privacy",
    "property",
    "q",
    "reset-password",
    "s",
    "search",
    "services",
    "shopkeeper",
    "shops",
    "support",
    "vendor",
    "w",
    "wholesaler",
  ]);
  const firstSegment = pathname.split("/")[1] || "";
  const isStorefrontSite =
    pathname.startsWith("/s/") ||
    pathname.startsWith("/w/") ||
    (!RESERVED_ROOT_PREFIXES.has(firstSegment) && pathname.split("/").filter(Boolean).length === 1);
  const isAdminMode = auth.role === "admin" || pathname.startsWith("/admin");
  const isVendorMode = !isAdminMode && (auth.role === "shopkeeper" || auth.role === "wholesaler");
  const isVendorRoute =
    isVendorMode ||
    pathname.startsWith("/vendor") ||
    pathname.startsWith("/shopkeeper") ||
    pathname.startsWith("/wholesaler");

  useEffect(() => {
    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (manifestLink) {
      manifestLink.href = isVendorRoute ? "/vendor-manifest.json" : "/manifest.json";
    }
  }, [isVendorRoute]);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  if (isStorefrontSite) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F3F8F9]">
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5">{children}</main>
        <footer className="py-4 text-center text-[11px] text-slate-400">
          Powered by <Link href="/" className="font-semibold text-slate-500 hover:underline" translate="no">MediList</Link>
        </footer>
        <ConsentBanner />
      </div>
    );
  }

  const handleInstallVendorApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleLogout = async () => {
    const endpoint =
      auth.role === "admin"
        ? "/api/admin/login"
        : auth.role === "shopkeeper"
          ? "/api/shop/session"
          : auth.role === "wholesaler"
            ? "/api/wholesaler/session"
            : "/api/buyer/session";
    await fetch(endpoint, { method: "DELETE" }).catch(() => {});
    setAuth({ role: null, name: null, shopSlug: null });
    window.dispatchEvent(new Event("dy-auth-changed"));
    if (isVendorMode || pathname.startsWith("/shopkeeper") || pathname.startsWith("/wholesaler")) {
      router.push("/vendor");
    } else {
      router.refresh();
    }
  };

  const accountHref =
    auth.role === "admin"
      ? "/admin"
      : auth.role === "shopkeeper"
        ? "/shopkeeper"
        : auth.role === "wholesaler"
          ? "/wholesaler"
          : "/account";

  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)]">
      <header className="sticky top-0 z-30 bg-[var(--surface)]/95 backdrop-blur-md border-b border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 min-h-16 py-1.5 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <Link
              href={isAdminMode ? "/admin" : isVendorMode ? accountHref : "/"}
              className="min-h-[48px] flex items-center gap-1.5 sm:gap-2 shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--navy)] rounded-xl"
            >
              <BrandMark vendor={isVendorMode} />
              <div className={`leading-tight ${!isAdminMode && !isVendorMode ? "max-sm:hidden" : ""}`}>
                <div className="font-bold text-[0.95rem] sm:text-[1.05rem] text-[var(--navy)] tracking-tight whitespace-nowrap">
                  {isAdminMode ? (
                    t("मेडिलिस्ट — एडमिन", "MediList Admin")
                  ) : isVendorMode ? (
                    t("मेडिलिस्ट — विक्रेता ऐप", "MediList Vendor")
                  ) : (
                    <span translate="no">{lang === "hi" ? "मेडिलिस्ट" : "MediList"}</span>
                  )}
                </div>
                {isAdminMode && (
                  <div className="text-[13px] font-semibold text-teal-700 truncate max-w-[160px]">
                    {auth.name || "Admin & Ops"}
                  </div>
                )}
                {isVendorMode && (
                  <div className="text-[13px] font-semibold text-teal-700 truncate max-w-[160px]">
                    {auth.name || t("विक्रेता डैशबोर्ड", "Vendor App")}
                  </div>
                )}
              </div>
            </Link>

            {!isAdminMode && !isVendorMode && (
              <div className="min-h-[42px] sm:min-h-[46px] shrink-0 inline-flex items-center rounded-full bg-[var(--navy-soft)] border border-[var(--border)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setLocationSheetOpen(true)}
                  aria-label={t("अपना इलाका चुनें", "Choose your area")}
                  className="h-full inline-flex items-center gap-1 pl-2.5 pr-2 py-1.5 hover:bg-slate-200/70 text-[12px] sm:text-[13px] font-semibold text-[var(--navy)] max-w-[92px] sm:max-w-[145px] cursor-pointer transition"
                >
                  <MapPin className="w-3.5 h-3.5 text-[var(--emerald-dark)] shrink-0" />
                  <span className="truncate">{location?.label || t("लोकेशन", "Location")}</span>
                </button>
                <span className="h-4 w-px bg-slate-300/80 shrink-0" aria-hidden />
                <button
                  type="button"
                  onClick={() => setRadiusSheetOpen(true)}
                  aria-label={t("कितने किलोमीटर में खोजें, चुनें", "Choose search distance in km")}
                  className="h-full inline-flex items-center gap-0.5 pl-2 pr-2.5 py-1.5 hover:bg-slate-200/70 text-[12px] font-bold text-[#0A5A72] whitespace-nowrap cursor-pointer transition"
                >
                  <span>{radiusKm === null ? t("सभी", "All") : formatRadiusHi(radiusKm)}</span>
                  <ChevronDown className="w-3 h-3 shrink-0 text-slate-500" />
                </button>
              </div>
            )}
          </div>

          {!isAdminMode && !isVendorMode && scrolledPastHero ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = headerQuery.trim();
                router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
              }}
              className="hidden lg:flex items-center gap-1.5 flex-1 max-w-sm bg-[var(--background)] border border-[var(--border)] rounded-2xl px-3 min-h-[48px]"
            >
              <label htmlFor="header-compact-search" className="sr-only">
                {t("दुकान या सामान खोजें", "Search shops or items")}
              </label>
              <Search className="w-4 h-4 text-slate-500 shrink-0" />
              <input
                id="header-compact-search"
                type="search"
                value={headerQuery}
                onChange={(e) => setHeaderQuery(e.target.value)}
                placeholder={t("दुकान, दवाई, सामान खोजें...", "Search shops, items...")}
                className="w-full bg-transparent text-[14px] text-[var(--foreground)] placeholder:text-slate-500 focus:outline-none"
              />
            </form>
          ) : (
            <DesktopNav auth={auth} isAdminMode={isAdminMode} />
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isVendorRoute && installPrompt && (
              <button
                type="button"
                onClick={() => void handleInstallVendorApp()}
                className="min-h-[48px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-[13px] font-bold text-white cursor-pointer transition"
              >
                <Download className="w-4 h-4" />
                <span className="hidden sm:inline">{t("ऐप इंस्टॉल करें", "Install App")}</span>
              </button>
            )}

            {!isVendorMode && !isAdminMode && (
              <Link
                href="/vendor"
                className="hidden md:inline-flex items-center gap-1.5 min-h-[48px] px-3.5 py-2 rounded-xl bg-[var(--emerald)] hover:bg-[var(--emerald-dark)] text-[13px] font-bold text-white transition focus-visible:outline-2 focus-visible:outline-[var(--navy)]"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{t("लिस्ट जोड़ें", "Add List")}</span>
              </Link>
            )}

            {!isVendorMode && (
              <Link
                href={accountHref}
                aria-label={t("खाता / डैशबोर्ड", "Account / Dashboard")}
                className="sm:hidden relative inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--navy)] focus-visible:outline-2 focus-visible:outline-[var(--navy)]"
              >
                <User className="w-5 h-5" />
                {auth.role && (
                  <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[var(--emerald)] border-2 border-white" />
                )}
              </Link>
            )}

            {auth.role ? (
              <>
                {!isVendorMode && (
                  <Link
                    href={accountHref}
                    className="hidden sm:inline-flex items-center gap-1.5 min-h-[48px] px-3.5 py-2 rounded-xl bg-[var(--navy)] hover:bg-[var(--navy-dark)] text-[13px] font-bold text-white transition"
                  >
                    {auth.role === "admin" ? <ShieldCheck className="w-4 h-4" /> : <User className="w-4 h-4" />}
                    <span>{auth.role === "admin" ? t("एडमिन पैनल", "Admin Panel") : auth.name || t("मेरा खाता", "My Account")}</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  title={t("लॉगआउट", "Logout")}
                  className={`${!isAdminMode && !isVendorMode ? "hidden sm:inline-flex" : "inline-flex"} min-h-[48px] min-w-[48px] items-center justify-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 text-[13px] font-bold text-[var(--navy)] cursor-pointer transition`}
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">{t("लॉगआउट", "Logout")}</span>
                </button>
              </>
            ) : (
              <Link
                href="/account"
                className="hidden sm:inline-flex items-center min-h-[48px] px-3.5 py-2 rounded-xl bg-[var(--navy)] hover:bg-[var(--navy-dark)] text-[13px] font-bold text-white transition"
              >
                {t("ग्राहक लॉगिन", "Customer")}
              </Link>
            )}

            {/* Phones: one small button that switches language, so the header never runs past the screen. */}
            <button
              type="button"
              onClick={() => setLang(lang === "hi" ? "en" : "hi")}
              aria-label={lang === "hi" ? "Switch to English" : "हिंदी में बदलें"}
              className="sm:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-[var(--background)] border border-[var(--border)] text-[13px] font-bold text-[var(--navy)] cursor-pointer"
            >
              {lang === "hi" ? "EN" : "हिं"}
            </button>
            <div
              role="group"
              aria-label={t("भाषा", "Language")}
              className="hidden sm:inline-flex rounded-full bg-[var(--background)] border border-[var(--border)] p-1 text-[13px] font-bold"
            >
              {(["hi", "en"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  aria-pressed={lang === l}
                  className={`min-h-[40px] px-2.5 py-1 rounded-full transition cursor-pointer ${
                    lang === l ? "bg-[var(--navy)] text-white" : "text-[var(--foreground)] hover:text-[var(--navy)]"
                  }`}
                >
                  {l === "hi" ? "हिं" : "EN"}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-10">
        {children}
      </main>

      {isAdminMode ? (
        <footer className="bg-[#062F3C] text-slate-300 pb-8 pt-5 mt-6">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="font-bold text-white">
              {t("मेडिलिस्ट — एडमिन और ऑप्स", "MediList — Admin & Ops")}
            </div>
            <Link href="/privacy" className="hover:text-white">
              {t("DPDP गोपनीयता", "DPDP Privacy")}
            </Link>
          </div>
        </footer>
      ) : isVendorMode ? (
        <footer className="bg-[#062F3C] text-slate-300 pb-20 md:pb-6 pt-5 mt-6">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="font-bold text-white">
              {t("मेडिलिस्ट — विक्रेता ऐप", "MediList — Vendor App")} • {auth.name}
            </div>
            <div className="flex items-center gap-4">
              <Link href={accountHref} className="hover:text-white">
                {t("डैशबोर्ड", "Dashboard")}
              </Link>
              {auth.role === "shopkeeper" && auth.shopSlug && (
                <Link href={`/s/${auth.shopSlug}`} className="hover:text-white">
                  {t("मेरी शॉप", "My Shop")}
                </Link>
              )}
              <Link href="/privacy" className="hover:text-white">
                {t("गोपनीयता", "Privacy")}
              </Link>
            </div>
          </div>
        </footer>
      ) : (
        <footer className="bg-gradient-to-b from-[var(--navy-dark)] to-[#05303F] text-slate-200 pb-24 md:pb-8 pt-8 mt-6">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 text-[13px]">
            <div className="space-y-2">
              <div className="font-bold text-base text-white">
                <span translate="no">मेडिलिस्ट</span> (MediList)
              </div>
              <p className="text-slate-300 leading-relaxed">
                {t(
                  "पास के मेडिकल, डॉक्टर और अस्पताल एक जगह। हम दवा नहीं बेचते, सिर्फ़ सही जानकारी देते हैं और आप सीधे स्टोर या अस्पताल से बात करते हैं।",
                  "Nearby medical stores, doctors and hospitals in one place. We don't sell medicines: we list them so you can contact the store or hospital directly."
                )}
              </p>
            </div>

            <div className="border-t border-white/10 pt-2 sm:border-0 sm:pt-0">
              <button
                type="button"
                aria-expanded={openFooterSection === "explore"}
                onClick={() => setOpenFooterSection(openFooterSection === "explore" ? null : "explore")}
                className="sm:hidden w-full min-h-[48px] flex items-center justify-between font-bold text-white cursor-pointer"
              >
                <span>{t("खोजें", "Explore")}</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${openFooterSection === "explore" ? "rotate-180" : ""}`} />
              </button>
              <div className={`${openFooterSection === "explore" ? "flex" : "hidden"} sm:flex flex-col space-y-1.5 pb-2 sm:pb-0`}>
                <div className="hidden sm:block font-bold text-white mb-1">{t("खोजें", "Explore")}</div>
                <Link href="/search" className="py-1 hover:text-[var(--emerald)]">{t("दवा की लिस्ट खोजें", "Find Medicines")}</Link>
                <Link href="/category/medical" className="py-1 hover:text-[var(--emerald)]">{t("नज़दीकी मेडिकल स्टोर", "Nearby Medical Stores")}</Link>
                <Link href="/category/healthcare" className="py-1 hover:text-[var(--emerald)]">{t("अस्पताल व क्लिनिक", "Hospitals & Clinics")}</Link>
                <Link href="/category/ambulance" className="py-1 hover:text-[var(--emerald)]">{t("एम्बुलेंस", "Ambulance")}</Link>
                <Link href="/vendor" className="py-1 hover:text-[var(--emerald)]">{t("अपना स्टोर / अस्पताल जोड़ें", "Add Your Store / Hospital")}</Link>
              </div>
            </div>

            <div className="border-t border-white/10 pt-2 sm:border-0 sm:pt-0">
              <button
                type="button"
                aria-expanded={openFooterSection === "trust"}
                onClick={() => setOpenFooterSection(openFooterSection === "trust" ? null : "trust")}
                className="sm:hidden w-full min-h-[48px] flex items-center justify-between font-bold text-white cursor-pointer"
              >
                <span>{t("सुरक्षा और भरोसा", "Trust & Privacy")}</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${openFooterSection === "trust" ? "rotate-180" : ""}`} />
              </button>
              <div className={`${openFooterSection === "trust" ? "flex" : "hidden"} sm:flex flex-col space-y-1.5 pb-2 sm:pb-0`}>
                <div className="hidden sm:block font-bold text-white mb-1">{t("सुरक्षा और भरोसा", "Trust & Privacy")}</div>
                <Link href="/doctors" className="py-1 hover:text-[var(--emerald)]">{t("डॉक्टर व क्लिनिक", "Doctors & Clinics")}</Link>
                <Link href="/features" className="py-1 hover:text-[var(--emerald)]">{t("रजिस्ट्रेशन और फ़ीचर", "Registration & features")}</Link>
                <Link href="/templates" className="py-1 hover:text-[var(--emerald)]">{t("15 पेज डिज़ाइन", "15 page designs")}</Link>
                <Link href="/account" className="py-1 hover:text-[var(--emerald)]">{t("मरीज़ / ग्राहक लॉगिन", "Patient / Customer Login")}</Link>
                <Link href="/support" className="py-1 hover:text-[var(--emerald)]">{t("सहायता / सपोर्ट फॉर्म", "Help & Support Form")}</Link>
                <a
                  href="https://wa.me/918527534903"
                  target="_blank"
                  rel="noreferrer"
                  className="py-1 hover:text-[var(--emerald)]"
                >
                  {t("WhatsApp सहायता: +91 85275 34903", "WhatsApp Help: +91 85275 34903")}
                </a>
                <Link href="/privacy" className="py-1 hover:text-[var(--emerald)]">{t("DPDP गोपनीयता / डेटा हटाएँ", "Privacy / Delete Data")}</Link>
                <Link href="/terms" className="py-1 hover:text-[var(--emerald)]">{t("नियम और शर्तें (Terms)", "Terms & Conditions")}</Link>
              </div>
            </div>
          </div>
          <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-5 pt-4 border-t border-white/10 text-[13px] text-slate-300 flex flex-wrap items-center justify-between gap-2">
            <span>© 2026 medilist.in • {t("पास के मेडिकल, डॉक्टर और अस्पताल एक जगह", "Nearby medical stores, doctors and hospitals in one place")}</span>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="hover:text-white underline"
            >
              मैप डेटा © OpenStreetMap contributors
            </a>
          </div>
        </footer>
      )}

      {/* Permanent floating WhatsApp chat button (bottom-right side) */}
      <a
        href="https://wa.me/918527534903?text=%E0%A4%A8%E0%A4%AE%E0%A4%B8%E0%A5%8D%E0%A4%A4%E0%A5%87%2C%20%E0%A4%AE%E0%A5%81%E0%A4%9D%E0%A5%87%20MediList%20%E0%A4%AA%E0%A4%B0%20%E0%A4%B8%E0%A4%B9%E0%A4%BE%E0%A4%AF%E0%A4%A4%E0%A4%BE%20%E0%A4%9A%E0%A4%BE%E0%A4%B9%E0%A4%BF%E0%A4%8F%E0%A5%A4"
        target="_blank"
        rel="noreferrer"
        aria-label={t("WhatsApp चैट (+91 85275 34903)", "WhatsApp Chat (+91 85275 34903)")}
        title={t("WhatsApp चैट (+91 85275 34903)", "WhatsApp Chat (+91 85275 34903)")}
        className="fixed bottom-20 right-4 sm:bottom-6 sm:right-6 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-full bg-[#25D366] hover:bg-[#1EB954] text-white font-bold text-xs shadow-lg hover:shadow-xl transition-transform hover:scale-105"
      >
        <MessageCircle className="w-5 h-5 shrink-0" aria-hidden />
        <span className="hidden sm:inline">{t("WhatsApp चैट", "WhatsApp Chat")}</span>
      </a>

      <ConsentBanner />

      <LocationSheet open={locationSheetOpen} onClose={() => setLocationSheetOpen(false)} />
      <RadiusSheet open={radiusSheetOpen} onClose={() => setRadiusSheetOpen(false)} />

      <MobileBottomNav auth={auth} isAdminMode={isAdminMode} hiddenOnScroll={hideBottomNav} />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F3F8F9]">{children}</div>}>
      <AppShellConnected>{children}</AppShellConnected>
    </Suspense>
  );
}
