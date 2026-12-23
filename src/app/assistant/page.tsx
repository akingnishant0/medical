"use client";

import { useEffect, useState, useCallback } from "react";
import { Send, Mic, Camera, Sun, Receipt, BookOpen, Truck } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface SimShop {
  id: string;
  name: string;
  ownerName: string;
  phone: string;
  status: string;
  consentAt: string | null;
}

interface SimWholesaler {
  id: string;
  name: string;
  phone: string;
  area: string;
}

interface Msg {
  id: string;
  direction: "inbound" | "outbound";
  messageType: string;
  body: string;
  createdAt: string;
}

interface SimData {
  shops: SimShop[];
  wholesalers: SimWholesaler[];
  messages: Msg[];
  recentBills: Array<{ id: string; total: number; payment: string; lines: Array<{ itemName: string; quantity: number; lineTotal: number }> }>;
  recentKhata: Array<{ id: string; customerName: string; amount: number; direction: string }>;
  recentOrders: Array<{ id: string; total: number; status: string; lines: Array<{ itemName: string; quantity: number }> }>;
}

export default function AssistantSimulatorPage() {
  const { t } = useI18n();
  const [roleTab, setRoleTab] = useState<"shopkeeper" | "wholesaler">("shopkeeper");
  const [selectedPhone, setSelectedPhone] = useState("919811000001");
  const [data, setData] = useState<SimData | null>(null);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<"text" | "audio" | "image">("text");
  const [sending, setSending] = useState(false);

  const load = useCallback(async (phone: string) => {
    const res = await fetch(`/api/whatsapp/simulate?phone=${encodeURIComponent(phone)}`);
    if (res.ok) {
      setData((await res.json()) as SimData);
    }
  }, []);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      void load(selectedPhone);
    });
    return () => window.cancelAnimationFrame(id);
  }, [selectedPhone, load]);

  const sendMessage = async (textOverride?: string, typeOverride?: "text" | "audio" | "image") => {
    const bodyText = (textOverride ?? input).trim();
    if (!bodyText || sending) return;
    setSending(true);
    try {
      await fetch("/api/whatsapp/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: selectedPhone,
          messageType: typeOverride || mode,
          text: bodyText,
          imageOcrText: (typeOverride || mode) === "image" ? bodyText : undefined,
        }),
      });
      if (!textOverride) setInput("");
      await load(selectedPhone);
    } finally {
      setSending(false);
    }
  };

  const triggerMorningCheckin = async () => {
    const shop = data?.shops.find((s) => s.phone === selectedPhone);
    if (!shop) return;
    setSending(true);
    try {
      await fetch("/api/whatsapp/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "morning_checkin", shopId: shop.id }),
      });
      await load(selectedPhone);
    } finally {
      setSending(false);
    }
  };

  const shopQuickChips = [
    "मैगी खत्म, फॉर्च्यून तेल दस डिब्बे आए",
    "दो मैगी, एक तेल, बीस रुपये वाला बिस्किट, उधार में लिखो रमेश जी",
    "आज फॉर्च्यून का सबसे सस्ता थोक रेट बताओ",
    "ऑर्डर कर दो 2 टिन",
    "हाँ",
    "1",
  ];

  const wholesalerQuickChips = [
    "फॉर्च्यून 15 लीटर टिन 1960, मैगी पेटी 1105, चीनी बोरी 2010",
    "हाँ",
    "नहीं",
  ];

  const activeChips = roleTab === "shopkeeper" ? shopQuickChips : wholesalerQuickChips;

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-emerald-500 to-teal-700 text-white p-5 shadow-lift">
        <div className="absolute inset-0 bg-dots opacity-50" aria-hidden />
        <div className="absolute -right-4 -top-2 text-[6rem] opacity-20 rotate-12 select-none" aria-hidden>🧾</div>
        <div className="relative">
        <h1 className="text-xl sm:text-2xl font-bold leading-snug">
          {t("दुकानदार का WhatsApp सहायक 🤝", "Shopkeeper's WhatsApp assistant 🤝")}
        </h1>
        <p className="text-[13px] text-emerald-50 mt-1 max-w-xl">
          {t(
            "यहाँ आप सीधे वॉइस/टेक्स्ट स्टॉक अपडेट, वॉयस बिलिंग, उधार खाता, सुबह की चेक-इन और थोक रेट टेस्ट कर सकते हैं।",
            "Test voice/text stock updates, billing, khata, morning check-in, and wholesaler rate intake live."
          )}
        </p>

        <div className="flex flex-wrap items-center gap-2 mt-4">
          <button
            onClick={() => {
              setRoleTab("shopkeeper");
              setSelectedPhone("919811000001");
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              roleTab === "shopkeeper" ? "bg-white text-emerald-800 shadow-card" : "bg-white/15 text-white border border-white/30"
            }`}
          >
            {t("दुकानदार", "Shopkeeper")}
          </button>
          <button
            onClick={() => {
              setRoleTab("wholesaler");
              setSelectedPhone("919822000001");
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              roleTab === "wholesaler" ? "bg-white text-emerald-800 shadow-card" : "bg-white/15 text-white border border-white/30"
            }`}
          >
            {t("थोक व्यापारी", "Wholesaler")}
          </button>

          <select
            value={selectedPhone}
            onChange={(e) => setSelectedPhone(e.target.value)}
            className="rounded-xl border border-white/40 px-3 py-1.5 text-xs bg-white text-slate-800 max-w-full"
          >
            {roleTab === "shopkeeper"
              ? data?.shops.map((s) => (
                  <option key={s.id} value={s.phone}>
                    {s.ownerName} — {s.name} ({s.consentAt ? "active" : "needs consent"})
                  </option>
                ))
              : data?.wholesalers.map((w) => (
                  <option key={w.id} value={w.phone}>
                    {w.name} ({w.area})
                  </option>
                ))}
          </select>

          {roleTab === "shopkeeper" && (
            <button
              onClick={triggerMorningCheckin}
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-haldi hover:bg-amber-300 text-amber-950 text-xs font-bold cursor-pointer"
            >
              <Sun className="w-3.5 h-3.5" /> {t("सुबह की चेक-इन ट्रिगर करें", "Trigger Morning Check-in")}
            </button>
          )}
        </div>
      </div>

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Chat Window */}
        <div className="lg:col-span-2 flex flex-col rounded-[1.75rem] overflow-hidden border border-line shadow-card bg-[#EFEAE2] min-h-[480px]">
          <div className="bg-[#075E54] text-white px-4 py-3 flex items-center gap-3 text-xs font-semibold">
            <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#0A5A72] to-[#0FA67A] flex items-center justify-center text-base font-bold" aria-hidden>+</span>
            <span className="flex-1 min-w-0">
              <span className="block text-[14px]">{t("मेडिकल सहायक", "Medical Assistant")}</span>
              <span className="block text-[11px] font-normal text-emerald-100">{sending ? t("लिख रहा है…", "typing…") : t("ऑनलाइन", "online")}</span>
            </span>
            <span className="opacity-70 font-mono text-[11px]">{selectedPhone}</span>
          </div>

          <div className="flex-1 p-3 space-y-2.5 overflow-y-auto max-h-[380px]">
            {data?.messages.length === 0 && (
              <div className="text-center text-xs text-slate-500 py-8">
                {t("बात शुरू करने के लिए नीचे से कोई संदेश भेजें।", "Send a message below to start.")}
              </div>
            )}
            {data?.messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.direction === "inbound" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed whitespace-pre-wrap shadow-xs ${
                    m.direction === "inbound"
                      ? "bg-[#D9FDD3] text-slate-900 rounded-tr-xs"
                      : "bg-white text-slate-900 rounded-tl-xs"
                  }`}
                >
                  {m.messageType === "audio" && (
                    <div className="text-[10px] text-teal-800 font-semibold mb-0.5 flex items-center gap-1">
                      <Mic className="w-3 h-3" /> वॉइस नोट (STT)
                    </div>
                  )}
                  {m.messageType === "image" && (
                    <div className="text-[10px] text-teal-700 font-semibold mb-0.5 flex items-center gap-1">
                      <Camera className="w-3 h-3" /> रेट लिस्ट फ़ोटो (OCR)
                    </div>
                  )}
                  {m.body}
                </div>
              </div>
            ))}
          </div>

          {/* Quick chips */}
          <div className="px-3 py-2 bg-[#F7F3EE] border-t border-slate-200 flex gap-1.5 overflow-x-auto">
            {activeChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => sendMessage(chip, mode)}
                className="text-[12px] bg-white border border-emerald-200 text-emerald-900 hover:border-emerald-500 rounded-full px-3 py-1.5 whitespace-nowrap cursor-pointer font-medium"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="bg-white p-2 flex items-center gap-2 border-t border-slate-200"
          >
            <div className="flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
              {(["text", "audio", "image"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  title={m}
                  className={`p-1.5 rounded text-xs cursor-pointer ${
                    mode === m ? "bg-[#075E54] text-white" : "text-slate-500"
                  }`}
                >
                  {m === "text" ? "Aa" : m === "audio" ? <Mic className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                </button>
              ))}
            </div>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                mode === "audio"
                  ? t("बोला हुआ संदेश लिखें (Mock STT)...", "Simulated voice transcript...")
                  : mode === "image"
                    ? t("फ़ोटो रेट लिस्ट का टेक्स्ट लिखें...", "Simulated rate-list photo text...")
                    : t("हिंदी या Hinglish में संदेश लिखें...", "Type in Hindi or Hinglish...")
              }
              className="flex-1 min-w-0 text-[14px] rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={sending}
              className="w-11 h-11 rounded-full bg-[#128C7E] hover:bg-[#075E54] text-white cursor-pointer flex items-center justify-center shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Side Live Ledger (Private to this shop) */}
        <div className="space-y-3">
          <div className="bg-white rounded-3xl border border-line shadow-card p-4">
            <div className="flex items-center gap-1.5 font-bold text-[13px] text-slate-800 mb-2">
              <Receipt className="w-4 h-4 text-teal-600" />
              {t("ताज़ा बिल (निजी)", "Recent Bills (Private)")}
            </div>
            {data?.recentBills.length ? (
              <div className="space-y-2 text-xs">
                {data.recentBills.map((b) => (
                  <div key={b.id} className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="flex justify-between font-semibold">
                      <span>#{b.id}</span>
                      <span>₹{b.total} ({b.payment})</span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {b.lines.map((l) => `${l.itemName} × ${l.quantity}`).join(", ")}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">{t("कोई बिल नहीं।", "No bills yet.")}</p>
            )}
          </div>

          <div className="bg-white rounded-3xl border border-line shadow-card p-4">
            <div className="flex items-center gap-1.5 font-bold text-[13px] text-slate-800 mb-2">
              <BookOpen className="w-4 h-4 text-teal-700" />
              {t("उधार खाता (निजी)", "Khata Ledger (Private)")}
            </div>
            {data?.recentKhata.length ? (
              <div className="space-y-1.5 text-xs">
                {data.recentKhata.map((k) => (
                  <div key={k.id} className="flex justify-between p-2 rounded-lg bg-teal-50/60 border border-teal-100">
                    <span>{k.customerName}</span>
                    <span className="font-bold text-teal-900">₹{k.amount}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">{t("कोई उधार प्रविष्टि नहीं।", "No khata entries.")}</p>
            )}
          </div>

          <div className="bg-white rounded-3xl border border-line shadow-card p-4">
            <div className="flex items-center gap-1.5 font-bold text-[13px] text-slate-800 mb-2">
              <Truck className="w-4 h-4 text-amber-700" />
              {t("थोक ऑर्डर", "Wholesale Orders")}
            </div>
            {data?.recentOrders.length ? (
              <div className="space-y-1.5 text-xs">
                {data.recentOrders.map((o) => (
                  <div key={o.id} className="flex justify-between p-2 rounded-lg bg-amber-50/60 border border-amber-200">
                    <span>{o.lines.map((l) => `${l.itemName} × ${l.quantity}`).join(", ")}</span>
                    <span className="font-bold">₹{o.total}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">{t("कोई ऑर्डर नहीं।", "No orders yet.")}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
