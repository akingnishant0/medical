"use client";

import type React from "react";
import { useState } from "react";
import { Phone, ShieldCheck, AlertTriangle, MapPin, Clock, Truck } from "lucide-react";
import type { CategoryConfig, PublicSectionId } from "@/config/categories";
import type { PilotFeatureFlags } from "@/lib/features";
import { formatMinutesAgoHi } from "@/modules/types";

export interface PublicShopView {
  id: string;
  slug: string;
  name: string;
  category: string;
  categoryId?: string;
  address: string;
  area: string;
  pincode: string | null;
  phone: string;
  location: { lat: number; lng: number };
  openingHours: string;
  openNow: boolean;
  homeDelivery: boolean;
  deliveryRadiusKm: number;
  profile?: Record<string, unknown>;
  liveStatus?: Record<string, unknown>;
  liveStatusUpdatedAt?: string | null;
  verifiedBadges?: string[];
  serviceProfile?: {
    visitingFee: number | null;
    experienceYears: string;
    serviceAreas: string;
    specialization: string;
    servicesList: Array<{ id: string; name: string; rate: string; note?: string }>;
  } | null;
}

export interface PublicSectionProps {
  shop: PublicShopView;
  categoryConfig: CategoryConfig;
  featureFlags: Partial<PilotFeatureFlags>;
  onOpenInquiry?: () => void;
  legacyItemsSection?: React.ReactNode;
  legacyLicencesSection?: React.ReactNode;
}

export function formatHoursHi(openingHours?: string | null): string {
  const raw = (openingHours || "").trim();
  if (!raw) return "09:00 – 21:00";
  if (raw === "00:00-23:59" || /24\s*[x*×/]?\s*7|24\s*घंटे/i.test(raw)) return "24 घंटे खुला";
  const m = raw.match(/^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/);
  if (!m) return raw;
  const fmtTime = (hStr: string, mStr: string) => {
    const h = Number(hStr);
    const min = Number(mStr);
    const period = h < 12 ? "सुबह" : h < 17 ? "दोपहर" : h < 21 ? "शाम" : "रात";
    const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return min === 0 ? `${period} ${h12}` : `${period} ${h12}:${mStr}`;
  };
  return `${fmtTime(m[1], m[2])} – ${fmtTime(m[3], m[4])}`;
}

export function formatCleanAddress(address?: string | null, area?: string | null): string {
  const addr = (address || "").trim();
  const ar = (area || "").trim();
  if (!addr) return ar;
  if (!ar) return addr;
  if (addr.toLowerCase().includes(ar.toLowerCase())) return addr;
  return `${addr}, ${ar}`;
}

function SelfDeclaredTag({ updatedAt }: { updatedAt?: string | null }) {
  return (
    <span
      suppressHydrationWarning
      className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700"
    >
      स्व-घोषित • {formatMinutesAgoHi(updatedAt)}
    </span>
  );
}

function ageMs(iso?: string | null): number {
  if (!iso) return Infinity;
  return Math.max(0, Date.now() - new Date(iso).getTime());
}

