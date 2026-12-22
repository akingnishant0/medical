"use client";

import { useState } from "react";
import { Stethoscope, Plus, Printer, MessageCircle, CheckCircle2, Clock, UserCheck, Trash2 } from "lucide-react";
import type { ModulePanelProps } from "../types";

export interface OpdQueueItem {
  id: string;
  token: number;
  patientName: string;
  ageSex: string;
  phone: string;
  doctorName: string;
  fee: number;
  status: "waiting" | "in_cabin" | "done";
  createdAt: string;
  date: string;
  bp?: string;
  temp?: string;
  spo2?: string;
  weight?: string;
  complaint?: string;
  medicines?: string;
  advice?: string;
  followUp?: string;
}

function todayIso(): string {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function makeOpdId(): string {
  return `opd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

const RX_QUICK_CHIPS = [
  "Tab Paracetamol 500mg (1-0-1 x 3 दिन)",
  "Cap Pantoprazole 40mg (1-0-0 खाली पेट)",
  "Tab Cetirizine 10mg (0-0-1 रात को)",
  "ORS घोल (दिन में 2-3 बार)",
];

const QUEUE_STATUS_LABEL: Record<OpdQueueItem["status"], { hi: string; cls: string }> = {
  waiting: { hi: "प्रतीक्षा में", cls: "bg-amber-100 text-amber-900" },
  in_cabin: { hi: "अंदर (जाँच)", cls: "bg-sky-100 text-sky-900" },
  done: { hi: "पूर्ण ✓", cls: "bg-emerald-100 text-emerald-900" },
};

export function ClinicOpdQueuePanel({
  shop,
  onUpdateProfile,
  onToast,
}: {
  shop: ModulePanelProps["shop"];
  onUpdateProfile: ModulePanelProps["onUpdateProfile"];
  onToast: ModulePanelProps["onToast"];
}) {
  const [today] = useState(() => todayIso());
  const doctors = (Array.isArray(shop.profile?.doctors) ? shop.profile.doctors : []) as Array<{
    id?: string;
    name?: string;
    fee?: number;
  }>;
  const allQueue = (Array.isArray(shop.profile?.opdQueue) ? shop.profile.opdQueue : []) as OpdQueueItem[];
  const todayQueue = allQueue.filter((q) => q.date === today);

  const [patientName, setPatientName] = useState("");
  const [ageSex, setAgeSex] = useState("");
  const [phone, setPhone] = useState("");
  const [doctorName, setDoctorName] = useState(doctors[0]?.name || shop.name || "डॉक्टर");
  const [fee, setFee] = useState(String(doctors[0]?.fee ?? 200));
  const [busy, setBusy] = useState(false);

  const [rxId, setRxId] = useState<string | null>(null);
  const [rxDraft, setRxDraft] = useState({
    bp: "",
    temp: "",
    spo2: "",
    weight: "",
    complaint: "",
    medicines: "",
    advice: "",
    followUp: "",
  });

  const saveQueue = async (nextToday: OpdQueueItem[], msg: string) => {
    setBusy(true);
    try {
      // Keep last 7 days of OPD queue history to stay compact inside profile JSONB
      const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const older = allQueue.filter((q) => q.date !== today && q.date >= cutoff);
      await onUpdateProfile({ opdQueue: [...older, ...nextToday] });
      onToast(msg, "success");
    } finally {
      setBusy(false);
    }
  };

  const addPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim()) {
      onToast("मरीज़ का नाम लिखें।", "error");
      return;
    }
    const nextToken = todayQueue.reduce((max, q) => Math.max(max, q.token), 0) + 1;
    const item: OpdQueueItem = {
      id: makeOpdId(),
      token: nextToken,
      patientName: patientName.trim(),
      ageSex: ageSex.trim(),
      phone: phone.replace(/\D/g, "").slice(-10),
      doctorName: doctorName.trim() || "डॉक्टर",
      fee: Math.max(0, Number(fee) || 0),
      status: "waiting",
      createdAt: new Date().toISOString(),
      date: today,
    };
    await saveQueue([...todayQueue, item], `टोकन #${nextToken} (${item.patientName}) जोड़ा गया।`);
    setPatientName("");
    setAgeSex("");
    setPhone("");
  };

  const setStatus = async (id: string, status: OpdQueueItem["status"]) => {
    const next = todayQueue.map((q) => (q.id === id ? { ...q, status } : q));
    await saveQueue(next, `स्थिति अपडेट: ${QUEUE_STATUS_LABEL[status].hi}`);
  };

  const removeEntry = async (id: string) => {
    const next = todayQueue.filter((q) => q.id !== id);
    await saveQueue(next, "मरीज़ कतार से हटाया गया।");
  };

  const openRx = (q: OpdQueueItem) => {
    if (rxId === q.id) {
      setRxId(null);
      return;
    }
    setRxId(q.id);
    setRxDraft({
      bp: q.bp || "",
      temp: q.temp || "",
      spo2: q.spo2 || "",
      weight: q.weight || "",
      complaint: q.complaint || "",
      medicines: q.medicines || "",
      advice: q.advice || "",
      followUp: q.followUp || "",
    });
  };

  const saveRx = async (id: string) => {
    const next = todayQueue.map((q) => (q.id === id ? { ...q, ...rxDraft } : q));
    await saveQueue(next, "पर्ची (Rx) सेव हो गई।");
  };

  const waitingCount = todayQueue.filter((q) => q.status === "waiting").length;
  const inCabinCount = todayQueue.filter((q) => q.status === "in_cabin").length;
  const doneCount = todayQueue.filter((q) => q.status === "done").length;
  const todayCollection = todayQueue
    .filter((q) => q.status === "done")
    .reduce((sum, q) => sum + (Number(q.fee) || 0), 0);

  return (
    <div className="space-y-4">
      {/* KPI summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 print:hidden">
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3">
          <p className="text-[11px] font-semibold text-amber-900">प्रतीक्षा में</p>
          <p className="text-2xl font-extrabold text-amber-950">{waitingCount}</p>
        </div>
        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3">
          <p className="text-[11px] font-semibold text-sky-900">अंदर (जाँच)</p>
          <p className="text-2xl font-extrabold text-sky-950">{inCabinCount}</p>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3">
          <p className="text-[11px] font-semibold text-emerald-900">आज देखे गए</p>
          <p className="text-2xl font-extrabold text-emerald-950">{doneCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3">
          <p className="text-[11px] font-semibold text-slate-600">आज की OPD फ़ीस</p>
          <p className="text-2xl font-extrabold text-[#0A5A72]">₹{todayCollection}</p>
        </div>
      </div>

      {/* Quick Walk-in Token Form */}
      <form onSubmit={addPatient} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 print:hidden">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-[#0A5A72] flex items-center gap-1.5">
            <Stethoscope className="w-4 h-4 text-[#0FA67A]" /> नया मरीज़ / Walk-in टोकन जोड़ें
          </h3>
          <span className="text-[11px] text-slate-500">{today}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
          <input
            placeholder="मरीज़ का नाम *"
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2.5"
            required
          />
          <input
            placeholder="उम्र / लिंग (जैसे 32/M)"
            value={ageSex}
            onChange={(e) => setAgeSex(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2.5"
          />
          <input
            placeholder="मोबाइल (10 अंक)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2.5"
          />
          <input
            type="number"
            min={0}
            placeholder="फ़ीस ₹"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2.5"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {doctors.length > 0 ? (
            <select
              value={doctorName}
              onChange={(e) => {
                const doc = doctors.find((d) => d.name === e.target.value);
                setDoctorName(e.target.value);
                if (doc && typeof doc.fee === "number") setFee(String(doc.fee));
              }}
              className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
            >
              {doctors.map((d, i) => (
                <option key={d.id || i} value={d.name || "डॉक्टर"}>
                  {d.name} (₹{d.fee ?? 200})
                </option>
              ))}
            </select>
          ) : (
            <input
              placeholder="डॉक्टर का नाम"
              value={doctorName}
              onChange={(e) => setDoctorName(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2"
            />
          )}
          <button
            type="submit"
            disabled={busy}
            className="min-h-[42px] px-4 rounded-xl bg-[#0A5A72] hover:bg-[#074457] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> टोकन जोड़ें
          </button>
        </div>
      </form>

      {/* Today's Queue List */}
      {todayQueue.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-500 print:hidden">
          आज की OPD कतार अभी खाली है — ऊपर से पहला मरीज़ / टोकन जोड़ें।
        </div>
      ) : (
        <div className="space-y-2.5">
          {todayQueue.map((q) => {
            const st = QUEUE_STATUS_LABEL[q.status];
            const waText = encodeURIComponent(
              `${shop.name} — OPD पर्ची\nटोकन #${q.token} | ${q.patientName}\nडॉक्टर: ${q.doctorName}\n${
                q.medicines ? `दवाइयाँ:\n${q.medicines}\n` : ""
              }${q.advice ? `सलाह: ${q.advice}\n` : ""}${q.followUp ? `अगली जाँच: ${q.followUp}` : ""}`
            );
            return (
              <div
                key={q.id}
                className={`bg-white rounded-2xl border p-4 space-y-3 ${
                  rxId === q.id ? "border-[#0A5A72] ring-1 ring-[#0A5A72]" : "border-slate-200 print:hidden"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2 print:hidden">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[#0A5A72] text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                      #{q.token}
                    </span>
                    <div>
                      <div className="font-bold text-slate-900">
                        {q.patientName} {q.ageSex ? <span className="text-xs font-normal text-slate-500">({q.ageSex})</span> : null}
                      </div>
                      <div className="text-xs text-slate-500">
                        {q.doctorName} • ₹{q.fee} {q.phone ? `• ${q.phone}` : ""}
                      </div>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${st.cls}`}>{st.hi}</span>
                </div>

                <div className="flex flex-wrap gap-1.5 print:hidden">
                  {q.status !== "in_cabin" && q.status !== "done" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setStatus(q.id, "in_cabin")}
                      className="min-h-[38px] px-3 rounded-xl bg-sky-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" /> अंदर बुलाएँ
                    </button>
                  )}
                  {q.status !== "done" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setStatus(q.id, "done")}
                      className="min-h-[38px] px-3 rounded-xl bg-[#0FA67A] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> पूर्ण करें
                    </button>
                  )}
                  {q.status === "done" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setStatus(q.id, "waiting")}
                      className="min-h-[38px] px-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" /> वापस प्रतीक्षा में
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openRx(q)}
                    className="min-h-[38px] px-3 rounded-xl bg-[#E7F3F6] text-[#0A5A72] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> {rxId === q.id ? "पर्ची बंद करें" : "पर्ची / Rx"}
                  </button>
                  {q.phone && (
                    <a
                      href={`https://wa.me/91${q.phone}?text=${waText}`}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[38px] px-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => removeEntry(q.id)}
                    className="min-h-[38px] px-2.5 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-semibold inline-flex items-center cursor-pointer ml-auto"
                    aria-label="हटाएँ"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Printable / Editable Prescription (Rx) Slip */}
                {rxId === q.id && (
                  <div className="pt-3 border-t border-slate-200 space-y-3">
                    <div className="hidden print:block border-b border-slate-300 pb-2 mb-3">
                      <h2 className="text-lg font-bold text-slate-900">{shop.name}</h2>
                      <p className="text-xs text-slate-600">{shop.address} • {shop.area}</p>
                      <div className="mt-2 flex justify-between text-xs font-semibold">
                        <span>मरीज़: {q.patientName} {q.ageSex ? `(${q.ageSex})` : ""}</span>
                        <span>टोकन #{q.token} • तारीख़: {q.date}</span>
                      </div>
                      <p className="text-xs text-slate-700">डॉक्टर: {q.doctorName}</p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <input
                        placeholder="BP (जैसे 120/80)"
                        value={rxDraft.bp}
                        onChange={(e) => setRxDraft({ ...rxDraft, bp: e.target.value })}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                      />
                      <input
                        placeholder="Temp (जैसे 98.6°F)"
                        value={rxDraft.temp}
                        onChange={(e) => setRxDraft({ ...rxDraft, temp: e.target.value })}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                      />
                      <input
                        placeholder="SpO2 (जैसे 99%)"
                        value={rxDraft.spo2}
                        onChange={(e) => setRxDraft({ ...rxDraft, spo2: e.target.value })}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                      />
                      <input
                        placeholder="वज़न (kg)"
                        value={rxDraft.weight}
                        onChange={(e) => setRxDraft({ ...rxDraft, weight: e.target.value })}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                      />
                    </div>
                    <input
                      placeholder="मुख्य लक्षण / तकलीफ़ (Chief Complaint)"
                      value={rxDraft.complaint}
                      onChange={(e) => setRxDraft({ ...rxDraft, complaint: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <textarea
                      rows={3}
                      placeholder="Rx / दवाइयाँ व खुराक (जैसे: 1. Tab Paracetamol 500mg — 1-0-1 x 3 दिन)"
                      value={rxDraft.medicines}
                      onChange={(e) => setRxDraft({ ...rxDraft, medicines: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap gap-1.5 print:hidden">
                      {RX_QUICK_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() =>
                            setRxDraft((prev) => ({
                              ...prev,
                              medicines: prev.medicines ? `${prev.medicines}\n${chip}` : chip,
                            }))
                          }
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 text-[11px] font-medium text-slate-700 cursor-pointer"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <input
                        placeholder="सलाह / परहेज़ (Advice)"
                        value={rxDraft.advice}
                        onChange={(e) => setRxDraft({ ...rxDraft, advice: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2"
                      />
                      <input
                        type="date"
                        aria-label="Follow-up date"
                        value={rxDraft.followUp}
                        onChange={(e) => setRxDraft({ ...rxDraft, followUp: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2 print:hidden">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => saveRx(q.id)}
                        className="min-h-[40px] px-4 rounded-xl bg-[#0A5A72] text-white text-xs font-bold cursor-pointer"
                      >
                        पर्ची सेव करें
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="min-h-[40px] px-4 rounded-xl bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> प्रिंट / PDF
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
