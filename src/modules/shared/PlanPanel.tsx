"use client";

import { useEffect, useState } from "react";
import type { CategoryPlanConfig } from "@/config/plans";
import type { ShopPlanRecord } from "@/lib/types";
import type { ModulePanelProps } from "../types";

export function PlanPanel({ onToast }: ModulePanelProps) {
  const [plans, setPlans] = useState<CategoryPlanConfig[]>([]);
  const [currentPlan, setCurrentPlan] = useState<ShopPlanRecord | null>(null);
  const [expiringSoon, setExpiringSoon] = useState(false);
  const [daysUntilExpiry, setDaysUntilExpiry] = useState<number | null>(null);
  const [upiId, setUpiId] = useState<string | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const [utr, setUtr] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const res = await fetch("/api/shop/plan", { cache: "no-store" });
    if (res.ok) {
      const d = (await res.json()) as {
        plans: CategoryPlanConfig[];
        currentPlan: ShopPlanRecord | null;
        expiringSoon: boolean;
        daysUntilExpiry: number | null;
        upiId: string | null;
      };
      setPlans(d.plans || []);
      setCurrentPlan(d.currentPlan || null);
      setExpiringSoon(Boolean(d.expiringSoon));
      setDaysUntilExpiry(d.daysUntilExpiry ?? null);
      setUpiId(d.upiId || null);
      if (d.plans?.[0]) setSelectedPlanId(d.plans[0].id);
    }
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    fetch("/api/shop/plan", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setPlans(d.plans || []);
        setCurrentPlan(d.currentPlan || null);
        setExpiringSoon(Boolean(d.expiringSoon));
        setDaysUntilExpiry(d.daysUntilExpiry ?? null);
        setUpiId(d.upiId || null);
        if (d.plans?.[0]) setSelectedPlanId(d.plans[0].id);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <div className="p-4 text-sm text-slate-500">प्लान लोड हो रहे हैं…</div>;

  return (
    <div className="space-y-4">
      {currentPlan && (
        <div
          className={`rounded-2xl border p-4 text-sm ${
            expiringSoon
              ? "bg-amber-50 border-amber-300 text-amber-950"
              : currentPlan.status === "active"
                ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                : "bg-white border-slate-200 text-slate-800"
          }`}
        >
          <p className="font-bold">
            वर्तमान प्लान: {currentPlan.planId} ({currentPlan.status})
          </p>
          {currentPlan.paidUntil && (
            <p className="text-xs mt-1">
              समाप्ति तिथि: {currentPlan.paidUntil.slice(0, 10)}
              {daysUntilExpiry !== null ? ` (${daysUntilExpiry} दिन शेष)` : ""}
            </p>
          )}
          {currentPlan.status === "expired" && (
            <p className="text-xs font-semibold text-rose-700 mt-1">
              प्लान समाप्त हो गया है — आपके मॉड्यूल रीड-ओनली हैं (डेटा सुरक्षित है) और फ़्री लिस्टिंग चालू है।
            </p>
          )}
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setPeriod("monthly")}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-bold border cursor-pointer ${
            period === "monthly" ? "bg-[#0A5A72] text-white border-[#0A5A72]" : "bg-white border-slate-300"
          }`}
        >
          मासिक (Monthly)
        </button>
        <button
          type="button"
          onClick={() => setPeriod("yearly")}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-bold border cursor-pointer ${
            period === "yearly" ? "bg-[#0A5A72] text-white border-[#0A5A72]" : "bg-white border-slate-300"
          }`}
        >
          वार्षिक (2 माह मुफ़्त)
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {plans.map((p) => {
          const amt = period === "yearly" ? p.yearlyInr : p.monthlyInr;
          const active = selectedPlanId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedPlanId(p.id)}
              className={`text-left rounded-2xl border-2 p-4 space-y-2 cursor-pointer transition ${
                active ? "border-[#0A5A72] bg-[#E7F3F6]" : "border-slate-200 bg-white"
              }`}
            >
              <p className="font-bold text-base text-[#0A5A72]">{p.nameHi}</p>
              <p className="text-xl font-extrabold text-slate-900">
                ₹{amt} <span className="text-xs font-semibold text-slate-500">GST अलग</span>
              </p>
              <p className="text-xs text-slate-600">
                मॉड्यूल: {p.modules.join(", ")}
              </p>
              <p className="text-[11px] text-slate-500">
                सीमाएँ: {Object.entries(p.limits).map(([k, v]) => `${k}: ${v}`).join(" • ")}
              </p>
            </button>
          );
        })}
      </div>

      {plans.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
          <p className="text-sm font-bold text-[#0A5A72]">UPI भुगतान व UTR दर्ज करें</p>
          {upiId && <p className="text-xs font-semibold text-slate-700">UPI ID: {upiId}</p>}
          <div className="flex flex-wrap gap-2">
            <input
              value={utr}
              onChange={(e) => setUtr(e.target.value)}
              placeholder="12 अंकों का UTR नंबर"
              className="flex-1 min-w-[180px] min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
            />
            <button
              type="button"
              disabled={busy || !utr.trim()}
              onClick={async () => {
                setBusy(true);
                const res = await fetch("/api/shop/plan", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ planId: selectedPlanId, period, utr }),
                });
                const j = (await res.json()) as { error?: string; messageHi?: string };
                setBusy(false);
                if (!res.ok) {
                  onToast(j.error || "UTR सबमिट नहीं हो सका।", "error");
                } else {
                  setUtr("");
                  onToast(j.messageHi || "UTR दर्ज हो गया।", "success");
                  await load();
                }
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[#0FA67A] text-white text-sm font-bold cursor-pointer"
            >
              UTR सबमिट करें
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
