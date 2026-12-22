"use client";

import { useCallback, useEffect, useState } from "react";
import { Phone, MessageCircle, CheckCircle2, XCircle, Clock } from "lucide-react";
import { formatMinutesAgoHi, type ModulePanelProps } from "../types";
import type { ShopAppointment } from "@/lib/types";
import { ClinicOpdQueuePanel } from "./ClinicOpdQueuePanel";

const STATUS_HI: Record<string, string> = {
  requested: "नया अनुरोध",
  confirmed: "पक्का",
  rescheduled: "नया समय",
  cancelled_by_hospital: "अस्पताल द्वारा रद्द",
  cancelled_by_patient: "मरीज़ द्वारा रद्द",
  visited: "आए",
  no_show: "नहीं आए",
};

export function AppointmentsPanel({ shop, onUpdateProfile, onToast }: ModulePanelProps) {
  const [mode, setMode] = useState<"queue" | "online">("queue");
  const [view, setView] = useState<"new" | "today" | "upcoming" | "past">("new");
  const [appointments, setAppointments] = useState<ShopAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastWaUrl, setLastWaUrl] = useState<string | null>(null);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<ShopAppointment | null>(null);
  const [propDate, setPropDate] = useState("");
  const [propSlot, setPropSlot] = useState("");

  const appointmentsEnabled = Boolean(shop.profile?.appointmentsEnabled);

  const fetchList = useCallback(async () => {
    try {
      const res = await fetch(`/api/shop/appointments?view=${view}`, { cache: "no-store" });
      if (res.ok) {
        const d = (await res.json()) as { appointments?: ShopAppointment[] };
        setAppointments(d.appointments || []);
      }
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        const res = await fetch(`/api/shop/appointments?view=${view}`, { cache: "no-store" });
        if (active && res.ok) {
          const d = (await res.json()) as { appointments?: ShopAppointment[] };
          setAppointments(d.appointments || []);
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
    action: "confirm" | "reschedule" | "cancel" | "visited" | "no_show",
    extra?: { reason?: "doctor_unavailable" | "slot_full" | "other"; proposedDate?: string; proposedSlot?: string }
  ) => {
    try {
      const res = await fetch(`/api/shop/appointments/${encodeURIComponent(id)}`, {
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
      setCancelTargetId(null);
      setRescheduleTarget(null);
      onToast("अपॉइंटमेंट अपडेट हो गया।");
      await fetchList();
    } catch {
      onToast("नेटवर्क समस्या आई।", "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 bg-white rounded-2xl border border-stone-200 p-1.5 print:hidden">
        <button
          type="button"
          onClick={() => setMode("queue")}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition ${
            mode === "queue" ? "bg-[#0B2454] text-white" : "text-stone-700 hover:bg-stone-50"
          }`}
        >
          🩺 आज की OPD कतार व पर्ची
        </button>
        <button
          type="button"
          onClick={() => setMode("online")}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition ${
            mode === "online" ? "bg-[#0B2454] text-white" : "text-stone-700 hover:bg-stone-50"
          }`}
        >
          📅 ऑनलाइन अपॉइंटमेंट ({appointments.length})
        </button>
      </div>

      {mode === "queue" ? (
        <ClinicOpdQueuePanel shop={shop} onUpdateProfile={onUpdateProfile} onToast={onToast} />
      ) : (
        <>
      <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-stone-900">अपॉइंटमेंट प्रबंधन</h2>
          <button
            type="button"
            onClick={() => onUpdateProfile({ appointmentsEnabled: !appointmentsEnabled })}
            className={`min-h-[48px] px-4 rounded-xl text-sm font-bold ${
              appointmentsEnabled ? "bg-emerald-600 text-white" : "bg-stone-200 text-stone-800"
            }`}
          >
            {appointmentsEnabled ? "अपॉइंटमेंट चालू ✓" : "अपॉइंटमेंट चालू करें"}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "new", label: "नए" },
              { id: "today", label: "आज" },
              { id: "upcoming", label: "आने वाले" },
              { id: "past", label: "पुराने" },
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

      {lastWaUrl && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-emerald-950">मरीज़ को WhatsApp पर सूचित करें:</span>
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
      ) : appointments.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center space-y-1.5">
          <p className="text-base font-semibold text-stone-800">इस टैब में कोई अपॉइंटमेंट नहीं है</p>
          <p className="text-sm text-stone-500">ऑनलाइन अनुरोध आने पर वे यहाँ दिखेंगे।</p>
        </div>
      ) : (
        <div className="space-y-3">
          {appointments.map((a) => (
            <div key={a.id} className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-base font-bold text-stone-900">
                    {a.contactName}
                    {a.bookedFor && (
                      <span className="ml-2 text-xs font-medium text-stone-500">
                        ({a.bookedFor === "family" ? "परिवार" : "खुद"})
                      </span>
                    )}
                  </p>
                  <p className="text-sm font-semibold text-sky-900">
                    {a.doctorNameSnapshot} • {a.apptDate} {a.slotStart} बजे
                  </p>
                  <p className="text-xs text-stone-500 mt-0.5">{formatMinutesAgoHi(a.createdAt)}</p>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-stone-100 text-stone-800">
                  {STATUS_HI[a.status] || a.status}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={`tel:${a.contactPhone}`}
                  className="min-h-[48px] px-4 rounded-xl bg-stone-100 text-stone-900 font-bold text-sm inline-flex items-center gap-1.5"
                >
                  <Phone className="w-4 h-4" /> कॉल करें
                </a>
                {a.status === "requested" && (
                  <button
                    type="button"
                    onClick={() => act(a.id, "confirm")}
                    className="min-h-[48px] px-4 rounded-xl bg-emerald-600 text-white font-bold text-sm inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" /> पक्का करें
                  </button>
                )}
                {["requested", "confirmed"].includes(a.status) && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleTarget(a);
                        setPropDate(a.apptDate);
                        setPropSlot(a.slotStart);
                      }}
                      className="min-h-[48px] px-4 rounded-xl bg-sky-50 text-sky-900 font-bold text-sm"
                    >
                      दूसरा समय
                    </button>
                    <button
                      type="button"
                      onClick={() => setCancelTargetId(cancelTargetId === a.id ? null : a.id)}
                      className="min-h-[48px] px-4 rounded-xl bg-red-50 text-red-800 font-bold text-sm inline-flex items-center gap-1.5"
                    >
                      <XCircle className="w-4 h-4" /> रद्द करें
                    </button>
                  </>
                )}
                {view === "today" && ["confirmed", "rescheduled"].includes(a.status) && (
                  <>
                    <button
                      type="button"
                      onClick={() => act(a.id, "visited")}
                      className="min-h-[48px] px-4 rounded-xl bg-sky-700 text-white font-bold text-sm"
                    >
                      आए
                    </button>
                    <button
                      type="button"
                      onClick={() => act(a.id, "no_show")}
                      className="min-h-[48px] px-4 rounded-xl bg-stone-200 text-stone-800 font-bold text-sm inline-flex items-center gap-1"
                    >
                      <Clock className="w-4 h-4" /> नहीं आए
                    </button>
                  </>
                )}
              </div>

              {cancelTargetId === a.id && (
                <div className="pt-2 border-t border-stone-100 flex flex-wrap gap-2">
                  {(
                    [
                      { id: "doctor_unavailable", label: "डॉक्टर उपलब्ध नहीं" },
                      { id: "slot_full", label: "स्लॉट भरा है" },
                      { id: "other", label: "अन्य कारण" },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => act(a.id, "cancel", { reason: r.id })}
                      className="min-h-[40px] px-3 rounded-xl bg-red-100 text-red-900 text-xs font-bold"
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              )}

              {rescheduleTarget?.id === a.id && (
                <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={propDate}
                    onChange={(e) => setPropDate(e.target.value)}
                    className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                  />
                  <input
                    type="time"
                    value={propSlot}
                    onChange={(e) => setPropSlot(e.target.value)}
                    className="min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => act(a.id, "reschedule", { proposedDate: propDate, proposedSlot: propSlot })}
                    className="min-h-[44px] px-4 rounded-xl bg-sky-700 text-white text-sm font-bold"
                  >
                    प्रस्ताव भेजें
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
        </>
      )}
    </div>
  );
}
