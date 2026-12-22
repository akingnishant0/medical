"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X, Phone, AlertTriangle, CheckCircle2, Clock, Copy } from "lucide-react";
import type { AppointmentDay } from "@/lib/appointments/slots";

export interface AppointmentDoctorOption {
  id: string;
  name: string;
  qualification: string;
  speciality: string;
  fee: number;
  bookingEnabled?: boolean;
}

export interface AppointmentSheetProps {
  open: boolean;
  onClose: () => void;
  shopId: string;
  shopSlug: string;
  shopName: string;
  shopPhone: string;
  doctors: AppointmentDoctorOption[];
}

function formatDayChip(dateStr: string, index: number): string {
  if (index === 0) return "आज";
  if (index === 1) return "कल";
  try {
    const dt = new Date(`${dateStr}T12:00:00Z`);
    return new Intl.DateTimeFormat("hi-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      day: "numeric",
    }).format(dt);
  } catch {
    return dateStr.slice(5);
  }
}

export function AppointmentSheet({
  open,
  onClose,
  shopId,
  shopSlug,
  shopName,
  shopPhone,
  doctors,
}: AppointmentSheetProps) {
  const bookableDoctors = doctors.filter((d) => d.bookingEnabled);
  const dialogRef = useRef<HTMLDivElement>(null);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [doctorId, setDoctorId] = useState<string>(bookableDoctors[0]?.id || "");
  const [days, setDays] = useState<AppointmentDay[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedSlot, setSelectedSlot] = useState("");

  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [bookedFor, setBookedFor] = useState<"self" | "family">("self");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusUrl, setStatusUrl] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  // Esc + phone back button close + focus trap
  useEffect(() => {
    if (!open) return;
    window.history.pushState({ dyApptSheet: true }, "");
    const onPop = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !doctorId) return;
    let active = true;
    fetch(`/api/s/${encodeURIComponent(shopSlug)}/appointment-slots?doctorId=${encodeURIComponent(doctorId)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          setErrorMsg(d.error || "स्लॉट लोड नहीं हो सके।");
          setDays([]);
          return;
        }
        const data = (await res.json()) as { days?: AppointmentDay[] };
        const list = data.days || [];
        setDays(list);
        const firstOpen = list.find((d) => d.status === "available");
        if (firstOpen) {
          setSelectedDate((prev) =>
            prev && list.some((d) => d.date === prev && d.status === "available") ? prev : firstOpen.date
          );
        }
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [open, doctorId, shopSlug]);

  if (!open) return null;

  const selectedDoctor = bookableDoctors.find((d) => d.id === doctorId) || bookableDoctors[0];
  const currentDay = days.find((d) => d.date === selectedDate);
  const rawToken = statusUrl.startsWith("/a/") ? statusUrl.slice(3) : "";

  const reloadSlotsKeepingDate = async () => {
    if (!doctorId) return;
    setLoadingSlots(true);
    try {
      const res = await fetch(
        `/api/s/${encodeURIComponent(shopSlug)}/appointment-slots?doctorId=${encodeURIComponent(doctorId)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as { days?: AppointmentDay[] };
        setDays(data.days || []);
      }
    } finally {
      setLoadingSlots(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!consent) {
      setErrorMsg("कृपया सहमति बॉक्स पर निशान लगाएँ।");
      return;
    }
    const cleanPhone = contactPhone.replace(/\D/g, "").slice(-10);
    if (cleanPhone.length !== 10) {
      setErrorMsg("कृपया 10 अंकों का सही मोबाइल नंबर दर्ज करें।");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId,
          doctorId: selectedDoctor?.id,
          date: selectedDate,
          slot: selectedSlot,
          contactName,
          contactPhone: cleanPhone,
          bookedFor,
          consent,
          consentVersion: "appt-v1-2026-12",
          website,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        statusUrl?: string;
      };
      if (res.status === 409 || data.code === "SLOT_FULL") {
        setErrorMsg("यह समय अभी भर गया, दूसरा समय चुनें");
        setSelectedSlot("");
        setStep(2);
        await reloadSlotsKeepingDate();
        return;
      }
      if (!res.ok || !data.statusUrl) {
        setErrorMsg(data.error || "अपॉइंटमेंट अनुरोध भेजा नहीं जा सका।");
        return;
      }
      setStatusUrl(data.statusUrl);
      setStep(4);
    } catch {
      setErrorMsg("नेटवर्क समस्या के कारण अनुरोध नहीं भेजा जा सका।");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelFromSuccess = async () => {
    if (!rawToken) return;
    const res = await fetch("/api/appointments/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: rawToken }),
    });
    if (res.ok) {
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="अपॉइंटमेंट बुक करें"
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-[480px] bg-white sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl text-[16px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sheet Header */}
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 translate="no" className="text-lg font-bold text-slate-900 truncate">
              {shopName}
            </h2>
            {step <= 3 && (
              <p className="text-xs font-semibold text-sky-800">
                चरण {step} / 3 •{" "}
                {step === 1 ? "डॉक्टर चुनें" : step === 2 ? "तारीख़ व समय" : "आपका विवरण"}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="बंद करें"
            className="min-h-[48px] min-w-[48px] rounded-xl bg-slate-100 flex items-center justify-center text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Emergency 108 line */}
        <div className="px-4 py-2 bg-red-50 border-b border-red-200 flex items-center justify-between gap-2">
          <span className="text-xs sm:text-sm font-bold text-red-900 inline-flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" /> इमरजेंसी में इंतज़ार न करें
          </span>
          <a
            href="tel:108"
            className="min-h-[36px] px-3 rounded-lg bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1"
          >
            <Phone className="w-3.5 h-3.5" /> 108
          </a>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {step === 1 && (
            <div className="space-y-3">
              {bookableDoctors.map((doc) => {
                const active = doc.id === selectedDoctor?.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      setDoctorId(doc.id);
                      setSelectedSlot("");
                      setLoadingSlots(true);
                      setStep(2);
                    }}
                    className={`w-full min-h-[48px] p-3.5 rounded-2xl border text-left flex items-center gap-3 ${
                      active ? "border-sky-700 bg-sky-50/50" : "border-slate-200 bg-white"
                    }`}
                  >
                    <span className="w-11 h-11 rounded-full bg-sky-700 text-white font-bold flex items-center justify-center shrink-0">
                      {doc.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-base text-slate-900 truncate">{doc.name}</p>
                      <p className="text-xs text-slate-600 truncate">
                        {doc.qualification} {doc.speciality ? `• ${doc.speciality}` : ""}
                      </p>
                      <p className="text-xs font-semibold text-sky-900 mt-0.5">
                        ₹{doc.fee} अस्पताल में • {doc.bookingEnabled ? "स्लॉट उपलब्ध" : "आज बुकिंग बंद"}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-sm font-semibold text-sky-800 underline"
                >
                  ← डॉक्टर बदलें
                </button>
                <span className="text-sm font-bold text-slate-800">{selectedDoctor?.name}</span>
              </div>

              {loadingSlots ? (
                <div className="space-y-2">
                  <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                  <div className="h-32 rounded-xl bg-slate-100 animate-pulse" />
                </div>
              ) : (
                <>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {days.slice(0, 7).map((d, idx) => {
                      const disabled = d.status === "leave" || d.status === "closed" || d.status === "full";
                      const active = selectedDate === d.date;
                      return (
                        <button
                          key={d.date}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            setSelectedDate(d.date);
                            setSelectedSlot("");
                          }}
                          className={`shrink-0 min-h-[48px] px-3.5 rounded-xl border text-sm font-semibold ${
                            active
                              ? "bg-sky-700 text-white border-sky-700"
                              : disabled
                                ? "bg-slate-100 text-slate-400 border-slate-200 line-through"
                                : "bg-white text-slate-800 border-slate-300"
                          }`}
                        >
                          <div>{formatDayChip(d.date, idx)}</div>
                          {d.status === "leave" && <div className="text-[10px]">छुट्टी</div>}
                          {d.status === "full" && <div className="text-[10px]">भरा</div>}
                        </button>
                      );
                    })}
                  </div>

                  {currentDay && (
                    <div className="space-y-2.5">
                      {(
                        [
                          { id: "morning", label: "सुबह" },
                          { id: "afternoon", label: "दोपहर" },
                          { id: "evening", label: "शाम" },
                        ] as const
                      ).map((grp) => {
                        const grpSlots = currentDay.slots.filter((s) => s.period === grp.id);
                        if (!grpSlots.length) return null;
                        return (
                          <div key={grp.id} className="space-y-1.5">
                            <p className="text-xs font-bold text-slate-500">{grp.label}</p>
                            <div className="grid grid-cols-3 gap-2">
                              {grpSlots.map((s) => {
                                const active = selectedSlot === s.start;
                                return (
                                  <button
                                    key={s.start}
                                    type="button"
                                    disabled={s.full}
                                    onClick={() => setSelectedSlot(s.start)}
                                    className={`min-h-[48px] rounded-xl border text-sm font-bold flex items-center justify-center gap-1 ${
                                      s.full
                                        ? "bg-slate-100 text-slate-400 line-through border-slate-200"
                                        : active
                                          ? "bg-sky-700 text-white border-sky-700"
                                          : "bg-white text-slate-900 border-slate-300"
                                    }`}
                                  >
                                    <Clock className="w-3.5 h-3.5" />
                                    {s.start}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {step === 3 && (
            <form id="appt-step3-form" onSubmit={handleSubmit} className="space-y-3.5">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="text-sm font-semibold text-sky-800 underline"
              >
                ← समय बदलें ({selectedDate} • {selectedSlot})
              </button>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-950 font-medium">
                बीमारी, लक्षण या रिपोर्ट यहाँ न लिखें। ये बातें डॉक्टर से मिलकर बताएँ।
              </div>

              <input
                type="text"
                name="website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                className="hidden"
                aria-hidden="true"
              />

              <div>
                <label htmlFor="appt-name" className="block text-sm font-medium text-slate-700 mb-1">
                  संपर्क करने वाले का नाम *
                </label>
                <input
                  id="appt-name"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="पूरा नाम लिखें"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base"
                />
              </div>

              <div>
                <label htmlFor="appt-phone" className="block text-sm font-medium text-slate-700 mb-1">
                  मोबाइल नंबर *
                </label>
                <div className="flex items-center rounded-xl border border-slate-300 overflow-hidden">
                  <span className="px-3 py-3 bg-slate-100 text-slate-700 font-bold text-base border-r border-slate-300">
                    +91
                  </span>
                  <input
                    id="appt-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="10 अंकों का मोबाइल नंबर"
                    className="flex-1 min-h-[48px] px-3.5 text-base outline-none"
                  />
                </div>
              </div>

              <div>
                <span className="block text-sm font-medium text-slate-700 mb-1">
                  अपॉइंटमेंट किसके लिए है?
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "self" as const, label: "खुद के लिए" },
                    { id: "family" as const, label: "परिवार में किसी के लिए" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBookedFor(opt.id)}
                      className={`min-h-[48px] px-2 rounded-xl border text-sm font-semibold ${
                        bookedFor === opt.id
                          ? "bg-sky-700 text-white border-sky-700"
                          : "bg-white text-slate-800 border-slate-300"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="w-5 h-5 mt-0.5 shrink-0"
                />
                <span>
                  मैं सहमति देता/देती हूँ कि मेरा नाम और मोबाइल नंबर सिर्फ़ इस अपॉइंटमेंट के लिए अस्पताल को दिया जाए। यह जानकारी अपॉइंटमेंट के 30 दिन बाद मिटा दी जाएगी।{" "}
                  <Link href="/privacy" target="_blank" className="underline text-sky-800 font-semibold">
                    प्राइवेसी नीति
                  </Link>
                </span>
              </label>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm font-semibold text-red-900">
                  {errorMsg}
                </div>
              )}
            </form>
          )}

          {step === 4 && (
            <div className="py-3 space-y-4">
              <div className="text-center space-y-2">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <h3 className="text-xl font-bold text-slate-900">अनुरोध भेज दिया गया</h3>
                <span className="inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                  पुष्टि का इंतज़ार
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm space-y-1">
                <p className="font-bold text-slate-900">{selectedDoctor?.name}</p>
                <p className="text-slate-700">
                  {selectedDate} • {selectedSlot} बजे • ₹{selectedDoctor?.fee} अस्पताल में
                </p>
              </div>

              <div className="p-3.5 rounded-2xl border border-slate-200 text-xs font-semibold text-slate-700">
                अनुरोध भेजा → अस्पताल ने पक्का किया → डॉक्टर से मुलाक़ात
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    const fullUrl = `${window.location.origin}${statusUrl}`;
                    void navigator.clipboard?.writeText(fullUrl);
                    setCopiedLink(true);
                  }}
                  className="w-full min-h-[48px] rounded-xl bg-slate-900 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5"
                >
                  <Copy className="w-4 h-4" />
                  {copiedLink ? "लिंक कॉपी हो गया ✓" : "स्थिति का लिंक सेव करें"}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={`tel:${shopPhone}`}
                    className="min-h-[48px] rounded-xl bg-emerald-600 text-white font-bold text-sm inline-flex items-center justify-center gap-1"
                  >
                    <Phone className="w-4 h-4" /> अस्पताल को कॉल करें
                  </a>
                  <button
                    type="button"
                    onClick={handleCancelFromSuccess}
                    className="min-h-[48px] rounded-xl bg-red-50 text-red-800 font-bold text-sm"
                  >
                    अपॉइंटमेंट रद्द करें
                  </button>
                </div>
                <Link
                  href={statusUrl}
                  className="block text-center text-sm font-semibold text-sky-800 underline pt-1"
                >
                  स्थिति पेज खोलें →
                </Link>
              </div>

              <p className="text-xs text-center text-slate-600 font-medium">
                यह बुकिंग का अनुरोध है, पक्का अपॉइंटमेंट नहीं।
              </p>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        {step === 2 && (
          <div className="p-3.5 border-t border-slate-200 bg-white space-y-2">
            <p className="text-xs font-semibold text-slate-700 truncate">
              {selectedDoctor?.name} • {selectedDate || "—"}, {selectedSlot || "समय चुनें"} • ₹{selectedDoctor?.fee} अस्पताल में
            </p>
            <button
              type="button"
              disabled={!selectedDate || !selectedSlot}
              onClick={() => setStep(3)}
              className="w-full min-h-[48px] rounded-xl bg-sky-700 disabled:bg-slate-300 text-white font-bold text-base"
            >
              आगे बढ़ें
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="p-3.5 border-t border-slate-200 bg-white">
            <button
              type="submit"
              form="appt-step3-form"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl bg-sky-700 text-white font-bold text-base"
            >
              {submitting ? "भेजा जा रहा है..." : "अपॉइंटमेंट का अनुरोध भेजें"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
