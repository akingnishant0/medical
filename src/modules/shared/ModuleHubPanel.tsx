"use client";

import { useCallback, useEffect, useState } from "react";
import { Lock, ShieldOff, ChevronRight } from "lucide-react";
import type { ModuleId } from "@/config/categories";
import {
  MODULE_REASON_LABEL_HI,
  MODULE_STATUS_LABEL_HI,
  type ResolvedModuleState,
} from "@/lib/modules/state";
import type { ModulePanelProps } from "../types";
import { MODULE_REGISTRY } from "../index";

/** Links shown at the top of the hub, only when that module is part of the category. */
const HUB_LINKS: Array<{ moduleId: ModuleId; labelHi: string }> = [
  { moduleId: "bookings", labelHi: "बुकिंग सेटिंग" },
  { moduleId: "appointments", labelHi: "अपॉइंटमेंट सेटिंग" },
  { moduleId: "whatsapp_api", labelHi: "WhatsApp जोड़ें" },
  { moduleId: "shop_api", labelHi: "API और वेबहुक" },
];

export function ModuleHubPanel({ onNavigateModule, onToast, onModulesChanged }: ModulePanelProps) {
  const [modules, setModules] = useState<ResolvedModuleState[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const apply = useCallback((d: { modules?: ResolvedModuleState[] } | null) => {
    if (d?.modules) setModules(d.modules);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/shop/modules", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active) apply(d);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apply]);

  const toggle = async (m: ResolvedModuleState) => {
    setBusyId(m.moduleId);
    const res = await fetch("/api/shop/modules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ moduleId: m.moduleId, enabled: m.status !== "on" }),
    });
    const d = await res.json().catch(() => null);
    setBusyId(null);
    if (!res.ok) {
      onToast(d?.error || "बदलाव सेव नहीं हुआ।", "error");
      return;
    }
    apply(d);
    onModulesChanged?.();
    onToast(m.status === "on" ? "मॉड्यूल बंद किया ✓" : "मॉड्यूल चालू किया ✓");
  };

  const present = new Set(modules.map((m) => m.moduleId));
  const links = HUB_LINKS.filter(
    (l) => present.has(l.moduleId) && modules.find((m) => m.moduleId === l.moduleId)?.status === "on"
  );

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5">
        <h2 className="text-lg font-bold text-slate-900">मॉड्यूल और सेटिंग</h2>
        <p className="text-sm text-slate-600 mt-1">
          अपनी दुकान के लिए कौन-से हिस्से चालू रहें, यहाँ से चुनें। बंद किया मॉड्यूल मेन्यू से हट जाता है, डेटा सुरक्षित रहता है।
        </p>
        {links.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {links.map((l) => (
              <button
                key={l.moduleId}
                type="button"
                onClick={() => onNavigateModule(l.moduleId)}
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 inline-flex items-center gap-1 hover:bg-slate-50"
              >
                {l.labelHi} <ChevronRight className="w-4 h-4" />
              </button>
            ))}
            <button
              type="button"
              onClick={() => onNavigateModule("plan")}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 inline-flex items-center gap-1 hover:bg-slate-50"
            >
              प्लान <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>

      <section className="bg-white rounded-3xl border border-slate-200 divide-y divide-slate-100">
        {loading && <p className="p-4 text-sm text-slate-500">लोड हो रहा है…</p>}
        {!loading && modules.length === 0 && (
          <p className="p-4 text-sm text-slate-500">मॉड्यूल की जानकारी नहीं मिली। थोड़ी देर बाद फिर खोलें।</p>
        )}
        {modules.map((m) => {
          const def = MODULE_REGISTRY[m.moduleId];
          const Icon = def?.icon;
          const pill =
            m.status === "on"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
              : m.status === "locked"
                ? "bg-amber-50 text-amber-900 border-amber-200"
                : "bg-slate-100 text-slate-700 border-slate-200";
          return (
            <div key={m.moduleId} className="p-4 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {Icon && <Icon className="w-5 h-5 shrink-0 text-slate-600" />}
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{def?.labelHi || m.moduleId}</p>
                  {m.reason === "admin" && (
                    <p className="text-xs text-red-700 inline-flex items-center gap-1">
                      <ShieldOff className="w-3.5 h-3.5" /> एडमिन ने बंद किया{m.adminReason ? `: ${m.adminReason}` : ""}
                    </p>
                  )}
                  {m.reason === "flag" && <p className="text-xs text-slate-500">यह सुविधा अभी शुरू नहीं हुई है।</p>}
                </div>
              </div>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${pill}`}>
                {MODULE_STATUS_LABEL_HI[m.status]}
              </span>
              {m.status === "locked" ? (
                <button
                  type="button"
                  onClick={() => onNavigateModule("plan")}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-900 text-white text-sm font-semibold inline-flex items-center gap-1"
                >
                  <Lock className="w-4 h-4" /> चालू करें
                </button>
              ) : m.shopCanToggle ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={m.status === "on"}
                  aria-label={`${def?.labelHi || m.moduleId} ${m.status === "on" ? "बंद करें" : "चालू करें"}`}
                  disabled={busyId === m.moduleId}
                  onClick={() => toggle(m)}
                  className={`relative w-14 h-8 rounded-full transition ${
                    m.status === "on" ? "bg-emerald-600" : "bg-slate-300"
                  } disabled:opacity-60`}
                >
                  <span
                    className={`absolute top-1 w-6 h-6 rounded-full bg-white shadow transition-all ${
                      m.status === "on" ? "left-7" : "left-1"
                    }`}
                  />
                </button>
              ) : (
                <span className="text-xs text-slate-500" title={MODULE_REASON_LABEL_HI[m.reason]}>
                  {m.reason === "default" || m.reason === "shop" ? "ज़रूरी" : MODULE_REASON_LABEL_HI[m.reason]}
                </span>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
