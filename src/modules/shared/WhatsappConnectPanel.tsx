"use client";

import { useEffect, useState } from "react";
import type { ModulePanelProps } from "../types";

export function WhatsappConnectPanel({ onToast }: ModulePanelProps) {
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [maskedCfg, setMaskedCfg] = useState<{
    phoneNumberId: string;
    wabaId: string;
    maskedToken: string;
    status: string;
  } | null>(null);
  const [optinsCount, setOptinsCount] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/shop/whatsapp", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setMaskedCfg(d.config || null);
        setOptinsCount(d.optinsCount || 0);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
        <h2 className="text-lg font-bold text-[#0B2454]">💬 WhatsApp जोड़ें (स्वयं का Cloud API खाता)</h2>
        <p className="text-xs text-stone-600">
          Meta के संदेश शुल्क सीधे आपके अपने WhatsApp Business खाते से कटेंगे; मेडिकल कोई शुल्क नहीं लेता। बिना ग्राहक opt-in के कोई संदेश नहीं भेजा जाता।
        </p>

        {maskedCfg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
            <p className="font-bold text-emerald-900">✅ जुड़ा हुआ है (Phone ID: {maskedCfg.phoneNumberId})</p>
            <p>WABA ID: {maskedCfg.wabaId} • Token: {maskedCfg.maskedToken} • Opt-ins: {optinsCount}</p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2">
          <input
            value={phoneNumberId}
            onChange={(e) => setPhoneNumberId(e.target.value)}
            placeholder="Phone Number ID"
            className="min-h-[42px] rounded-xl border border-stone-300 px-3 text-sm"
          />
          <input
            value={wabaId}
            onChange={(e) => setWabaId(e.target.value)}
            placeholder="WABA ID"
            className="min-h-[42px] rounded-xl border border-stone-300 px-3 text-sm"
          />
          <input
            type="password"
            value={accessToken}
            onChange={(e) => setAccessToken(e.target.value)}
            placeholder="Permanent Access Token (एन्क्रिप्टेड सेव होगा)"
            className="min-h-[42px] rounded-xl border border-stone-300 px-3 text-sm"
          />
          <button
            type="button"
            onClick={async () => {
              const res = await fetch("/api/shop/whatsapp", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ phoneNumberId, wabaId, accessToken }),
              });
              const d = (await res.json()) as { config?: typeof maskedCfg; error?: string };
              if (!res.ok) onToast(d.error || "कनेक्ट नहीं हो सका।", "error");
              else {
                setMaskedCfg(d.config || null);
                setAccessToken("");
                onToast("WhatsApp Cloud API सुरक्षित जुड़ गया।");
              }
            }}
            className="min-h-[44px] rounded-xl bg-[#16B83A] text-white text-sm font-bold cursor-pointer"
          >
            WhatsApp खाता सेव करें
          </button>
        </div>
      </div>
    </div>
  );
}
