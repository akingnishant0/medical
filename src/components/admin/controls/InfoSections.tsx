"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, ConfirmDialog, Pill, btn, btnDanger, dateHi, postJson } from "./shared";

function useJson<T>(url: string): [T | null, () => Promise<void>] {
  const [data, setData] = useState<T | null>(null);
  const reload = useCallback(async () => {
    const r = await fetch(url, { cache: "no-store" });
    setData(r.ok ? ((await r.json()) as T) : null);
  }, [url]);
  useEffect(() => {
    let active = true;
    fetch(url, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active) setData(d as T | null);
      });
    return () => {
      active = false;
    };
  }, [url]);
  return [data, reload];
}

export function FlagsSection() {
  const [data] = useJson<{
    noteHi: string;
    flags: Array<{ key: string; labelHi: string; enabled: boolean }>;
    warnings: Array<{ keys: string[]; messageHi: string }>;
  }>("/api/admin/controls/flags");
  return (
    <div className="space-y-4">
      {(data?.warnings || []).map((w) => (
        <div key={w.messageHi} className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-sm text-amber-950">
          ⚠️ {w.messageHi}
        </div>
      ))}
      <Card title="फ़ीचर फ़्लैग (सिर्फ़ देखने के लिए)" right={<Pill tone="warn">{data?.noteHi || "Vercel में बदलें"}</Pill>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-stone-500">
                <th className="py-1.5 font-semibold">फ़्लैग</th>
                <th className="py-1.5 font-semibold">काम</th>
                <th className="py-1.5 font-semibold">अभी</th>
              </tr>
            </thead>
            <tbody>
              {(data?.flags || []).map((f) => (
                <tr key={f.key} className="border-t border-stone-100">
                  <td className="py-2 pr-2 font-mono text-xs break-all">{f.key}</td>
                  <td className="py-2 pr-2">{f.labelHi}</td>
                  <td className="py-2">
                    <Pill tone={f.enabled ? "good" : "neutral"}>{f.enabled ? "चालू" : "बंद"}</Pill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

interface ModerationData {
  reviews: Array<{ id: string; shopName: string; rating: number; comment: string | null; hidden: boolean; createdAt: string }>;
  documentsPending: number;
  unclaimedListings: number;
  bookingsByDay: Array<{ day: string; categoryId: string; count: number }>;
  recentBookings: Array<{ id: string; shopName: string; kind: string; status: string; day: string; phoneMasked: string }>;
  todo: Record<string, string>;
}

export function ModerationSection({ notify, onOpenLegacyDocs }: { notify: (m: string, bad?: boolean) => void; onOpenLegacyDocs: () => void }) {
  const [data, reload] = useJson<ModerationData>("/api/admin/controls/moderation");
  const [pending, setPending] = useState<{ id: string; hide: boolean } | null>(null);

  const run = async (reason: string) => {
    if (!pending) return;
    const res = await postJson("/api/admin/controls/moderation", {
      action: pending.hide ? "hide_review" : "unhide_review",
      reviewId: pending.id,
      reason,
    });
    setPending(null);
    if (!res.ok) return notify(res.data.error || "नहीं हो सका।", true);
    notify("रिव्यू अपडेट ✓");
    await reload();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Card title="दस्तावेज़ जाँच बाकी">
          <p className="text-2xl font-bold">{data?.documentsPending ?? "—"}</p>
          <button type="button" className={btn} onClick={onOpenLegacyDocs}>दस्तावेज़ टैब खोलें</button>
        </Card>
        <Card title="अनक्लेम्ड लिस्टिंग">
          <p className="text-2xl font-bold">{data?.unclaimedListings ?? "—"}</p>
          <p className="text-xs text-stone-500">क्लेम की कतार अभी कोड में नहीं है।</p>
        </Card>
      </div>
      <Card title="रिव्यू">
        <ul className="divide-y divide-stone-100">
          {(data?.reviews || []).map((r) => (
            <li key={r.id} className="py-2.5 flex flex-wrap items-start gap-2">
              <div className="flex-1 min-w-[180px]">
                <p className="font-semibold">{r.shopName} • {"★".repeat(r.rating)}</p>
                {r.comment && <p className="text-sm text-stone-700 break-words">{r.comment}</p>}
                <p className="text-xs text-stone-500">{dateHi(r.createdAt)}</p>
              </div>
              {r.hidden && <Pill tone="warn">छिपा</Pill>}
              <button type="button" className={r.hidden ? btn : btnDanger} onClick={() => setPending({ id: r.id, hide: !r.hidden })}>
                {r.hidden ? "फिर दिखाएँ" : "छिपाएँ"}
              </button>
            </li>
          ))}
          {data && data.reviews.length === 0 && <li className="py-2.5 text-sm text-stone-500">अभी कोई रिव्यू नहीं।</li>}
        </ul>
      </Card>
      <Card title="बुकिंग (पिछले 14 दिन, सिर्फ़ गिनती)">
        <ul className="text-sm space-y-1">
          {(data?.bookingsByDay || []).map((b) => (
            <li key={`${b.day}-${b.categoryId}`}>{dateHi(b.day)} • {b.categoryId}: {b.count}</li>
          ))}
          {data && data.bookingsByDay.length === 0 && <li className="text-stone-500">कोई बुकिंग नहीं।</li>}
        </ul>
        <details>
          <summary className="cursor-pointer text-sm font-semibold">हाल की बुकिंग (फ़ोन छिपा हुआ)</summary>
          <ul className="text-xs space-y-1 mt-2">
            {(data?.recentBookings || []).map((b) => (
              <li key={b.id}>{dateHi(b.day)} • {b.shopName} • {b.kind} • {b.status} • {b.phoneMasked}</li>
            ))}
          </ul>
        </details>
      </Card>
      <Card title="अभी बाकी कतारें">
        <ul className="text-sm list-disc pl-5 space-y-1 text-stone-600">
          {Object.values(data?.todo || {}).map((t) => (
            <li key={t}>{t.replace(/^TODO:\s*/, "")}</li>
          ))}
        </ul>
      </Card>
      {pending && (
        <ConfirmDialog
          title={pending.hide ? "रिव्यू छिपाएँ" : "रिव्यू फिर दिखाएँ"}
          rows={[{ label: "रिव्यू", old: pending.hide ? "दिख रहा" : "छिपा", next: pending.hide ? "छिपा" : "दिख रहा" }]}
          needReason
          danger={pending.hide}
          onCancel={() => setPending(null)}
          onConfirm={run}
        />
      )}
    </div>
  );
}

interface IntegrationRow {
  shopId: string;
  shopName: string;
  whatsappStatus: "not_connected" | "connected" | "error";
  whatsappLastInboundAt: string | null;
  activeApiKeys: number;
  webhookFailures: number;
  apiDisabledByAdmin: boolean;
  whatsappDisabledByAdmin: boolean;
}

export function IntegrationsSection({ canEdit, notify }: { canEdit: boolean; notify: (m: string, bad?: boolean) => void }) {
  const [data, reload] = useJson<{ rows: IntegrationRow[] }>("/api/admin/controls/integrations");
  const [pending, setPending] = useState<{ shopId: string; integration: "shop_api" | "whatsapp_api"; enabled: boolean; label: string } | null>(null);
  const run = async (reason: string) => {
    if (!pending) return;
    const res = await postJson("/api/admin/controls/integrations", { ...pending, label: undefined, reason });
    setPending(null);
    if (!res.ok) return notify(res.data.error || "नहीं हो सका।", true);
    notify("बदल गया ✓");
    await reload();
  };
  const WA = { not_connected: "नहीं जुड़ा", connected: "जुड़ा", error: "गड़बड़" } as const;
  return (
    <div className="space-y-4">
      <Card title="इंटीग्रेशन (API keys और टोकन कभी नहीं दिखते)">
        <ul className="divide-y divide-stone-100">
          {(data?.rows || []).map((r) => (
            <li key={r.shopId} className="py-3 space-y-2">
              <p className="font-semibold">{r.shopName}</p>
              <p className="text-xs text-stone-600">
                WhatsApp: {WA[r.whatsappStatus]} • आख़िरी संदेश {dateHi(r.whatsappLastInboundAt)} • चालू API keys {r.activeApiKeys} • वेबहुक फ़ेल {r.webhookFailures}
              </p>
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={r.apiDisabledByAdmin ? btn : btnDanger} onClick={() => setPending({ shopId: r.shopId, integration: "shop_api", enabled: r.apiDisabledByAdmin, label: `${r.shopName}: API` })}>
                    {r.apiDisabledByAdmin ? "API फिर चालू" : "API बंद करें"}
                  </button>
                  <button type="button" className={r.whatsappDisabledByAdmin ? btn : btnDanger} onClick={() => setPending({ shopId: r.shopId, integration: "whatsapp_api", enabled: r.whatsappDisabledByAdmin, label: `${r.shopName}: WhatsApp` })}>
                    {r.whatsappDisabledByAdmin ? "WhatsApp फिर चालू" : "WhatsApp बंद करें"}
                  </button>
                </div>
              )}
            </li>
          ))}
          {data && data.rows.length === 0 && <li className="py-3 text-sm text-stone-500">किसी दुकान ने अभी API या WhatsApp नहीं जोड़ा।</li>}
        </ul>
      </Card>
      {pending && (
        <ConfirmDialog
          title={pending.label}
          rows={[{ label: "स्थिति", old: pending.enabled ? "एडमिन से बंद" : "चालू", next: pending.enabled ? "चालू" : "एडमिन से बंद" }]}
          needReason
          danger={!pending.enabled}
          onCancel={() => setPending(null)}
          onConfirm={run}
        />
      )}
    </div>
  );
}

export function LeadsSection() {
  const [data] = useJson<{ total: number; cells: Array<{ categoryId: string; stage: string; count: number }> }>("/api/admin/controls/leads");
  return (
    <Card title={`लीड (कुल ${data?.total ?? 0}, सिर्फ़ गिनती)`}>
      <ul className="text-sm space-y-1">
        {(data?.cells || []).map((c) => (
          <li key={`${c.categoryId}-${c.stage}`}>{c.categoryId} • {c.stage}: {c.count}</li>
        ))}
        {data && data.cells.length === 0 && <li className="text-stone-500">अभी कोई लीड नहीं।</li>}
      </ul>
    </Card>
  );
}
