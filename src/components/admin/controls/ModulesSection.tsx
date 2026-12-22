"use client";

import { useEffect, useState } from "react";
import { Card, ConfirmDialog, Pill, btn, btnDanger, input, postJson } from "./shared";

interface ModRow {
  moduleId: string;
  status: "on" | "off" | "locked";
  reason: "default" | "plan" | "flag" | "shop" | "admin";
  adminReason?: string | null;
}
const STATUS_HI = { on: "चालू", off: "बंद", locked: "लॉक" } as const;
const REASON_HI = { default: "शुरू से", plan: "प्लान", flag: "फ़्लैग", shop: "दुकान की सेटिंग", admin: "एडमिन" } as const;

export function ModulesSection({
  shopId,
  canEdit,
  notify,
}: {
  shopId: string;
  canEdit: boolean;
  notify: (m: string, bad?: boolean) => void;
}) {
  const [idInput, setIdInput] = useState(shopId);
  const [data, setData] = useState<{ shopId: string; shopName: string; modules: ModRow[] } | null>(null);
  const [pending, setPending] = useState<{ moduleId: string; enabled: boolean } | null>(null);

  const load = async (id: string) => {
    if (!id) return;
    const r = await fetch(`/api/admin/controls/modules?shopId=${encodeURIComponent(id)}`, { cache: "no-store" });
    if (!r.ok) {
      setData(null);
      return notify("दुकान नहीं मिली।", true);
    }
    setData(await r.json());
  };

  useEffect(() => {
    let active = true;
    if (shopId) {
      fetch(`/api/admin/controls/modules?shopId=${encodeURIComponent(shopId)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (active && d) setData(d);
        });
    }
    return () => {
      active = false;
    };
  }, [shopId]);

  const run = async (reason: string) => {
    if (!pending || !data) return;
    const res = await postJson("/api/admin/controls/modules", { shopId: data.shopId, ...pending, reason });
    setPending(null);
    if (!res.ok) return notify(res.data.error || "नहीं हो सका।", true);
    notify("मॉड्यूल बदला ✓");
    await load(data.shopId);
  };

  return (
    <div className="space-y-4">
      <Card title="दुकान चुनें">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void load(idInput);
          }}
        >
          <input className={input} placeholder="दुकान ID (कैटेगरी टैब में दुकान खोलें)" value={idInput} onChange={(e) => setIdInput(e.target.value.trim())} />
          <button type="submit" className={btn}>देखें</button>
        </form>
      </Card>
      {data && (
        <Card title={`${data.shopName}: मॉड्यूल`}>
          {!canEdit && <Pill tone="warn">मॉड्यूल सिर्फ़ मालिक बदल सकते हैं</Pill>}
          <ul className="divide-y divide-stone-100">
            {data.modules.map((m) => (
              <li key={m.moduleId} className="py-2.5 flex flex-wrap items-center gap-2">
                <span className="flex-1 min-w-[140px] font-semibold">{m.moduleId}</span>
                <Pill tone={m.status === "on" ? "good" : m.status === "locked" ? "warn" : "neutral"}>{STATUS_HI[m.status]}</Pill>
                <span className="text-xs text-stone-500">
                  क्यों: {REASON_HI[m.reason]}
                  {m.adminReason ? ` (${m.adminReason})` : ""}
                </span>
                {canEdit && m.reason !== "admin" && (
                  <button type="button" className={btnDanger} onClick={() => setPending({ moduleId: m.moduleId, enabled: false })}>
                    एडमिन से बंद
                  </button>
                )}
                {canEdit && m.reason === "admin" && (
                  <button type="button" className={btn} onClick={() => setPending({ moduleId: m.moduleId, enabled: true })}>
                    एडमिन रोक हटाएँ
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {pending && (
        <ConfirmDialog
          title={pending.enabled ? `${pending.moduleId}: एडमिन रोक हटाएँ` : `${pending.moduleId}: इस दुकान के लिए बंद करें`}
          rows={[{ label: "मॉड्यूल", old: pending.enabled ? "एडमिन से बंद" : "दुकान के हिसाब से", next: pending.enabled ? "दुकान के हिसाब से" : "एडमिन से बंद" }]}
          needReason
          danger={!pending.enabled}
          onCancel={() => setPending(null)}
          onConfirm={run}
        />
      )}
    </div>
  );
}
