"use client";

import { useState } from "react";
import type { ModulePanelProps } from "../types";

export function OpdDoctorsPanel({ shop, onUpdateProfile, saving }: ModulePanelProps) {
  type Doc = {
    id?: string;
    name: string;
    qualification: string;
    speciality: string;
    regNo: string;
    council: string;
    opdDays: string;
    opdTime: string;
    fee: number;
    bookingEnabled?: boolean;
    weekdays?: number[];
    sessions?: Array<{ start: string; end: string }>;
    slotMinutes?: number;
    maxPerSlot?: number;
    leaveDates?: string[];
  };
  const [doctors, setDoctors] = useState<Doc[]>(() => (shop.profile?.doctors as Doc[]) || []);
  const [draft, setDraft] = useState<Doc>({
    name: "",
    qualification: "MBBS",
    speciality: "",
    regNo: "",
    council: "UPMC",
    opdDays: "सोम–शनि",
    opdTime: "10:00–14:00",
    fee: 200,
  });

  const appointmentsEnabled = Boolean(shop.profile?.appointmentsEnabled);
  const todayIst = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const addDoctor = () => {
    if (!draft.name.trim()) return;
    setDoctors((prev) => [...prev, { ...draft, name: draft.name.trim() }]);
    setDraft({ ...draft, name: "", speciality: "", regNo: "" });
  };

  return (
    <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-stone-900">OPD डॉक्टर व समय</h2>
          <p className="text-sm text-stone-500">रजिस्ट्रेशन नंबर एडमिन सत्यापन के बाद ही पब्लिक पेज पर दिखेगा।</p>
        </div>
        <button
          type="button"
          onClick={() => onUpdateProfile({ appointmentsEnabled: !appointmentsEnabled })}
          className={`min-h-[44px] px-3.5 rounded-xl text-sm font-bold ${
            appointmentsEnabled ? "bg-emerald-600 text-white" : "bg-stone-200 text-stone-800"
          }`}
        >
          {appointmentsEnabled ? "अपॉइंटमेंट चालू ✓" : "अपॉइंटमेंट चालू करें"}
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <input
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          placeholder="डॉक्टर का नाम *"
          className="min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
        />
        <input
          value={draft.qualification}
          onChange={(e) => setDraft({ ...draft, qualification: e.target.value })}
          placeholder="डिग्री (जैसे MBBS, MD)"
          className="min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
        />
        <input
          value={draft.speciality}
          onChange={(e) => setDraft({ ...draft, speciality: e.target.value })}
          placeholder="विशेषज्ञता (जैसे जनरल फ़िज़िशियन)"
          className="min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
        />
        <input
          value={draft.regNo}
          onChange={(e) => setDraft({ ...draft, regNo: e.target.value })}
          placeholder="मेडिकल काउंसिल रजि. नं."
          className="min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
        />
        <input
          value={draft.opdTime}
          onChange={(e) => setDraft({ ...draft, opdTime: e.target.value })}
          placeholder="OPD समय (10:00–14:00)"
          className="min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
        />
        <input
          type="number"
          value={draft.fee}
          onChange={(e) => setDraft({ ...draft, fee: Number(e.target.value) || 0 })}
          placeholder="OPD फ़ीस ₹"
          className="min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
        />
      </div>
      <button
        type="button"
        onClick={addDoctor}
        className="min-h-[48px] px-4 rounded-xl bg-sky-50 text-sky-900 font-semibold text-base"
      >
        + डॉक्टर जोड़ें
      </button>

      {doctors.length > 0 && (
        <div className="space-y-3">
          {doctors.map((d, idx) => {
            const weekdays = d.weekdays ?? [1, 2, 3, 4, 5, 6];
            const sessions = d.sessions ?? [{ start: "10:00", end: "14:00" }];
            return (
              <div key={d.id || idx} className="p-3.5 rounded-xl border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-base text-stone-900">
                      {d.name} ({d.qualification})
                    </p>
                    <p className="text-sm text-stone-600">
                      {d.speciality} • {d.opdDays} ({d.opdTime}) • ₹{d.fee}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const leave = d.leaveDates ?? [];
                        const pausedToday = leave.includes(todayIst);
                        const nextLeave = pausedToday ? leave.filter((x) => x !== todayIst) : [...leave, todayIst];
                        setDoctors((prev) =>
                          prev.map((doc, i) => (i === idx ? { ...doc, leaveDates: nextLeave } : doc))
                        );
                      }}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-bold ${
                        (d.leaveDates ?? []).includes(todayIst)
                          ? "bg-amber-600 text-white"
                          : "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {(d.leaveDates ?? []).includes(todayIst) ? "आज छुट्टी पर" : "आज बुकिंग बंद"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDoctors((prev) =>
                          prev.map((doc, i) => (i === idx ? { ...doc, bookingEnabled: !doc.bookingEnabled } : doc))
                        )
                      }
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-bold ${
                        d.bookingEnabled ? "bg-emerald-600 text-white" : "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {d.bookingEnabled ? "बुकिंग चालू" : "बुकिंग बंद"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDoctors((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-sm text-red-600 font-medium px-2 py-1"
                    >
                      हटाएँ
                    </button>
                  </div>
                </div>

                {/* Resource Schedule Editor */}
                <div className="pt-2 border-t border-stone-100 space-y-2 text-xs">
                  <div className="flex flex-wrap gap-1">
                    {["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"].map((dayLbl, wDay) => {
                      const on = weekdays.includes(wDay);
                      return (
                        <button
                          key={dayLbl}
                          type="button"
                          onClick={() => {
                            const nextDays = on ? weekdays.filter((x) => x !== wDay) : [...weekdays, wDay].sort();
                            setDoctors((prev) =>
                              prev.map((doc, i) => (i === idx ? { ...doc, weekdays: nextDays } : doc))
                            );
                          }}
                          className={`px-2 py-1 rounded-lg font-semibold ${
                            on ? "bg-sky-700 text-white" : "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {dayLbl}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input
                      value={sessions[0]?.start || "10:00"}
                      onChange={(e) => {
                        const next = [{ start: e.target.value, end: sessions[0]?.end || "14:00" }, ...sessions.slice(1)];
                        setDoctors((prev) => prev.map((doc, i) => (i === idx ? { ...doc, sessions: next } : doc)));
                      }}
                      placeholder="शुरू 10:00"
                      className="px-2 py-1.5 rounded-lg border border-stone-300"
                    />
                    <input
                      value={sessions[0]?.end || "14:00"}
                      onChange={(e) => {
                        const next = [{ start: sessions[0]?.start || "10:00", end: e.target.value }, ...sessions.slice(1)];
                        setDoctors((prev) => prev.map((doc, i) => (i === idx ? { ...doc, sessions: next } : doc)));
                      }}
                      placeholder="बंद 14:00"
                      className="px-2 py-1.5 rounded-lg border border-stone-300"
                    />
                    <select
                      value={d.slotMinutes ?? 15}
                      onChange={(e) =>
                        setDoctors((prev) =>
                          prev.map((doc, i) => (i === idx ? { ...doc, slotMinutes: Number(e.target.value) } : doc))
                        )
                      }
                      className="px-2 py-1.5 rounded-lg border border-stone-300 bg-white"
                    >
                      {[10, 15, 20, 30, 45, 60].map((m) => (
                        <option key={m} value={m}>
                          {m} मिनट स्लॉट
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={d.maxPerSlot ?? 1}
                      onChange={(e) =>
                        setDoctors((prev) =>
                          prev.map((doc, i) => (i === idx ? { ...doc, maxPerSlot: Number(e.target.value) || 1 } : doc))
                        )
                      }
                      placeholder="प्रति स्लॉट क्षमता"
                      className="px-2 py-1.5 rounded-lg border border-stone-300"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        disabled={saving}
        onClick={() => onUpdateProfile({ doctors })}
        className="w-full min-h-[48px] rounded-xl bg-sky-700 text-white font-semibold text-base"
      >
        OPD सूची सेव करें
      </button>
    </div>
  );
}

export function FacilitiesBedsPanel({ shop, onUpdateProfile, onUpdateLiveStatus, saving }: ModulePanelProps) {
  const [facilityType, setFacilityType] = useState<string>(String(shop.profile?.facilityType || "clinic"));
  const [establishmentRegNo, setEstablishmentRegNo] = useState<string>(String(shop.profile?.establishmentRegNo || ""));
  const [facilities, setFacilities] = useState<string[]>(() => (shop.profile?.facilities as string[]) || []);
  const [empanelments, setEmpanelments] = useState<string>(() => ((shop.profile?.empanelments as string[]) || []).join(", "));
  const [departments, setDepartments] = useState<string>(() => ((shop.profile?.departments as string[]) || []).join(", "));
  const [bedsGeneral, setBedsGeneral] = useState<number>(Number(shop.liveStatus?.bedsGeneralFree ?? 0));
  const [bedsIcu, setBedsIcu] = useState<number>(Number(shop.liveStatus?.bedsIcuFree ?? 0));

  const ALL_FACILITIES = ["lab", "xray", "ultrasound", "icu", "ot", "pharmacy", "ambulance"];

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
        <h2 className="text-lg font-bold text-stone-900">सुविधाएँ, विभाग व पैनल</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">संस्थान प्रकार</label>
            <select
              value={facilityType}
              onChange={(e) => setFacilityType(e.target.value)}
              className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 text-base bg-white"
            >
              <option value="clinic">क्लिनिक (Clinic)</option>
              <option value="nursing_home">नर्सिंग होम (Nursing Home)</option>
              <option value="hospital">अस्पताल (Hospital)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">CMO / क्लिनिक रजि. नंबर</label>
            <input
              value={establishmentRegNo}
              onChange={(e) => setEstablishmentRegNo(e.target.value)}
              className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {ALL_FACILITIES.map((f) => {
            const active = facilities.includes(f);
            return (
              <button
                key={f}
                type="button"
                onClick={() =>
                  setFacilities((prev) => (active ? prev.filter((x) => x !== f) : [...prev, f]))
                }
                className={`min-h-[40px] px-3 rounded-xl text-sm font-medium uppercase ${
                  active ? "bg-sky-700 text-white" : "bg-stone-100 text-stone-700"
                }`}
              >
                {f}
              </button>
            );
          })}
        </div>
        <input
          value={departments}
          onChange={(e) => setDepartments(e.target.value)}
          placeholder="विभाग (कॉमा से अलग: जनरल मेडिसिन, बाल रोग)"
          className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
        />
        <input
          value={empanelments}
          onChange={(e) => setEmpanelments(e.target.value)}
          placeholder="पैनल / बीमा (जैसे Ayushman, CGHS)"
          className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
        />
        <button
          type="button"
          disabled={saving}
          onClick={() =>
            onUpdateProfile({
              facilityType,
              establishmentRegNo,
              facilities,
              departments: departments.split(",").map((s) => s.trim()).filter(Boolean),
              empanelments: empanelments.split(",").map((s) => s.trim()).filter(Boolean),
            })
          }
          className="w-full min-h-[48px] rounded-xl bg-sky-700 text-white font-semibold text-base"
        >
          सुविधाएँ सेव करें
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
        <h3 className="font-bold text-base text-stone-900">खाली बेड (लाइव)</h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm text-stone-600 mb-1">जनरल बेड</label>
            <input
              type="number"
              min={0}
              value={bedsGeneral}
              onChange={(e) => setBedsGeneral(Number(e.target.value) || 0)}
              className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
            />
          </div>
          <div>
            <label className="block text-sm text-stone-600 mb-1">ICU बेड</label>
            <input
              type="number"
              min={0}
              value={bedsIcu}
              onChange={(e) => setBedsIcu(Number(e.target.value) || 0)}
              className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => onUpdateLiveStatus({ bedsGeneralFree: bedsGeneral, bedsIcuFree: bedsIcu })}
          className="w-full min-h-[48px] rounded-xl bg-stone-900 text-white font-semibold text-base"
        >
          बेड संख्या अपडेट करें
        </button>
      </div>
    </div>
  );
}

export function EmergencyPanel({ shop, onUpdateLiveStatus }: ModulePanelProps) {
  const emergencyOpen = Boolean(shop.liveStatus?.emergencyOpen);
  return (
    <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4">
      <h2 className="text-lg font-bold text-stone-900">इमरजेंसी वार्ड स्थिति</h2>
      <p className="text-sm text-stone-600">
        जब इमरजेंसी चालू होगी, पब्लिक पेज पर सबसे ऊपर 108 हेल्पलाइन के साथ इमरजेंसी सूचना दिखेगी।
      </p>
      <button
        type="button"
        onClick={() => onUpdateLiveStatus({ emergencyOpen: !emergencyOpen })}
        className={`w-full min-h-[48px] rounded-xl font-bold text-base ${
          emergencyOpen ? "bg-red-600 text-white" : "bg-stone-200 text-stone-900"
        }`}
      >
        {emergencyOpen ? "इमरजेंसी अभी चालू है (बंद करने के लिए दबाएँ)" : "इमरजेंसी बंद है (चालू करने के लिए दबाएँ)"}
      </button>
    </div>
  );
}

export function FleetPanel({ shop, onUpdateProfile, saving }: ModulePanelProps) {
  type Vehicle = {
    id: string;
    label: string;
    type: "BLS" | "ALS" | "ICU" | "patient_transport" | "dead_body_van";
    ac: boolean;
    regNoMasked: string;
    oxygen: boolean;
    ventilator: boolean;
    paramedic: boolean;
  };
  const [vehicles, setVehicles] = useState<Vehicle[]>(() => (shop.profile?.vehicles as Vehicle[]) || []);
  const [coverage, setCoverage] = useState<string>(() => ((shop.profile?.coverageAreas as string[]) || []).join(", "));
  const [baseFare, setBaseFare] = useState<string>(String(shop.profile?.baseFare ?? ""));
  const [ratePerKm, setRatePerKm] = useState<string>(String(shop.profile?.ratePerKm ?? ""));
  const [label, setLabel] = useState("");
  const [type, setType] = useState<Vehicle["type"]>("BLS");
  const [regNoMasked, setRegNoMasked] = useState("");

  const addVehicle = () => {
    if (!label.trim()) return;
    setVehicles((prev) => [
      ...prev,
      {
        id: `veh_${Date.now().toString(36)}`,
        label: label.trim(),
        type,
        ac: true,
        regNoMasked: regNoMasked.trim(),
        oxygen: true,
        ventilator: type === "ICU" || type === "ALS",
        paramedic: type === "ALS" || type === "ICU",
      },
    ]);
    setLabel("");
    setRegNoMasked("");
  };

  return (
    <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4">
      <h2 className="text-lg font-bold text-stone-900">एम्बुलेंस गाड़ियाँ व कवरेज</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="गाड़ी का नाम (जैसे वैन 1)"
          className="min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value as Vehicle["type"])}
          className="min-h-[48px] px-3 rounded-xl border border-stone-300 text-base bg-white"
        >
          <option value="BLS">BLS (बेसिक)</option>
          <option value="ALS">ALS (एडवांस्ड)</option>
          <option value="ICU">ICU वैन</option>
          <option value="patient_transport">मरीज़ वाहन</option>
          <option value="dead_body_van">शव वाहन</option>
        </select>
        <input
          value={regNoMasked}
          onChange={(e) => setRegNoMasked(e.target.value)}
          placeholder="नंबर (जैसे UP-38 •• 1234)"
          className="min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
        />
      </div>
      <button
        type="button"
        onClick={addVehicle}
        className="min-h-[48px] px-4 rounded-xl bg-red-50 text-red-800 font-semibold text-base"
      >
        + गाड़ी जोड़ें
      </button>
      {vehicles.length > 0 && (
        <div className="space-y-2">
          {vehicles.map((v) => (
            <div key={v.id} className="p-3 rounded-xl border border-stone-200 flex items-center justify-between">
              <div>
                <p className="font-semibold text-base">{v.label}</p>
                <p className="text-sm text-stone-500">
                  {v.type} {v.regNoMasked ? `• ${v.regNoMasked}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVehicles((prev) => prev.filter((x) => x.id !== v.id))}
                className="text-sm text-red-600 font-medium"
              >
                हटाएँ
              </button>
            </div>
          ))}
        </div>
      )}
      <input
        value={coverage}
        onChange={(e) => setCoverage(e.target.value)}
        placeholder="अपना सेवा क्षेत्र लिखें"
        className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
      />
      <div className="grid grid-cols-2 gap-2">
        <input
          type="number"
          value={baseFare}
          onChange={(e) => setBaseFare(e.target.value)}
          placeholder="बेस किराया ₹"
          className="min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
        />
        <input
          type="number"
          value={ratePerKm}
          onChange={(e) => setRatePerKm(e.target.value)}
          placeholder="प्रति किमी ₹"
          className="min-h-[48px] px-3 rounded-xl border border-stone-300 text-base"
        />
      </div>
      <button
        type="button"
        disabled={saving}
        onClick={() =>
          onUpdateProfile({
            vehicles,
            coverageAreas: coverage.split(",").map((s) => s.trim()).filter(Boolean),
            baseFare: baseFare ? Number(baseFare) : undefined,
            ratePerKm: ratePerKm ? Number(ratePerKm) : undefined,
          })
        }
        className="w-full min-h-[48px] rounded-xl bg-red-600 text-white font-semibold text-base"
      >
        फ़्लीट जानकारी सेव करें
      </button>
    </div>
  );
}

