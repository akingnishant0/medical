"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X, Phone, CheckCircle2, Clock, AlertTriangle } from "lucide-react";
import type { CategoryBookingSpec } from "@/config/categories/types";
import type { DayAvailability } from "@/lib/bookings/availability";
import type { ShopBookingItem } from "@/lib/types";

export interface BookableResourceOption {
  id: string;
  name: string;
  qualification?: string;
  speciality?: string;
  role?: string;
  fee?: number;
  bookingEnabled?: boolean;
}

export interface BookingSheetProps {
  open: boolean;
  onClose: () => void;
  shopId: string;
  shopSlug: string;
  shopName: string;
  categoryId: string;
  bookingSpec: CategoryBookingSpec;
  resources: BookableResourceOption[];
  selectableItems?: ShopBookingItem[];
  initialSelectedItems?: ShopBookingItem[];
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

export function BookingSheet({
  open,
  onClose,
  shopId,
  shopSlug,
  shopName,
  categoryId,
  bookingSpec,
  resources,
  selectableItems = [],
  initialSelectedItems = [],
}: BookingSheetProps) {
  const activeResources = resources.filter((r) => r.bookingEnabled);
  const needsResource = Boolean(bookingSpec.resourceLabelHi);

  const [resourceId, setResourceId] = useState<string>(activeResources[0]?.id || "");
  const [days, setDays] = useState<DayAvailability[]>([]);
  const [loadingAvail, setLoadingAvail] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedSlot, setSelectedSlot] = useState<string>("");
  const [selectedWindow, setSelectedWindow] = useState<string>("");
  const [chosenItems, setChosenItems] = useState<ShopBookingItem[]>(initialSelectedItems);

  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [bookedFor, setBookedFor] = useState<"self" | "family">("self");
  const [locality, setLocality] = useState("");
  const [landmark, setLandmark] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successUrl, setSuccessUrl] = useState<string | null>(null);

  const isHealthAppt = categoryId === "health" && bookingSpec.kind === "appointment";

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const loadAvailability = async (resId: string) => {
    if (bookingSpec.mode === "none") return;
    setLoadingAvail(true);
    setErrorMsg("");
    try {
      const qs = resId ? `?resourceId=${encodeURIComponent(resId)}` : "";
      const res = await fetch(`/api/s/${encodeURIComponent(shopSlug)}/availability${qs}`, { cache: "no-store" });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(d.error || "उपलब्धता लोड नहीं हो सकी।");
        setDays([]);
        return;
      }
      const data = (await res.json()) as { days?: DayAvailability[] };
      const list = data.days || [];
      setDays(list);
      const firstAvail = list.find((d) => d.status === "available");
      if (firstAvail && (!selectedDate || !list.some((d) => d.date === selectedDate && d.status === "available"))) {
        setSelectedDate(firstAvail.date);
        setSelectedSlot("");
        setSelectedWindow("");
      }
    } finally {
      setLoadingAvail(false);
    }
  };

  useEffect(() => {
    if (!open || bookingSpec.mode === "none") return;
    let active = true;
    const targetResId = resourceId || (needsResource ? activeResources[0]?.id || "" : "");
    const qs = targetResId ? `?resourceId=${encodeURIComponent(targetResId)}` : "";
    fetch(`/api/s/${encodeURIComponent(shopSlug)}/availability${qs}`, { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          setErrorMsg(d.error || "उपलब्धता लोड नहीं हो सकी।");
          setDays([]);
          return;
        }
        const data = (await res.json()) as { days?: DayAvailability[] };
        const list = data.days || [];
        setDays(list);
        const firstAvail = list.find((d) => d.status === "available");
        if (firstAvail) {
          setSelectedDate((prev) =>
            prev && list.some((d) => d.date === prev && d.status === "available") ? prev : firstAvail.date
          );
        }
      })
      .finally(() => {
        if (active) setLoadingAvail(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, resourceId, shopSlug]);

  if (!open) return null;

  const currentDay = days.find((d) => d.date === selectedDate);
  const selectedResource = activeResources.find((r) => r.id === resourceId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!consent) {
      setErrorMsg("कृपया सहमति बॉक्स पर निशान लगाएँ।");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId,
          resourceId: needsResource ? resourceId : null,
          items: chosenItems,
          bookingDate: bookingSpec.mode !== "none" ? selectedDate : null,
          slotStart: bookingSpec.mode === "slot" ? selectedSlot : null,
          windowLabel: bookingSpec.mode === "window" ? selectedWindow : null,
          contactName,
          contactPhone,
          bookedFor: isHealthAppt ? bookedFor : null,
          locality: bookingSpec.needsLocality ? locality : null,
          landmark: bookingSpec.needsLocality ? landmark : null,
          consent,
          consentVersion: isHealthAppt
            ? "appt-v1-2026-12"
            : categoryId === "service"
              ? "svc-v1-2026-12"
              : "booking-v1-2026-12",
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
        setSelectedWindow("");
        await loadAvailability(resourceId);
        return;
      }
      if (!res.ok || !data.statusUrl) {
        setErrorMsg(data.error || "बुकिंग दर्ज नहीं हो सकी।");
        return;
      }
      setSuccessUrl(data.statusUrl);
    } catch {
      setErrorMsg("नेटवर्क समस्या के कारण बुकिंग नहीं हो सकी।");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ऑनलाइन बुकिंग"
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-[480px] bg-white sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl text-[16px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-white">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 truncate">{shopName}</h2>
            <p className="text-xs text-slate-500">
              {isHealthAppt ? "OPD अपॉइंटमेंट अनुरोध" : bookingSpec.dashboardLabelHi}
            </p>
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

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {isHealthAppt && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-red-900 inline-flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" /> इमरजेंसी में इंतज़ार न करें
              </span>
              <a
                href="tel:108"
                className="min-h-[40px] px-3 rounded-lg bg-red-600 text-white text-sm font-bold inline-flex items-center gap-1"
              >
                <Phone className="w-3.5 h-3.5" /> 108
              </a>
            </div>
          )}

          {successUrl ? (
            <div className="py-6 space-y-4 text-center">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h3 className="text-xl font-bold text-slate-900">अनुरोध भेज दिया गया है!</h3>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-2 text-sm">
                <div className="flex items-center gap-2 font-semibold text-emerald-800">
                  <span>1. अनुरोध प्राप्त हुआ</span>
                </div>
                <div className="text-slate-500">2. {shopName} द्वारा पुष्टि बाकी</div>
              </div>
              {isHealthAppt && (
                <p className="text-sm font-medium text-amber-900 bg-amber-50 p-3 rounded-xl">
                  यह बुकिंग का अनुरोध है, पक्का अपॉइंटमेंट नहीं।
                </p>
              )}
              <Link
                href={successUrl}
                className="block w-full min-h-[48px] leading-[48px] rounded-xl bg-slate-900 text-white font-bold text-base"
              >
                बुकिंग स्थिति देखें →
              </Link>
            </div>
          ) : (
            <form id="booking-sheet-form" onSubmit={handleSubmit} className="space-y-4">
              {/* Step 1: Resource Picker */}
              {needsResource && activeResources.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-bold text-slate-800">1. {bookingSpec.resourceLabelHi} चुनें</p>
                  <div className="space-y-2">
                    {activeResources.map((r) => {
                      const active = r.id === resourceId;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setResourceId(r.id)}
                          className={`w-full min-h-[48px] p-3 rounded-2xl border text-left flex items-center gap-3 ${
                            active ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900" : "border-slate-200"
                          }`}
                        >
                          <span className="w-10 h-10 rounded-full bg-slate-900 text-white font-bold flex items-center justify-center shrink-0">
                            {r.name.slice(0, 1)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-base text-slate-900 truncate">{r.name}</p>
                            <p className="text-xs text-slate-600 truncate">
                              {r.qualification || r.speciality || r.role || ""}
                              {r.fee !== undefined ? ` • ₹${r.fee} (${isHealthAppt ? "अस्पताल में देनी है" : "शुल्क"})` : ""}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Optional selectable items (for lab tests / service items) */}
              {bookingSpec.showItems && selectableItems.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-bold text-slate-800">सेवा / जाँच चुनें</p>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {selectableItems.map((it) => {
                      const picked = chosenItems.some((c) => c.id === it.id);
                      return (
                        <label
                          key={it.id}
                          className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-sm cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={picked}
                              onChange={() =>
                                setChosenItems((prev) =>
                                  picked ? prev.filter((x) => x.id !== it.id) : [...prev, it].slice(0, 10)
                                )
                              }
                              className="w-5 h-5"
                            />
                            <span>{it.name}</span>
                          </span>
                          {it.price !== undefined && it.price !== null && <strong>₹{it.price}</strong>}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Step 2: Date chips + Slots / Windows */}
              {bookingSpec.mode !== "none" && (
                <div className="space-y-3">
                  <p className="text-sm font-bold text-slate-800">2. तारीख़ व समय चुनें</p>
                  {loadingAvail ? (
                    <div className="h-20 rounded-2xl bg-slate-100 animate-pulse" />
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
                                setSelectedWindow("");
                              }}
                              className={`shrink-0 min-h-[48px] px-3.5 rounded-xl border text-sm font-semibold ${
                                active
                                  ? "bg-slate-900 text-white border-slate-900"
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

                      {bookingSpec.mode === "slot" && currentDay && (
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
                                              ? "bg-slate-900 text-white border-slate-900"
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

                      {bookingSpec.mode === "window" && currentDay && (
                        <div className="grid grid-cols-1 gap-2">
                          {currentDay.windows.map((w) => {
                            const active = selectedWindow === w.label;
                            return (
                              <button
                                key={w.label}
                                type="button"
                                disabled={w.full}
                                onClick={() => setSelectedWindow(w.label)}
                                className={`min-h-[48px] px-4 rounded-xl border text-left font-semibold text-base flex justify-between items-center ${
                                  w.full
                                    ? "bg-slate-100 text-slate-400 line-through"
                                    : active
                                      ? "bg-slate-900 text-white border-slate-900"
                                      : "bg-white text-slate-900 border-slate-300"
                                }`}
                              >
                                <span>{w.label}</span>
                                <span className="text-xs">{w.full ? "भरा" : `${w.remaining} उपलब्ध`}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Step 3: Contact details */}
              <div className="space-y-3">
                <p className="text-sm font-bold text-slate-800">3. आपका विवरण</p>

                {isHealthAppt && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-950 font-medium">
                    बीमारी, लक्षण या रिपोर्ट यहाँ न लिखें। ये बातें डॉक्टर से मिलकर बताएँ।
                  </div>
                )}

                {/* Honeypot hidden field */}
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
                  <label htmlFor="bk-name" className="block text-sm font-medium text-slate-700 mb-1">
                    पूरा नाम *
                  </label>
                  <input
                    id="bk-name"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="आपका नाम"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base"
                  />
                </div>

                <div>
                  <label htmlFor="bk-phone" className="block text-sm font-medium text-slate-700 mb-1">
                    मोबाइल नंबर (+91) *
                  </label>
                  <input
                    id="bk-phone"
                    type="tel"
                    inputMode="numeric"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="10 अंकों का मोबाइल नंबर"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base"
                  />
                </div>

                {isHealthAppt && (
                  <div>
                    <span className="block text-sm font-medium text-slate-700 mb-1">किसके लिए अपॉइंटमेंट है?</span>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: "self" as const, label: "खुद के लिए" },
                        { id: "family" as const, label: "परिवार के लिए" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBookedFor(opt.id)}
                          className={`min-h-[48px] rounded-xl border font-semibold text-base ${
                            bookedFor === opt.id
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-white text-slate-800 border-slate-300"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {bookingSpec.needsLocality && (
                  <>
                    <div>
                      <label htmlFor="bk-loc" className="block text-sm font-medium text-slate-700 mb-1">
                        मोहल्ला / क्षेत्र *
                      </label>
                      <input
                        id="bk-loc"
                        required
                        value={locality}
                        onChange={(e) => setLocality(e.target.value)}
                        placeholder="जैसे: हयातनगर / मुख्य बाज़ार"
                        className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base"
                      />
                    </div>
                    <div>
                      <label htmlFor="bk-land" className="block text-sm font-medium text-slate-700 mb-1">
                        पास की पहचान (Landmark)
                      </label>
                      <input
                        id="bk-land"
                        value={landmark}
                        onChange={(e) => setLandmark(e.target.value)}
                        placeholder="जैसे: पानी की टंकी के पास"
                        className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base"
                      />
                    </div>
                  </>
                )}

                <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="w-5 h-5 mt-0.5 shrink-0"
                  />
                  <span>
                    {isHealthAppt
                      ? "मैं सहमति देता/देती हूँ कि मेरा नाम और मोबाइल नंबर सिर्फ़ इस अपॉइंटमेंट के लिए अस्पताल को दिया जाए। यह जानकारी अपॉइंटमेंट के 30 दिन बाद मिटा दी जाएगी।"
                      : "मैं सहमति देता/देती हूँ कि मेरा नाम, मोबाइल नंबर और इलाका सिर्फ़ इस बुकिंग के लिए कारीगर/दुकान को दिया जाए। यह जानकारी 30 दिन बाद मिटा दी जाएगी।"}{" "}
                    <Link href="/privacy" target="_blank" className="underline text-slate-900 font-semibold">
                      प्राइवेसी नीति
                    </Link>
                  </span>
                </label>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm font-semibold text-red-900">
                  {errorMsg}
                </div>
              )}
            </form>
          )}
        </div>

        {/* Sticky summary + submit bar */}
        {!successUrl && (
          <div className="p-3.5 border-t border-slate-200 bg-white space-y-2">
            {(selectedResource || selectedDate || selectedSlot || selectedWindow) && (
              <p className="text-xs text-slate-600 truncate">
                {selectedResource ? `${selectedResource.name} • ` : ""}
                {selectedDate ? `${selectedDate} ` : ""}
                {selectedSlot || selectedWindow}
              </p>
            )}
            <button
              type="submit"
              form="booking-sheet-form"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl bg-slate-900 text-white font-bold text-base"
            >
              {submitting ? "भेजा जा रहा है..." : "बुकिंग अनुरोध भेजें"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
