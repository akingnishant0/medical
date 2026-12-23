"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Stethoscope, BadgeCheck, MapPin, Clock, ShieldCheck, Search } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface PublicDoctor {
  id: string;
  doctorName: string;
  qualification: string;
  councilName: string;
  registrationNo: string | null;
  establishmentRegNo: string | null;
  clinicName: string;
  clinicAddress: string;
  district: string;
  state: string;
  timings: string;
  feesInr: number | null;
  verified: boolean;
  verificationLabel: string;
}

export default function DoctorsPage() {
  const { t } = useI18n();
  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);
  const [directoryEnabled, setDirectoryEnabled] = useState<boolean | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [form, setForm] = useState({
    doctorName: "",
    qualification: "MBBS",
    registrationNo: "",
    councilName: "Uttar Pradesh Medical Council (NMC)",
    clinicName: "",
    clinicAddress: "",
    district: "",
    state: "Uttar Pradesh",
    timings: "10:00-14:00, 17:00-20:00",
    feesInr: "",
    establishmentRegNo: "",
  });

  const load = async () => {
    const fRes = await fetch("/api/features").catch(() => null);
    const fJson = fRes && fRes.ok ? ((await fRes.json()) as { FEATURE_DOCTOR_DIRECTORY?: boolean }) : {};
    const enabled = Boolean(fJson.FEATURE_DOCTOR_DIRECTORY);
    setDirectoryEnabled(enabled);
    if (!enabled) return;

    const r = await fetch("/api/doctors");
    if (r.ok) {
      const d = (await r.json()) as { doctors: PublicDoctor[] };
      setDoctors(d.doctors || []);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/features")
      .then((r) => (r.ok ? r.json() : {}))
      .then(async (fJson: { FEATURE_DOCTOR_DIRECTORY?: boolean }) => {
        if (!active) return;
        const enabled = Boolean(fJson.FEATURE_DOCTOR_DIRECTORY);
        setDirectoryEnabled(enabled);
        if (!enabled) return;
        const r = await fetch("/api/doctors");
        if (active && r.ok) {
          const d = (await r.json()) as { doctors: PublicDoctor[] };
          setDoctors(d.doctors || []);
        }
      })
      .catch(() => {
        if (active) setDirectoryEnabled(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const r = await fetch("/api/doctors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        feesInr: form.feesInr ? Number(form.feesInr) : null,
        establishmentRegNo: form.establishmentRegNo || null,
      }),
    });
    const d = (await r.json()) as { ok?: boolean; error?: string };
    if (!r.ok || !d.ok) {
      setErr(d.error || "सबमिट नहीं हो सका।");
      return;
    }
    setMsg("क्लिनिक जानकारी प्राप्त हुई। एडमिन सत्यापन के बाद ही रजिस्ट्रेशन नंबर व 'सत्यापित' बैज दिखेगा।");
    setShowForm(false);
    await load();
  };

  const filteredDoctors = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return doctors;
    return doctors.filter((d) =>
      `${d.doctorName} ${d.qualification} ${d.clinicName} ${d.clinicAddress} ${d.district}`.toLowerCase().includes(q)
    );
  }, [doctors, searchTerm]);

  if (directoryEnabled === false) {
    return (
      <div className="max-w-lg mx-auto mt-8 bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-3">
        <h1 className="text-lg font-bold text-[#0A5A72]">{t("डॉक्टर व क्लिनिक निर्देशिका अभी बंद है", "Doctors & Clinics Directory is currently off")}</h1>
        <p className="text-xs text-slate-500">
          {t("यह सुविधा अभी पायलट में उपलब्ध नहीं है।", "This feature is not enabled in this pilot yet.")}
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-[#0A5A72] text-white text-xs font-bold"
        >
          {t("होम पर वापस जाएँ", "Back to Home")}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="relative overflow-hidden bg-gradient-to-br from-[#074457] via-[#0A5A72] to-[#0B8763] text-white rounded-3xl p-6 space-y-4 shadow-lift">
        <div className="absolute inset-0 bg-cross-grid opacity-50 pointer-events-none" aria-hidden />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-200">
              <Stethoscope className="w-4 h-4 text-[#0FA67A]" />
              {t("डॉक्टर और क्लिनिक निर्देशिका", "Doctors & Clinics Directory")}
            </div>
            <h1 className="text-2xl font-bold">{t("नज़दीकी डॉक्टर व क्लिनिक", "Nearby Doctors & Clinics")}</h1>
            <p className="text-xs text-slate-200">
              {t(
                "मेडिकल काउंसिल रजिस्ट्रेशन नंबर केवल एडमिन द्वारा सत्यापित होने के बाद ही पब्लिक पेज पर दिखता है।",
                "Medical council registration numbers are displayed publicly only after admin verification."
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="px-4 py-2.5 rounded-xl bg-[#0FA67A] hover:bg-[#0B8763] text-white text-xs font-bold cursor-pointer"
          >
            {showForm ? t("फ़ॉर्म बंद करें", "Close Form") : t("+ क्लिनिक जोड़ें", "+ Register Clinic")}
          </button>
        </div>
        <div className="relative flex items-center gap-2 bg-white/15 border border-white/20 rounded-2xl p-1.5 max-w-xl">
          <Search className="w-4 h-4 text-emerald-100 ml-2.5 shrink-0" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t("डॉक्टर, विशेषज्ञता (Cardiology, Dental) या क्षेत्र खोजें...", "Search doctor, speciality (Cardiology, Dental) or area...")}
            className="w-full bg-transparent text-sm text-white placeholder:text-emerald-100/80 px-2 py-2 outline-none"
          />
        </div>
      </div>

      {msg && <div className="p-3.5 rounded-2xl bg-[#E3F6EF] text-[#0B8763] text-xs font-bold">{msg}</div>}
      {err && <div className="p-3.5 rounded-2xl bg-rose-50 text-rose-700 text-xs font-bold">{err}</div>}

      {showForm && (
        <form onSubmit={submit} className="bg-white rounded-3xl border border-[#D4E6EC] p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <input required placeholder="डॉक्टर का नाम *" value={form.doctorName} onChange={(e) => setForm({ ...form, doctorName: e.target.value })} className="rounded-xl border px-3 py-2.5" />
          <input required placeholder="योग्यता (जैसे: MBBS, MD) *" value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} className="rounded-xl border px-3 py-2.5" />
          <input required placeholder="मेडिकल काउंसिल रजिस्ट्रेशन नं. *" value={form.registrationNo} onChange={(e) => setForm({ ...form, registrationNo: e.target.value })} className="rounded-xl border px-3 py-2.5" />
          <input required placeholder="काउंसिल का नाम (NMC / State Council) *" value={form.councilName} onChange={(e) => setForm({ ...form, councilName: e.target.value })} className="rounded-xl border px-3 py-2.5" />
          <input placeholder="क्लिनिक का नाम" value={form.clinicName} onChange={(e) => setForm({ ...form, clinicName: e.target.value })} className="rounded-xl border px-3 py-2.5" />
          <input required placeholder="क्लिनिक का पता *" value={form.clinicAddress} onChange={(e) => setForm({ ...form, clinicAddress: e.target.value })} className="rounded-xl border px-3 py-2.5" />
          <input required placeholder="ज़िला / शहर *" value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} className="rounded-xl border px-3 py-2.5" />
          <input placeholder="राज्य (जैसे: Uttar Pradesh)" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="rounded-xl border px-3 py-2.5" />
          <input placeholder="समय (जैसे: 10:00-14:00)" value={form.timings} onChange={(e) => setForm({ ...form, timings: e.target.value })} className="rounded-xl border px-3 py-2.5" />
          <input placeholder="फ़ीस ₹ (वैकल्पिक)" type="number" value={form.feesInr} onChange={(e) => setForm({ ...form, feesInr: e.target.value })} className="rounded-xl border px-3 py-2.5" />
          <input placeholder="क्लिनिक एस्टैब्लिशमेंट रजि. नं. (राज्य नियम अनुसार)" value={form.establishmentRegNo} onChange={(e) => setForm({ ...form, establishmentRegNo: e.target.value })} className="sm:col-span-2 rounded-xl border px-3 py-2.5" />
          <button type="submit" className="sm:col-span-2 py-3 rounded-xl bg-[#0A5A72] text-white font-bold cursor-pointer">
            सत्यापन के लिए भेजें
          </button>
        </form>
      )}

      {filteredDoctors.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#D4E6EC] p-8 text-center text-sm text-slate-500">
          {doctors.length === 0
            ? "अभी कोई क्लिनिक दर्ज नहीं है। ऊपर “+ क्लिनिक जोड़ें” से जोड़ें।"
            : t("खोज से मेल खाने वाला कोई डॉक्टर नहीं मिला।", "No matching doctors found.")}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDoctors.map((d) => (
            <div key={d.id} className="bg-white rounded-2xl border border-[#D4E6EC] shadow-card p-5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold text-base text-[#0A5A72]">{d.doctorName}</h2>
                  <p className="text-xs text-slate-600">{d.qualification} • {d.councilName}</p>
                </div>
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold ${d.verified ? "bg-[#E3F6EF] text-[#0B8763]" : "bg-amber-50 text-amber-800"}`}>
                  {d.verified ? <BadgeCheck className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                  {d.verificationLabel}
                </span>
              </div>
              {d.clinicName && <div className="text-xs font-semibold text-[#0A5A72]">{d.clinicName}</div>}
              <p className="text-xs text-slate-600 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {d.clinicAddress}, {d.district}</p>
              <p className="text-xs text-slate-600 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {d.timings} {d.feesInr ? `• फ़ीस ₹${d.feesInr}` : ""}</p>
              {d.verified && d.registrationNo && (
                <div className="text-[11px] font-mono bg-[#E7F3F6] text-[#0A5A72] px-2.5 py-1 rounded-lg inline-block">
                  Reg No: {d.registrationNo} {d.establishmentRegNo ? `• Est: ${d.establishmentRegNo}` : ""}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
