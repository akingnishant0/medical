"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, ConfirmDialog, Pill, btn, input, postJson, rupees } from "./shared";

interface PlanCfg {
  id: string;
  nameHi: string;
  monthlyInr: number | null;
  yearlyInr: number | null;
  active: boolean;
  modules: string[];
}
interface CatalogRow {
  categoryId: string;
  labelHi: string;
  emoji: string;
  availableModules: string[];
  plans: Array<{ default: PlanCfg; effective: PlanCfg; override: unknown }>;
}
interface Draft {
  categoryId: string;
  planId: string;
  monthly: string;
  yearly: string;
  active: boolean;
  modules: string[];
  before: PlanCfg;
}

const toNum = (v: string): number | null => (v.trim() === "" ? null : Math.max(0, Math.round(Number(v))));

export function PlansSection({ canEdit, notify }: { canEdit: boolean; notify: (m: string, bad?: boolean) => void }) {
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/controls/plans", { cache: "no-store" });
    if (r.ok) setCatalog(((await r.json()) as { catalog: CatalogRow[] }).catalog);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/controls/plans", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setCatalog(d.catalog);
      });
    return () => {
      active = false;
    };
  }, []);

  const save = async () => {
    if (!draft) return;
    const res = await postJson("/api/admin/controls/plans", {
      categoryId: draft.categoryId,
      planId: draft.planId,
      monthlyInr: toNum(draft.monthly),
      yearlyInr: toNum(draft.yearly),
      active: draft.active,
      modules: draft.modules,
      confirm: true,
    });
    setConfirming(false);
    if (!res.ok) return notify(res.data.error || "सेव नहीं हुआ।", true);
    notify("प्लान बदल गया ✓ (पहले से भरी अवधि पर असर नहीं)");
    setDraft(null);
    await load();
  };

  return (
    <div className="space-y-4">
      <Card>
        <p className="text-sm text-slate-700">
          ग्राहक से कभी कोई पैसा नहीं लिया जाता। क्लिनिक (₹199 / ₹349 / ₹549) और रेस्टोरेंट POS के अलग प्लान हैं, बाकी हर कैटेगरी का एक ₹99 प्लान जिसमें उसके सारे मॉड्यूल हैं।
          नया दाम सिर्फ़ आगे के भुगतान पर लागू होता है।
        </p>
        {!canEdit && <Pill tone="warn">आप रिव्यूअर हैं: दाम और प्लान सिर्फ़ मालिक बदल सकते हैं</Pill>}
      </Card>
      {catalog.map((c) => (
        <Card key={c.categoryId} title={`${c.emoji} ${c.labelHi}`}>
          <div className="space-y-2">
            {c.plans.map(({ effective: p, override }) => (
              <div key={p.id} className="flex flex-wrap items-center gap-2 border border-slate-100 rounded-xl p-2.5">
                <span className="font-semibold flex-1 min-w-[140px]">{p.nameHi}</span>
                <span className="text-sm">{rupees(p.monthlyInr)}/माह • {rupees(p.yearlyInr)}/साल</span>
                <Pill tone={p.active ? "good" : "neutral"}>{p.active ? "चालू" : "बंद"}</Pill>
                {Boolean(override) && <Pill tone="warn">बदला हुआ</Pill>}
                {canEdit && (
                  <button
                    type="button"
                    className={btn}
                    onClick={() =>
                      setDraft({
                        categoryId: c.categoryId,
                        planId: p.id,
                        monthly: p.monthlyInr === null ? "" : String(p.monthlyInr),
                        yearly: p.yearlyInr === null ? "" : String(p.yearlyInr),
                        active: p.active,
                        modules: [...p.modules],
                        before: p,
                      })
                    }
                  >
                    बदलें
                  </button>
                )}
              </div>
            ))}
          </div>
          {draft && draft.categoryId === c.categoryId && (
            <div className="border-t border-slate-100 pt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="text-sm space-y-1">
                  <span>मासिक दाम (₹)</span>
                  <input className={input} inputMode="numeric" value={draft.monthly} onChange={(e) => setDraft({ ...draft, monthly: e.target.value.replace(/[^\d]/g, "") })} />
                </label>
                <label className="text-sm space-y-1">
                  <span>सालाना दाम (₹)</span>
                  <input className={input} inputMode="numeric" value={draft.yearly} onChange={(e) => setDraft({ ...draft, yearly: e.target.value.replace(/[^\d]/g, "") })} />
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} /> प्लान चालू
              </label>
              <fieldset className="space-y-1">
                <legend className="text-sm font-semibold">यह प्लान ये मॉड्यूल खोलता है</legend>
                <div className="flex flex-wrap gap-2">
                  {c.availableModules.map((m) => (
                    <label key={m} className="text-xs border border-slate-200 rounded-lg px-2 py-1 flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={draft.modules.includes(m)}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            modules: e.target.checked ? [...draft.modules, m] : draft.modules.filter((x) => x !== m),
                          })
                        }
                      />
                      {m}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="flex gap-2">
                <button type="button" className={btn} onClick={() => setDraft(null)}>रद्द करें</button>
                <button type="button" className={btn} onClick={() => setConfirming(true)}>आगे: बदलाव देखें</button>
              </div>
            </div>
          )}
        </Card>
      ))}
      {confirming && draft && (
        <ConfirmDialog
          title="प्लान बदलने की पुष्टि करें"
          rows={[
            { label: "मासिक", old: rupees(draft.before.monthlyInr), next: rupees(toNum(draft.monthly)) },
            { label: "सालाना", old: rupees(draft.before.yearlyInr), next: rupees(toNum(draft.yearly)) },
            { label: "स्थिति", old: draft.before.active ? "चालू" : "बंद", next: draft.active ? "चालू" : "बंद" },
            { label: "मॉड्यूल", old: draft.before.modules.join(", "), next: draft.modules.join(", ") },
          ]}
          onCancel={() => setConfirming(false)}
          onConfirm={save}
        />
      )}
    </div>
  );
}
