"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, ConfirmDialog, Pill, btn, btnDanger, btnPrimary, dateHi, input, postJson } from "./shared";

interface QueueRow {
  source: "plan" | "listing";
  id: string;
  shopId: string;
  shopName: string;
  categoryId: string;
  planId: string;
  period: string;
  amountInr: number;
  utr: string | null;
  ageDays: number;
}
interface ExpRow {
  shopId: string;
  shopName: string;
  categoryId: string;
  paidUntil: string;
  daysLeft: number;
}
type Pending =
  | { kind: "approve" | "reject"; row: QueueRow }
  | { kind: "extend"; shopId: string; shopName: string; days: number }
  | { kind: "suspend"; shopId: string; shopName: string };

export function PaymentsSection({
  canExtend,
  notify,
}: {
  canExtend: boolean;
  notify: (m: string, bad?: boolean) => void;
}) {
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [expiring, setExpiring] = useState<ExpRow[]>([]);
  const [cat, setCat] = useState("");
  const [minAge, setMinAge] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);
  const [manual, setManual] = useState({ shopId: "", days: "30" });

  const apply = (d: { queue?: QueueRow[]; expiringSoon?: ExpRow[] } | null) => {
    if (!d) return;
    setQueue(d.queue || []);
    setExpiring(d.expiringSoon || []);
  };
  const load = useCallback(async () => {
    const r = await fetch("/api/admin/controls/payments", { cache: "no-store" });
    apply(r.ok ? await r.json() : null);
  }, []);
  useEffect(() => {
    let active = true;
    fetch("/api/admin/controls/payments", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active) apply(d);
      });
    return () => {
      active = false;
    };
  }, []);

  const run = async (reason: string) => {
    if (!pending) return;
    let body: Record<string, unknown>;
    if (pending.kind === "approve" || pending.kind === "reject") {
      body = { action: "verify", source: pending.row.source, id: pending.row.id, decision: pending.kind, reason: reason || undefined };
    } else if (pending.kind === "extend") {
      body = { action: "extend", shopId: pending.shopId, days: pending.days, reason };
    } else if (pending.kind === "suspend") {
      body = { action: "suspend", shopId: pending.shopId, reason };
    } else {
      return;
    }
    const res = await postJson("/api/admin/controls/payments", body);
    setPending(null);
    if (!res.ok) return notify(res.data.error || "नहीं हो सका।", true);
    notify("हो गया ✓");
    await load();
  };

  const cats = [...new Set(queue.map((q) => q.categoryId))];
  const rows = queue.filter((q) => (!cat || q.categoryId === cat) && q.ageDays >= minAge);

  return (
    <div className="space-y-4">
      <Card title={`पेमेंट कतार (${rows.length})`}>
        <div className="grid grid-cols-2 gap-2 max-w-md">
          <select className={input} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="कैटेगरी">
            <option value="">सभी कैटेगरी</option>
            {cats.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select className={input} value={minAge} onChange={(e) => setMinAge(Number(e.target.value))} aria-label="कितने पुराने">
            <option value={0}>सभी</option>
            <option value={1}>1+ दिन पुराने</option>
            <option value={3}>3+ दिन पुराने</option>
          </select>
        </div>
        <ul className="divide-y divide-slate-100">
          {rows.map((q) => (
            <li key={`${q.source}-${q.id}`} className="py-3 flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-[180px]">
                <p className="font-semibold">{q.shopName}</p>
                <p className="text-xs text-slate-600">
                  {q.planId} • ₹{q.amountInr} • UTR {q.utr || "—"} • {q.ageDays} दिन पहले
                </p>
              </div>
              <Pill>{q.source === "plan" ? "मॉड्यूल प्लान" : "₹99 लिस्टिंग"}</Pill>
              <button type="button" className={btnPrimary} onClick={() => setPending({ kind: "approve", row: q })}>सही है</button>
              <button type="button" className={btnDanger} onClick={() => setPending({ kind: "reject", row: q })}>रिजेक्ट</button>
            </li>
          ))}
          {rows.length === 0 && <li className="py-3 text-sm text-slate-500">कोई भुगतान जाँच के लिए बाकी नहीं।</li>}
        </ul>
      </Card>

      <Card title={`7 दिन में खत्म होने वाले (${expiring.length})`}>
        <ul className="divide-y divide-slate-100">
          {expiring.map((e) => (
            <li key={e.shopId} className="py-2.5 flex flex-wrap items-center gap-2">
              <span className="flex-1 min-w-[160px] font-semibold">{e.shopName}</span>
              <span className="text-xs text-slate-600">{dateHi(e.paidUntil)} • {e.daysLeft} दिन बाकी</span>
              {canExtend && (
                <button type="button" className={btn} onClick={() => setPending({ kind: "extend", shopId: e.shopId, shopName: e.shopName, days: 30 })}>
                  30 दिन बढ़ाएँ
                </button>
              )}
            </li>
          ))}
          {expiring.length === 0 && <li className="py-2.5 text-sm text-slate-500">अगले 7 दिन में कोई प्लान खत्म नहीं हो रहा।</li>}
        </ul>
      </Card>

      {canExtend && (
        <Card title="हाथ से प्लान बढ़ाएँ या रोकें">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input className={`${input} sm:col-span-2`} placeholder="दुकान ID (दुकान के पेज से)" value={manual.shopId} onChange={(e) => setManual({ ...manual, shopId: e.target.value.trim() })} />
            <input className={input} inputMode="numeric" value={manual.days} onChange={(e) => setManual({ ...manual, days: e.target.value.replace(/[^\d]/g, "") })} aria-label="दिन" />
            <div className="flex gap-2">
              <button type="button" className={btn} disabled={!manual.shopId || !manual.days} onClick={() => setPending({ kind: "extend", shopId: manual.shopId, shopName: manual.shopId, days: Number(manual.days) })}>बढ़ाएँ</button>
              <button type="button" className={btnDanger} disabled={!manual.shopId} onClick={() => setPending({ kind: "suspend", shopId: manual.shopId, shopName: manual.shopId })}>रोकें</button>
            </div>
          </div>
        </Card>
      )}

      {pending && (
        <ConfirmDialog
          title={
            pending.kind === "approve"
              ? `${pending.row.shopName}: भुगतान सही है?`
              : pending.kind === "reject"
                ? `${pending.row.shopName}: भुगतान रिजेक्ट करें`
                : pending.kind === "extend"
                  ? `${pending.shopName}: प्लान ${pending.days} दिन बढ़ाएँ`
                  : pending.kind === "suspend"
                    ? `${pending.shopName}: प्लान रोकें`
                    : ""
          }
          rows={
            pending.kind === "approve" || pending.kind === "reject"
              ? [{ label: "स्थिति", old: "जाँच बाकी", next: pending.kind === "approve" ? "चालू" : "रिजेक्ट" }]
              : pending.kind === "suspend"
                ? [{ label: "प्लान", old: "चालू", next: "रुका हुआ" }]
                : undefined
          }
          needReason={pending.kind !== "approve"}
          danger={pending.kind === "reject" || pending.kind === "suspend"}
          onCancel={() => setPending(null)}
          onConfirm={run}
        />
      )}
    </div>
  );
}