export const PUBLIC_SECTION_REGISTRY: Record<PublicSectionId, React.ComponentType<PublicSectionProps>> = {
  emergency_108_banner: ({ shop, categoryConfig }) => {
    const profile = shop.profile || {};
    const live = shop.liveStatus || {};
    const show =
      categoryConfig.id === "ambulance" ||
      (categoryConfig.id === "health" && (profile.facilityType === "hospital" || Boolean(live.emergencyOpen)));
    if (!show) return null;
    return (
      <div className="bg-red-600 text-white rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2 text-sm sm:text-base font-bold">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>जान का ख़तरा हो तो 108 पर कॉल करें</span>
        </div>
        <a
          href="tel:108"
          className="min-h-[44px] px-4 rounded-xl bg-white text-red-700 font-bold text-sm inline-flex items-center gap-1.5"
        >
          <Phone className="w-4 h-4" /> 108 कॉल करें
        </a>
      </div>
    );
  },

  offers: ({ shop }) => {
    const offer = shop.liveStatus?.todayOffer;
    if (!offer) return null;
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-sm font-semibold text-amber-950">
        🎉 आज का ऑफ़र: {String(offer)}
      </div>
    );
  },

  items: ({ legacyItemsSection }) => <>{legacyItemsSection || null}</>,

  delivery: ({ shop }) => {
    const delivery = Boolean(shop.homeDelivery || shop.profile?.delivery);
    if (!delivery) return null;
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3 text-base">
        <Truck className="w-5 h-5 text-emerald-700 shrink-0" />
        <span>
          होम डिलीवरी उपलब्ध ({shop.deliveryRadiusKm || 2} किमी तक)
        </span>
      </div>
    );
  },

  timings: ({ shop }) => (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-2 text-base">
      <div className="flex items-center gap-2">
        <Clock className="w-5 h-5 text-slate-600" />
        <span>खुलने का समय: {formatHoursHi(shop.openingHours)}</span>
      </div>
      <span
        className={`text-xs font-bold px-2.5 py-1 rounded-full ${
          shop.openNow ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"
        }`}
      >
        {shop.openNow ? "अभी खुला" : "बंद"}
      </span>
    </div>
  ),

  map: ({ shop }) => (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <MapPin className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-base font-semibold text-slate-900">{formatCleanAddress(shop.address, shop.area)}</p>
          {shop.pincode && <p className="text-sm text-slate-500">पिनकोड: {shop.pincode}</p>}
        </div>
      </div>
      <a
        href={`https://www.google.com/maps/dir/?api=1&destination=${shop.location.lat},${shop.location.lng}`}
        target="_blank"
        rel="noreferrer"
        className="min-h-[44px] px-3.5 rounded-xl bg-slate-900 text-white text-sm font-semibold inline-flex items-center shrink-0"
      >
        रास्ता देखें
      </a>
    </div>
  ),

  licences: ({ legacyLicencesSection }) => <>{legacyLicencesSection || null}</>,

  doctors_opd: ({ shop, featureFlags }) => {
    if (!featureFlags.FEATURE_DOCTOR_DIRECTORY) return null;
    const doctors = (shop.profile?.doctors as Array<{
      id?: string;
      name: string;
      qualification: string;
      speciality: string;
      regNo?: string;
      opdDays: string;
      opdTime: string;
      fee: number;
      updatedAt?: string;
    }>) || [];
    const docVerified = (shop.verifiedBadges || []).includes("doctor_reg");
    if (!doctors.length) return null;
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-lg font-bold text-slate-900">OPD डॉक्टर व समय</h2>
          <SelfDeclaredTag updatedAt={shop.liveStatusUpdatedAt} />
        </div>
        <div className="space-y-2.5">
          {doctors.map((d, i) => {
            const docUpdated = d.updatedAt || shop.liveStatusUpdatedAt;
            const daysOld = docUpdated ? Math.max(0, Math.floor(ageMs(docUpdated) / (24 * 60 * 60 * 1000))) : null;
            const isOld = docUpdated ? ageMs(docUpdated) > thirtyDaysMs : false;
            return (
              <div key={d.id || `${d.name}-${i}`} className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="font-bold text-base text-slate-900">
                    {d.name} {d.qualification ? `(${d.qualification})` : ""}
                  </p>
                  <span className="text-sm font-bold text-sky-800">₹{d.fee}</span>
                </div>
                <p className="text-sm text-slate-600">
                  {d.speciality} • {d.opdDays} ({d.opdTime})
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {daysOld !== null ? `अपडेट: ${daysOld} दिन पहले` : "अपडेट: आज"}
                  {isOld && (
                    <span className="ml-2 text-amber-800 font-semibold">
                      • समय बदल सकता है, कॉल करके पक्का करें
                    </span>
                  )}
                </p>
                {docVerified && d.regNo && (
                  <p className="text-xs text-emerald-800 font-semibold mt-1 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> ✓ सत्यापित रजि. नं.: {d.regNo}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  },

  departments: ({ shop }) => {
    const depts = (shop.profile?.departments as string[]) || [];
    if (!depts.length) return null;
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
        <h2 className="text-base font-bold text-slate-900">विभाग</h2>
        <div className="flex flex-wrap gap-2">
          {depts.map((d) => (
            <span key={d} className="px-3 py-1 rounded-full bg-sky-50 text-sky-900 text-sm font-medium">
              {d}
            </span>
          ))}
        </div>
      </div>
    );
  },

  facilities: ({ shop }) => {
    const facilities = (shop.profile?.facilities as string[]) || [];
    if (!facilities.length) return null;
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
        <h2 className="text-base font-bold text-slate-900">उपलब्ध सुविधाएँ</h2>
        <div className="flex flex-wrap gap-2">
          {facilities.map((f) => (
            <span key={f} className="px-3 py-1 rounded-full bg-slate-100 text-slate-800 text-sm font-medium uppercase">
              {f}
            </span>
          ))}
        </div>
      </div>
    );
  },

  empanelments: ({ shop }) => {
    const empanelments = (shop.profile?.empanelments as string[]) || [];
    const verified = (shop.verifiedBadges || []).includes("empanelment_doc");
    if (!empanelments.length || !verified) return null;
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
        <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700" /> ✓ सत्यापित पैनल / बीमा
        </h2>
        <div className="flex flex-wrap gap-2">
          {empanelments.map((e) => (
            <span key={e} className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-900 text-sm font-semibold">
              {e}
            </span>
          ))}
        </div>
      </div>
    );
  },

  beds: ({ shop }) => {
    const sixHoursMs = 6 * 60 * 60 * 1000;
    const gen = shop.liveStatus?.bedsGeneralFree;
    const icu = shop.liveStatus?.bedsIcuFree;
    if (gen === undefined && icu === undefined) return null;
    if (ageMs(shop.liveStatusUpdatedAt) > sixHoursMs) {
      return (
        <div className="bg-slate-100 rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-slate-700">बेड की जानकारी पुरानी है, कॉल करके पूछें</p>
          <a
            href={`tel:${shop.phone}`}
            className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-bold inline-flex items-center gap-1.5"
          >
            <Phone className="w-4 h-4" /> कॉल करें
          </a>
        </div>
      );
    }
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-bold text-slate-900">खाली बेड</h2>
          <SelfDeclaredTag updatedAt={shop.liveStatusUpdatedAt} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {gen !== undefined && (
            <div className="p-3 rounded-xl bg-sky-50 text-center">
              <p className="text-xs text-sky-900">जनरल बेड</p>
              <p className="text-2xl font-bold text-sky-950">{Number(gen)}</p>
            </div>
          )}
          {icu !== undefined && (
            <div className="p-3 rounded-xl bg-sky-50 text-center">
              <p className="text-xs text-sky-900">ICU बेड</p>
              <p className="text-2xl font-bold text-sky-950">{Number(icu)}</p>
            </div>
          )}
        </div>
      </div>
    );
  },

  vehicles: ({ shop }) => {
    const vehicles = (shop.profile?.vehicles as Array<{
      id: string;
      label: string;
      type: string;
      ac: boolean;
      oxygen: boolean;
      ventilator: boolean;
    }>) || [];
    const liveVehicles = (shop.liveStatus?.vehicles as Record<string, { status: string; updatedAt: string }>) || {};
    if (!vehicles.length) return null;
    const thirtyMinMs = 30 * 60 * 1000;

    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-lg font-bold text-slate-900">एम्बुलेंस गाड़ियाँ</h2>
          <SelfDeclaredTag updatedAt={shop.liveStatusUpdatedAt} />
        </div>
        <div className="space-y-2.5">
          {vehicles.map((v) => {
            const st = liveVehicles[v.id];
            const isStale = !st || ageMs(st.updatedAt) > thirtyMinMs;
            const statusText = isStale
              ? "स्टेटस पुराना है, कॉल करके पूछें"
              : st.status === "available"
                ? "उपलब्ध"
                : st.status === "on_trip"
                  ? "ट्रिप पर"
                  : "ऑफ़लाइन";
            return (
              <div key={v.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <p className="font-bold text-base text-slate-900">
                    {v.label} ({v.type})
                  </p>
                  <p className="text-xs text-slate-600">
                    {v.ac ? "AC" : "Non-AC"} {v.oxygen ? "• Oxygen" : ""} {v.ventilator ? "• Ventilator" : ""}
                  </p>
                </div>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    isStale
                      ? "bg-amber-100 text-amber-900"
                      : st.status === "available"
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {statusText}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  },

  coverage: ({ shop }) => {
    const areas = (shop.profile?.coverageAreas as string[]) || [];
    if (!areas.length) return null;
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
        <h2 className="text-base font-bold text-slate-900">सेवा क्षेत्र</h2>
        <p className="text-base text-slate-700">{areas.join(", ")}</p>
      </div>
    );
  },

  rates: ({ shop }) => {
    const baseFare = shop.profile?.baseFare;
    const ratePerKm = shop.profile?.ratePerKm;
    if (baseFare === undefined && ratePerKm === undefined) return null;
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">किराया दरें</h2>
          <SelfDeclaredTag updatedAt={shop.liveStatusUpdatedAt} />
        </div>
        <p className="text-base text-slate-800">
          {baseFare !== undefined ? `बेस किराया: ₹${String(baseFare)} ` : ""}
          {ratePerKm !== undefined ? `• ₹${String(ratePerKm)}/किमी` : ""}
        </p>
      </div>
    );
  },

  notices: ({ shop }) => {
    const notice = shop.liveStatus?.notice || shop.liveStatus?.specialEvent;
    if (!notice) return null;
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-base text-amber-950">
        📢 <strong>सूचना:</strong> {String(notice)}
      </div>
    );
  },

  gallery: ({ shop }) => {
    const gallery = (shop.profile?.gallery as Array<{ url: string; caption?: string }>) || [];
    if (!gallery.length) return null;
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
        <h2 className="font-bold text-base text-slate-900">फ़ोटो गैलरी</h2>
        <div className="grid grid-cols-2 gap-2.5">
          {gallery.map((g, i) => (
            <div key={i} className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
              <img src={g.url} alt={g.caption || shop.name} className="w-full h-32 object-cover" />
              {g.caption && <p className="p-2 text-xs text-slate-700">{g.caption}</p>}
            </div>
          ))}
        </div>
      </div>
    );
  },

  about: ({ shop }) => {
    const sp = shop.serviceProfile;
    if (!sp?.specialization && !sp?.serviceAreas) return null;
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1 text-base">
        <h2 className="font-bold text-slate-900">परिचय</h2>
        {sp.specialization && <p className="text-slate-700">{sp.specialization}</p>}
        {sp.serviceAreas && <p className="text-sm text-slate-500">सेवा क्षेत्र: {sp.serviceAreas}</p>}
      </div>
    );
  },

  services: ({ shop }) => {
    const list = shop.serviceProfile?.servicesList || [];
    if (!list.length) return null;
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
        <h2 className="font-bold text-base text-slate-900">सेवाएँ व रेट</h2>
        {list.map((s) => (
          <div key={s.id} className="flex justify-between text-base border-b border-slate-100 pb-1.5 last:border-0">
            <span>{s.name}</span>
            <strong>{s.rate}</strong>
          </div>
        ))}
      </div>
    );
  },

  contact: ({ shop }) => (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3">
      <div>
        <p className="text-sm text-slate-500">संपर्क फ़ोन</p>
        <p className="text-base font-bold text-slate-900">{shop.phone}</p>
      </div>
      <a
        href={`tel:${shop.phone}`}
        className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white font-semibold text-sm inline-flex items-center gap-1.5"
      >
        <Phone className="w-4 h-4" /> कॉल करें
      </a>
    </div>
  ),

};

