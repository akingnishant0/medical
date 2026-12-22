"use client";

import { useState, type ReactNode } from "react";

export interface ControlsCan {
  changePrices: boolean;
  changeModules: boolean;
  changeIntegrations: boolean;
  extendOrSuspend: boolean;
}

export async function postJson<T = unknown>(url: string, body: unknown): Promise<{ ok: boolean; data: T & { error?: string } }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  return { ok: res.ok, data };
}

export function Card({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
      {(title || right) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {title && <h3 className="text-base font-bold text-stone-900">{title}</h3>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "warn" | "bad" }) {
  const cls = {
    neutral: "bg-stone-100 text-stone-700 border-stone-200",
    good: "bg-emerald-50 text-emerald-900 border-emerald-200",
    warn: "bg-amber-50 text-amber-900 border-amber-200",
    bad: "bg-red-50 text-red-900 border-red-200",
  }[tone];
  return <span className={`inline-block text-xs font-bold px-2 py-0.5 rounded-full border ${cls}`}>{children}</span>;
}

export const btn =
  "min-h-[44px] px-3 rounded-xl text-sm font-semibold border border-stone-200 bg-white hover:bg-stone-50 disabled:opacity-50";
export const btnPrimary =
  "min-h-[44px] px-3 rounded-xl text-sm font-semibold bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-50";
export const btnDanger =
  "min-h-[44px] px-3 rounded-xl text-sm font-semibold bg-red-600 text-white hover:bg-red-700 disabled:opacity-50";
export const input = "min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm bg-white w-full";

/**
 * Confirmation screen used by every admin change: shows old -> new and,
 * when asked, a required reason. Nothing is saved until "पक्का करें".
 */
export function ConfirmDialog(props: {
  title: string;
  rows?: Array<{ label: string; old: string; next: string }>;
  needReason?: boolean;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const ok = !props.needReason || reason.trim().length >= 3;
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-bold text-stone-900">{props.title}</h3>
        {props.rows && props.rows.length > 0 && (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-stone-500">
                <th className="py-1 font-semibold">क्या</th>
                <th className="py-1 font-semibold">अभी</th>
                <th className="py-1 font-semibold">नया</th>
              </tr>
            </thead>
            <tbody>
              {props.rows.map((r) => (
                <tr key={r.label} className="border-t border-stone-100 align-top">
                  <td className="py-1.5 pr-2 text-stone-600">{r.label}</td>
                  <td className="py-1.5 pr-2 text-stone-500 line-through break-words">{r.old}</td>
                  <td className="py-1.5 font-semibold text-stone-900 break-words">{r.next}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {props.needReason && (
          <label className="block space-y-1">
            <span className="text-sm font-semibold text-stone-800">कारण (ज़रूरी)</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              rows={3}
              className="w-full rounded-xl border border-stone-300 p-2 text-sm"
              placeholder="जैसे: शिकायत आई, गलत UTR, ग्राहक ने अनुरोध किया…"
            />
          </label>
        )}
        <div className="flex gap-2 justify-end">
          <button type="button" className={btn} onClick={props.onCancel} disabled={busy}>
            रद्द करें
          </button>
          <button
            type="button"
            className={props.danger ? btnDanger : btnPrimary}
            disabled={!ok || busy}
            onClick={async () => {
              setBusy(true);
              await props.onConfirm(reason.trim());
              setBusy(false);
            }}
          >
            पक्का करें
          </button>
        </div>
      </div>
    </div>
  );
}

export function rupees(v: number | null | undefined): string {
  return v === null || v === undefined ? "तय नहीं" : `₹${v}`;
}

export function dateHi(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("hi-IN", { day: "numeric", month: "short", year: "numeric" });
}

export const STATUS_LABEL_HI: Record<string, string> = {
  active: "चालू",
  pending: "सत्यापन बाकी",
  unclaimed: "अनक्लेम्ड",
  expiring: "7 दिन में खत्म",
  expired: "खत्म",
  paused: "रुकी हुई",
};
