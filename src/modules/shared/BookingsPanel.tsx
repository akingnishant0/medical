"use client";

import { useCallback, useEffect, useState } from "react";
import { Phone, MessageCircle, CheckCircle2, XCircle, Clock } from "lucide-react";
import type { ModulePanelProps } from "../types";
import type { ShopBooking } from "@/lib/types";

const STATUS_LABEL_HI: Record<string, string> = {
  requested: "नया अनुरोध",
  confirmed: "पक्का",
  rescheduled: "नया समय",
  cancelled_by_shop: "रद्द (दुकान)",
  cancelled_by_customer: "रद्द (ग्राहक)",
  completed: "पूरा हुआ",
  no_show: "नहीं आए",
};

export function BookingsPanel({ shop, categoryConfig, onUpdateProfile, onToast }: ModulePanelProps) {
  const [view, setView] = useState<"new" | "today" | "upcoming" | "past">("new");
  const [bookings, setBookings] = useState<ShopBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastWaUrl, setLastWaUrl] = useState<string | null>(null);

  const bookingEnabled = Boolean(shop.profile?.bookingEnabled);
  const bookingPausedToday = Boolean(shop.profile?.bookingPausedToday);
  const isLab = categoryConfig.id === "health" && shop.profile?.facilityType === "lab";
  const [windows, setWindows] = useState<Array<{ label: string; start: string; end: string }>>(() =>
    Array.isArray(shop.profile?.windows) && (shop.profile.windows as unknown[]).length > 0
      ? (shop.profile.windows as Array<{ label: string; start: string; end: string }>)
      : [
          { label: "सुबह 7–10", start: "07:00", end: "10:00" },
          { label: "दोपहर 12–3", start: "12:00", end: "15:00" },
        ]
  );
  const [newWinLabel, setNewWinLabel] = useState("");
  const [newWinStart, setNewWinStart] = useState("08:00");
  const [newWinEnd, setNewWinEnd] = useState("11:00");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/shop/bookings?view=${view}`, { cache: "no-store" });
      if (res.ok) {
        const d = (await res.json()) as { bookings?: ShopBooking[] };
        setBookings(d.bookings || []);
      }
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        const res = await fetch(`/api/shop/bookings?view=${view}`, { cache: "no-store" });
        if (active && res.ok) {
          const d = (await res.json()) as { bookings?: ShopBooking[] };
          setBookings(d.bookings || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void run();
    const timer = setInterval(() => {
      void run();
    }, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [view]);

  const act = async (
    id: string,
    action: "confirm" | "reschedule" | "cancel" | "complete" | "no_show",
    extra?: { reason?: "unavailable" | "full" | "other"; proposedDate?: string; proposedSlot?: string }
  ) => {
    try {
      const res = await fetch(`/api/shop/bookings/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const d = (await res.json()) as { ok?: boolean; error?: string; waUrl?: string };
      if (!res.ok || !d.ok) {
        onToast(d.error || "कार्रवाई विफल रही।", "error");
        return;
      }
      if (d.waUrl) setLastWaUrl(d.waUrl);
      onToast("बुकिंग अपडेट हो गई।");
      await load();
    } catch {
      onToast("नेटवर्क समस्या आई।", "error");
    }
  };

  return (
    <div className="space-y-4">
      {/* Header + Controls */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-stone-900">
            {isLab ? "🧪 सैंपल कलेक्शन" : categoryConfig.bookingSpec?.dashboardLabelHi || "बुकिंग"}
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onUpdateProfile({ bookingEnabled: !bookingEnabled })}
              className={`min-h-[44px] px-3.5 rounded-xl text-sm font-bold ${
                bookingEnabled ? "bg-emerald-600 text-white" : "bg-stone-200 text-stone-800"
              }`}
            >
              {bookingEnabled ? "ऑनलाइन बुकिंग चालू ✓" : "ऑनलाइन बुकिंग बंद"}
            </button>
            <button
              type="button"
              onClick={() => onUpdateProfile({ bookingPausedToday: !bookingPausedToday })}
              className={`min-h-[44px] px-3.5 rounded-xl text-sm font-bold ${
                bookingPausedToday ? "bg-red-600 text-white" : "bg-stone-100 text-stone-800"
              }`}
            >
              {bookingPausedToday ? "आज बुकिंग बंद है" : "आज बुकिंग बंद करें"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "new", label: "नए" },
              { id: "today", label: "आज" },
              { id: "upcoming", label: "आने वाले" },
              { id: "past", label: "पूरे" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setView(t.id)}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-bold ${
                view === t.id ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {isLab && (
        <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2.5">
          <p className="text-sm font-bold text-stone-900">कलेक्शन समय विंडो (Collection Windows)</p>
          <div className="space-y-1.5">
            {windows.map((w, idx) => (
              <div key={idx} className="flex items-center justify-between text-xs bg-stone-50 px-3 py-2 rounded-xl">
                <span className="font-semibold">
                  {w.label} ({w.start}–{w.end})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = windows.filter((_, i) => i !== idx);
                    setWindows(next);
                    void onUpdateProfile({ windows: next });
                  }}
                  className="text-red-600 font-bold"
                >
                  हटाएँ
                </button>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              value={newWinLabel}
              onChange={(e) => setNewWinLabel(e.target.value)}
              placeholder="लेबल (जैसे सुबह 7–10)"
              className="min-h-[40px] rounded-xl border border-stone-300 px-3 text-xs"
            />
            <input
              type="time"
              value={newWinStart}
              onChange={(e) => setNewWinStart(e.target.value)}
              className="min-h-[40px] rounded-xl border border-stone-300 px-3 text-xs"
            />
            <input
              type="time"
              value={newWinEnd}
              onChange={(e) => setNewWinEnd(e.target.value)}
              className="min-h-[40px] rounded-xl border border-stone-300 px-3 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!newWinLabel.trim()) return;
                const next = [...windows, { label: newWinLabel.trim(), start: newWinStart, end: newWinEnd }];
                setWindows(next);
                setNewWinLabel("");
                void onUpdateProfile({ windows: next });
              }}
              className="min-h-[40px] rounded-xl bg-stone-900 text-white text-xs font-bold"
            >
              + विंडो जोड़ें
            </button>
          </div>
        </div>
      )}

      {lastWaUrl && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-emerald-950">ग्राहक को WhatsApp पर सूचित करें:</span>
          <a
            href={lastWaUrl}
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white font-bold text-sm inline-flex items-center gap-1.5"
          >
            <MessageCircle className="w-4 h-4" /> WhatsApp खोलें
          </a>
        </div>
      )}

      {loading ? (
        <div className="space-y-2.5">
          {[1, 2].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-stone-100 animate-pulse" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center space-y-1.5">
          <p className="text-base font-semibold text-stone-800">इस टैब में कोई बुकिंग नहीं है</p>
          <p className="text-sm text-stone-500">जब ग्राहक नया समय बुक करेंगे, तो वह यहाँ दिखेगा।</p>
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => (
            <div key={b.id} className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-base font-bold text-stone-900">{b.contactName}</p>
                  <p className="text-sm text-stone-600">
                    {b.resourceNameSnapshot ? `${b.resourceNameSnapshot} • ` : ""}
                    {b.bookingDate || ""} {b.slotStart || b.windowLabel || ""}
                  </p>
                  {b.locality && (
                    <p className="text-xs text-stone-500 mt-0.5">
                      📍 {b.locality} {b.landmark ? `(${b.landmark})` : ""}
                    </p>
                  )}
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-stone-100 text-stone-800">
                  {STATUS_LABEL_HI[b.status] || b.status}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={`tel:${b.contactPhone}`}
                  className="min-h-[48px] px-4 rounded-xl bg-emerald-600 text-white font-bold text-sm inline-flex items-center gap-1.5"
                >
                  <Phone className="w-4 h-4" /> कॉल करें
                </a>
                {b.status === "requested" && (
                  <button
                    type="button"
                    onClick={() => act(b.id, "confirm")}
                    className="min-h-[48px] px-4 rounded-xl bg-stone-900 text-white font-bold text-sm inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" /> पक्का करें
                  </button>
                )}
                {["requested", "confirmed"].includes(b.status) && (
                  <button
                    type="button"
                    onClick={() => act(b.id, "cancel", { reason: "unavailable" })}
                    className="min-h-[48px] px-4 rounded-xl bg-red-50 text-red-800 font-bold text-sm inline-flex items-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" /> रद्द करें
                  </button>
                )}
                {view === "today" && ["confirmed", "rescheduled"].includes(b.status) && (
                  <>
                    <button
                      type="button"
                      onClick={() => act(b.id, "complete")}
                      className="min-h-[48px] px-4 rounded-xl bg-sky-50 text-sky-900 font-bold text-sm inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" /> काम पूरा
                    </button>
                    <button
                      type="button"
                      onClick={() => act(b.id, "no_show")}
                      className="min-h-[48px] px-4 rounded-xl bg-stone-100 text-stone-700 font-bold text-sm inline-flex items-center gap-1.5"
                    >
                      <Clock className="w-4 h-4" /> नहीं आए
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
