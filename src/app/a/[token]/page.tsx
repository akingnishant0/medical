"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Phone, Clock, CheckCircle2, XCircle } from "lucide-react";

interface ApptStatusData {
  id: string;
  hospitalName: string;
  hospitalPhone: string;
  hospitalSlug: string;
  doctorName: string;
  department: string | null;
  apptDate: string;
  slotStart: string;
  slotMinutes: number;
  bookedFor: string | null;
  status: string;
  proposedDate: string | null;
  proposedSlot: string | null;
  hospitalNote: string | null;
  maskedPhone: string;
  canCancel: boolean;
}

const APPT_STATUS_HI: Record<string, string> = {
  requested: "पुष्टि का इंतज़ार",
  confirmed: "पक्का हो गया",
  rescheduled: "नया समय प्रस्तावित",
  cancelled_by_hospital: "अस्पताल द्वारा रद्द",
  cancelled_by_patient: "आपके द्वारा रद्द",
  visited: "डॉक्टर से मुलाक़ात हो गई",
  no_show: "उपस्थित नहीं हुए",
};

export default function AppointmentStatusPage() {
  return (
    <Suspense fallback={<div className="max-w-lg mx-auto p-6 text-center text-stone-500">लोड हो रहा है...</div>}>
      <AppointmentStatusInner />
    </Suspense>
  );
}

function AppointmentStatusInner() {
  const { token } = useParams<{ token: string }>();
  const [appt, setAppt] = useState<ApptStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!token) return;
    fetch(`/api/appointments/status?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) {
          setErr("अपॉइंटमेंट नहीं मिला या लिंक अमान्य है।");
          return;
        }
        const d = (await r.json()) as { appointment: ApptStatusData };
        setAppt(d.appointment);
      })
      .catch(() => setErr("लोड करने में समस्या आई।"))
      .finally(() => setLoading(false));
  }, [token]);

  const handleCancel = async () => {
    if (!token) return;
    setErr("");
    const res = await fetch("/api/appointments/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !d.ok) {
      setErr(d.error || "रद्द नहीं किया जा सका।");
      return;
    }
    setAppt((a) => (a ? { ...a, status: "cancelled_by_patient", canCancel: false } : a));
    setMsg("अपॉइंटमेंट रद्द कर दिया गया है।");
  };

  if (loading) {
    return <div className="max-w-lg mx-auto p-6 text-center text-stone-500">लोड हो रहा है...</div>;
  }

  if (!appt) {
    return (
      <div className="max-w-lg mx-auto p-6 text-center space-y-3">
        <p className="text-base font-bold text-stone-800">{err || "अपॉइंटमेंट नहीं मिला।"}</p>
        <Link href="/shops" className="text-sm font-semibold underline text-sky-800">
          वापस जाएँ
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto space-y-4 text-[16px]">
      <div className="bg-white rounded-3xl border border-stone-200 p-5 space-y-4 shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 translate="no" className="text-xl font-bold text-stone-900">
              {appt.hospitalName}
            </h1>
            <p className="text-sm font-semibold text-sky-900">
              {appt.doctorName} {appt.department ? `• ${appt.department}` : ""}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-stone-100 text-stone-900 text-xs font-bold">
            {APPT_STATUS_HI[appt.status] || appt.status}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-stone-50 space-y-1.5 text-sm">
          <p className="flex items-center gap-2 font-semibold text-stone-900">
            <Clock className="w-4 h-4" />
            {appt.apptDate} • {appt.slotStart} बजे
          </p>
          <p className="text-stone-600">मोबाइल: {appt.maskedPhone}</p>
          {appt.hospitalNote && <p className="text-stone-700">अस्पताल संदेश: {appt.hospitalNote}</p>}
          {appt.status === "rescheduled" && appt.proposedDate && (
            <p className="text-amber-900 font-semibold">
              प्रस्तावित नया समय: {appt.proposedDate} • {appt.proposedSlot} बजे
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {appt.hospitalPhone && (
            <a
              href={`tel:${appt.hospitalPhone}`}
              className="flex-1 min-h-[48px] px-4 rounded-xl bg-emerald-600 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5"
            >
              <Phone className="w-4 h-4" /> अस्पताल को कॉल करें
            </a>
          )}
          {appt.canCancel && (
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[48px] px-4 rounded-xl bg-red-50 text-red-800 font-bold text-sm inline-flex items-center gap-1.5"
            >
              <XCircle className="w-4 h-4" /> अपॉइंटमेंट रद्द करें
            </button>
          )}
        </div>

        {msg && (
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-900 text-sm font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {msg}
          </div>
        )}
        {err && <div className="p-3 rounded-xl bg-red-50 text-red-900 text-sm font-semibold">{err}</div>}
      </div>
    </div>
  );
}
