"use client";
import { planStatusInfo, PLAN_TONE_CLASS } from "@/lib/plan-status";

import { useState, type ReactNode } from "react";
import { QrCode, ExternalLink, LogOut, MoreHorizontal, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { CategoryConfig, ModuleId } from "@/config/categories";
import type { ModuleDefinition } from "@/modules";

export interface DashboardShellProps {
  shopName: string;
  ownerName: string;
  planStatus?: string;
  publicShopUrl: string;
  categoryConfig: CategoryConfig;
  modules: ModuleDefinition[];
  activeModule: ModuleId;
  moduleBadges?: Partial<Record<ModuleId, number>>;
  onSelectModule: (id: ModuleId) => void;
  onOpenQr: () => void;
  onLogout: () => void;
  headerExtra?: ReactNode;
  toast?: { msg: string; tone: "success" | "error" } | null;
  children: ReactNode;
}

function getStatusPill(planStatus?: string, lang: "hi" | "en" = "hi"): { label: string; cls: string } {
  const info = planStatusInfo(planStatus);
  return { label: lang === "en" ? info.labelEn : info.labelHi, cls: PLAN_TONE_CLASS[info.tone] };
}

export function DashboardShell({
  shopName,
  ownerName,
  planStatus,
  publicShopUrl,
  categoryConfig,
  modules,
  activeModule,
  moduleBadges,
  onSelectModule,
  onOpenQr,
  onLogout,
  headerExtra,
  toast,
  children,
}: DashboardShellProps) {
  const { lang, t } = useI18n();
  const [moreOpen, setMoreOpen] = useState(false);

  const pill = getStatusPill(planStatus, lang);
  const modLabel = (m: ModuleDefinition) => (lang === "en" ? m.labelEn || m.labelHi : m.labelHi);
  const aajMod = modules.find((m) => m.id === "aaj") || modules[0];
  const otherMods = modules.filter((m) => m.id !== aajMod?.id);
  const bottomPrimary = otherMods.slice(0, 2);
  const bottomMore = otherMods.slice(2);

  return (
    <div
      style={categoryConfig.accent.cssVars as React.CSSProperties}
      className="min-h-screen bg-slate-50 text-slate-900 pb-24 lg:pb-8 text-[16px]"
    >
      {/* Toast banner */}
      {toast && (
        <div
          role="status"
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-2xl shadow-lg text-sm font-semibold border ${
            toast.tone === "error"
              ? "bg-red-50 text-red-900 border-red-200"
              : "bg-emerald-50 text-emerald-900 border-emerald-200"
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Gradient Category Header */}
      <header
        style={{
          backgroundImage: `linear-gradient(135deg, ${categoryConfig.accent.gradientFrom}, ${categoryConfig.accent.gradientTo})`,
        }}
        className="text-white rounded-3xl p-4 sm:p-5 shadow-sm mb-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-2xl" aria-hidden>
                {categoryConfig.emoji}
              </span>
              <h1 translate="no" className="text-lg sm:text-xl font-bold truncate">{shopName}</h1>
              <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${pill.cls}`}>
                {pill.label}
              </span>
            </div>
            <p className="text-sm text-white/90 mt-0.5">
              {ownerName} • {lang === "en" ? `${categoryConfig.labelEn} Dashboard` : categoryConfig.dashboard.titleHi}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onOpenQr}
              className="min-h-[48px] px-3.5 rounded-xl bg-white/95 text-slate-900 text-sm font-bold inline-flex items-center gap-1.5 shadow-xs"
            >
              <QrCode className="w-4 h-4" /> QR
            </button>
            <a
              href={publicShopUrl}
              target="_blank"
              rel="noreferrer"
              className="min-h-[48px] px-3.5 rounded-xl bg-black/20 hover:bg-black/30 text-white text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4" /> {t("पेज देखें", "View Page")}
            </a>
            {headerExtra}
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[48px] px-3 rounded-xl bg-black/20 hover:bg-black/30 text-white text-sm font-semibold inline-flex items-center gap-1"
            >
              <LogOut className="w-4 h-4" /> {t("लॉगआउट", "Logout")}
            </button>
          </div>
        </div>
      </header>

      {/* Desktop sidebar + Main content */}
      <div className="lg:grid lg:grid-cols-[240px_1fr] lg:gap-5 items-start">
        <aside className="hidden lg:flex flex-col gap-1.5 bg-white rounded-3xl border border-slate-200 p-3 sticky top-4">
          {modules.map((mod) => {
            const Icon = mod.icon;
            const active = activeModule === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onSelectModule(mod.id)}
                style={
                  active
                    ? {
                        backgroundColor: categoryConfig.accent.soft,
                        color: categoryConfig.accent.text,
                      }
                    : undefined
                }
                className={`min-h-[48px] px-3.5 rounded-2xl text-left flex items-center gap-3 text-[15px] font-semibold transition ${
                  active ? "shadow-xs" : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="truncate">{modLabel(mod)}</span>
              </button>
            );
          })}
        </aside>

        <main className="min-w-0">{children}</main>
      </div>

      {/* Mobile Bottom Nav (< 1024px): 4 items (आज, first 2 modules, और) */}
      <nav
        aria-label="मोबाइल नेविगेशन"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 px-2 py-1.5 grid grid-cols-4 gap-1 shadow-lg"
      >
        {aajMod && (
          <button
            type="button"
            onClick={() => onSelectModule(aajMod.id)}
            style={
              activeModule === aajMod.id
                ? { color: categoryConfig.accent.text, backgroundColor: categoryConfig.accent.soft }
                : undefined
            }
            className="min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-semibold text-slate-700"
          >
            <aajMod.icon className="w-5 h-5" />
            <span>{modLabel(aajMod)}</span>
          </button>
        )}

        {bottomPrimary.map((mod) => {
          const Icon = mod.icon;
          const active = activeModule === mod.id;
          const badge = moduleBadges?.[mod.id] || 0;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => onSelectModule(mod.id)}
              style={
                active
                  ? { color: categoryConfig.accent.text, backgroundColor: categoryConfig.accent.soft }
                  : undefined
              }
              className="relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-semibold text-slate-700"
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-full px-1">{modLabel(mod)}</span>
              {badge > 0 && (
                <span className="absolute top-1 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {badge}
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-semibold text-slate-700"
        >
          <MoreHorizontal className="w-5 h-5" />
          <span>{t("और", "More")} ({bottomMore.length})</span>
        </button>
      </nav>

      {/* Bottom Sheet for 'और' */}
      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/40 flex items-end" onClick={() => setMoreOpen(false)}>
          <div
            className="w-full bg-white rounded-t-3xl p-4 pb-8 max-h-[75vh] overflow-y-auto space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">{t("सभी विकल्प", "All options")}</h3>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {bottomMore.map((mod) => {
                const Icon = mod.icon;
                const active = activeModule === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => {
                      onSelectModule(mod.id);
                      setMoreOpen(false);
                    }}
                    style={
                      active
                        ? { color: categoryConfig.accent.text, backgroundColor: categoryConfig.accent.soft }
                        : undefined
                    }
                    className="min-h-[48px] px-3 rounded-2xl border border-slate-200 flex items-center gap-2.5 text-sm font-semibold text-slate-800 text-left"
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{modLabel(mod)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
