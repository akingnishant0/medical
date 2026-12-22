"use client";

import { useEffect, useState } from "react";
import type { ModulePanelProps } from "../types";

export function ShopApiPanel({ shop, onUpdateProfile, onToast, saving }: ModulePanelProps) {
  const existingMarg = (shop.profile?.margErp as { companyCode?: string; branchCode?: string; gstin?: string } | undefined) || {};
  const [margCompany, setMargCompany] = useState(existingMarg.companyCode || "");
  const [margBranch, setMargBranch] = useState(existingMarg.branchCode || "");
  const [margGstin, setMargGstin] = useState(existingMarg.gstin || "");
  const [keys, setKeys] = useState<Array<{ id: string; name: string; prefix: string; scopes: string[]; lastUsedAt?: string | null; revokedAt?: string | null }>>([]);
  const [webhooks, setWebhooks] = useState<Array<{ id: string; url: string; events: string[]; active: boolean }>>([]);
  const [deliveries, setDeliveries] = useState<Array<{ id: string; event: string; statusCode: number | null; attempt: number; createdAt: string }>>([]);
  const [keyName, setKeyName] = useState("");
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [whUrl, setWhUrl] = useState("");
  const [newWhSecret, setNewWhSecret] = useState<string | null>(null);

  const load = async () => {
    const [kr, wr] = await Promise.all([
      fetch("/api/shop/api-keys", { cache: "no-store" }),
      fetch("/api/shop/webhooks", { cache: "no-store" }),
    ]);
    if (kr.ok) {
      const kd = (await kr.json()) as { keys?: typeof keys };
      setKeys(kd.keys || []);
    }
    if (wr.ok) {
      const wd = (await wr.json()) as { webhooks?: typeof webhooks; deliveries?: typeof deliveries };
      setWebhooks(wd.webhooks || []);
      setDeliveries(wd.deliveries || []);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/shop/api-keys", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/shop/webhooks", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ]).then(([kd, wd]) => {
      if (!active) return;
      if (kd) setKeys((kd as { keys?: typeof keys }).keys || []);
      if (wd) {
        setWebhooks((wd as { webhooks?: typeof webhooks }).webhooks || []);
        setDeliveries((wd as { deliveries?: typeof deliveries }).deliveries || []);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h2 className="text-lg font-bold text-[#0A5A72]">🔑 Shop API Keys</h2>
        {newRawKey && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs space-y-1">
            <p className="font-bold text-amber-950">यह API Key केवल एक बार दिख रही है — सुरक्षित सहेजें:</p>
            <code className="block break-all font-mono font-bold text-slate-900">{newRawKey}</code>
          </div>
        )}
        <div className="flex gap-2">
          <input
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            placeholder="Key नाम (जैसे CRM Sync)"
            className="flex-1 min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
          <button
            type="button"
            onClick={async () => {
              const res = await fetch("/api/shop/api-keys", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  name: keyName || "API Key",
                  scopes: ["leads:write", "leads:read", "bookings:read", "menu:read", "stock:read", "stock:write", "billing:read"],
                }),
              });
              const d = (await res.json()) as { rawKey?: string; error?: string };
              if (!res.ok) onToast(d.error || "Key नहीं बन सकी।", "error");
              else {
                setNewRawKey(d.rawKey || null);
                setKeyName("");
                await load();
              }
            }}
            className="min-h-[42px] px-4 rounded-xl bg-[#0A5A72] text-white text-xs font-bold cursor-pointer"
          >
            + नई Key बनाएँ
          </button>
        </div>

        <div className="space-y-2">
          {keys.map((k) => (
            <div key={k.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <p className="font-bold">
                  {k.name} (dyk_{k.prefix}••••)
                </p>
                <p className="text-slate-500">
                  {k.scopes.join(", ")} • {k.revokedAt ? "रद्द" : k.lastUsedAt ? `अंतिम उपयोग: ${k.lastUsedAt.slice(0, 16)}` : "अभी उपयोग नहीं"}
                </p>
              </div>
              {!k.revokedAt && (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/shop/api-keys?id=${encodeURIComponent(k.id)}`, { method: "DELETE" });
                    await load();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-bold cursor-pointer"
                >
                  रद्द करें
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="text-base font-bold text-[#0A5A72]">🪝 Webhooks (HTTPS)</h3>
        {newWhSecret && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs">
            <p className="font-bold">HMAC Secret (केवल एक बार):</p>
            <code className="font-mono font-bold break-all">{newWhSecret}</code>
          </div>
        )}
        <div className="flex gap-2">
          <input
            value={whUrl}
            onChange={(e) => setWhUrl(e.target.value)}
            placeholder="https://example.com/webhook"
            className="flex-1 min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
          <button
            type="button"
            onClick={async () => {
              const res = await fetch("/api/shop/webhooks", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  url: whUrl,
                  events: ["lead.created", "booking.created", "booking.updated", "order.billed"],
                }),
              });
              const d = (await res.json()) as { secret?: string; error?: string };
              if (!res.ok) onToast(d.error || "Webhook नहीं जुड़ सका।", "error");
              else {
                setNewWhSecret(d.secret || null);
                setWhUrl("");
                await load();
              }
            }}
            className="min-h-[42px] px-4 rounded-xl bg-[#0FA67A] text-white text-xs font-bold cursor-pointer"
          >
            + जोड़ें
          </button>
        </div>

        {webhooks.map((w) => (
          <div key={w.id} className="p-2.5 rounded-xl border border-slate-200 flex justify-between text-xs">
            <span className="truncate">{w.url}</span>
            <button
              type="button"
              onClick={async () => {
                await fetch(`/api/shop/webhooks?id=${encodeURIComponent(w.id)}`, { method: "DELETE" });
                await load();
              }}
              className="text-rose-700 font-bold"
            >
              हटाएँ
            </button>
          </div>
        ))}

        {deliveries.length > 0 && (
          <div className="text-[11px] text-slate-600 space-y-1 pt-2 border-t border-slate-100">
            <p className="font-bold">हाल की डिलीवरी:</p>
            {deliveries.slice(0, 5).map((d) => (
              <p key={d.id}>
                • {d.event} → HTTP {d.statusCode ?? "err"} (attempt {d.attempt})
              </p>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#0A5A72]">🧾 Marg ERP — GST Billing व स्टॉक सिंक</h3>
            <p className="text-xs text-slate-600">
              अपने Marg ERP GST Billing सॉफ़्टवेयर को ऊपर दी गई Shop API Key से जोड़ें — स्टॉक पुश और GST बिल CSV/JSON एक्सपोर्ट दोनों उपलब्ध हैं।
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold">
            Zero Extra Fee
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Marg Company Code</label>
            <input
              value={margCompany}
              onChange={(e) => setMargCompany(e.target.value)}
              placeholder="जैसे: MARG01"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Branch Code</label>
            <input
              value={margBranch}
              onChange={(e) => setMargBranch(e.target.value)}
              placeholder="जैसे: MAIN"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN (वैकल्पिक)</label>
            <input
              value={margGstin}
              onChange={(e) => setMargGstin(e.target.value.toUpperCase())}
              placeholder="09AAAAA0000A1Z5"
              maxLength={15}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm font-mono"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            const ok = await onUpdateProfile({
              margErp: {
                companyCode: margCompany.trim(),
                branchCode: margBranch.trim(),
                gstin: margGstin.trim().toUpperCase(),
              },
            });
            if (ok) onToast("Marg ERP कॉन्फ़िगरेशन सेव हो गया!", "success");
          }}
          className="min-h-[42px] px-4 rounded-xl bg-[#0A5A72] hover:bg-[#074457] text-white text-xs font-bold cursor-pointer"
        >
          {saving ? "सेव हो रहा है..." : "Marg ERP सेटिंग सेव करें"}
        </button>
      </div>

      <div className="bg-slate-900 text-slate-100 rounded-2xl p-4 text-xs font-mono space-y-1 overflow-x-auto">
        <p className="font-bold text-emerald-300"># cURL उदाहरण (Marg ERP / CRM Sync)</p>
        <p>curl -H &quot;x-api-key: YOUR_KEY&quot; https://your-domain/api/v1/bills?format=csv</p>
        <p>curl -X POST -H &quot;x-api-key: YOUR_KEY&quot; -H &quot;Content-Type: application/json&quot; -d &apos;&#123;&quot;items&quot;:[&#123;&quot;itemName&quot;:&quot;Dolo 650&quot;,&quot;qty&quot;:20,&quot;rate&quot;:30&#125;]&#125;&apos; https://your-domain/api/v1/stock</p>
        <p>curl -H &quot;x-api-key: YOUR_KEY&quot; https://your-domain/api/v1/leads</p>
      </div>
    </div>
  );
}
