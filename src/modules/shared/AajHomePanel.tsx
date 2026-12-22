"use client";

import { useEffect, useState } from "react";
import { Clock, ArrowRight } from "lucide-react";
import { formatMinutesAgoHi, type ModulePanelProps } from "../types";

export function AajHomePanel({
  shop,
  categoryConfig,
  featureFlags,
  stockSummary,
  inquiriesCount = 0,
  onUpdateLiveStatus,
  onNavigateModule,
}: ModulePanelProps) {
  const live = shop.liveStatus || {};
  const profile = shop.profile || {};
  const catId = categoryConfig.id;
  const updatedLabel = formatMinutesAgoHi(shop.liveStatusUpdatedAt);

  const [apptCounts, setApptCounts] = useState<{ newCount: number; todayCount: number }>({
    newCount: 0,
    todayCount: 0,
  });
  const [planExpiryDays, setPlanExpiryDays] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const isExpCheck = Boolean(featureFlags?.FEATURE_PAID_PLANS);
    if (isExpCheck) {
      fetch("/api/shop/plan", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { expiringSoon?: boolean; daysUntilExpiry?: number | null } | null) => {
          if (active && d?.expiringSoon) {
            setPlanExpiryDays(d.daysUntilExpiry ?? 0);
          }
        })
        .catch(() => {});
    }
    if (catId === "health") {
      const isLab = profile.facilityType === "lab";
      const url = isLab ? "/api/shop/bookings?view=new" : "/api/shop/appointments?view=new";
      fetch(url, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { newCount?: number; todayCount?: number; bookings?: unknown[] } | null) => {
          if (active && d) {
            setApptCounts({
              newCount: d.newCount || 0,
              todayCount: d.todayCount ?? (d.bookings ? d.bookings.length : 0),
            });
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [catId, profile.facilityType, featureFlags?.FEATURE_PAID_PLANS]);


  const renderQuickActions = () => (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
      {categoryConfig.dashboard.quickActions.map((qa) => (
        <button
          key={qa.id}
          type="button"
          onClick={() => qa.moduleId && onNavigateModule(qa.moduleId)}
          className="min-h-[48px] px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-left flex items-center justify-between gap-2 text-[15px] font-medium text-stone-800 shadow-xs"
        >
          <span>{qa.labelHi}</span>
          <ArrowRight className="w-4 h-4 text-stone-400 shrink-0" />
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      {planExpiryDays !== null && (
        <button
          type="button"
          onClick={() => onNavigateModule("plan")}
          className="w-full rounded-2xl border border-amber-300 bg-amber-50 p-3 text-left text-xs font-bold text-amber-950"
        >
          ⏰ आपका प्लान {planExpiryDays} दिन में समाप्त होने वाला है — अभी रिन्यू करें →
        </button>
      )}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-stone-900">आज का कंट्रोल पैनल</h2>
          <p className="text-sm text-stone-500 flex items-center gap-1.5 mt-0.5">
            <Clock className="w-3.5 h-3.5" />
            <span>{updatedLabel}</span>
          </p>
        </div>
        <span className="text-2xl" aria-hidden>
          {categoryConfig.emoji}
        </span>
      </div>

      {/* Category-specific Aaj Widgets */}
      {catId === "ambulance" && (
        <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-base text-stone-900">गाड़ियों की लाइव स्थिति</h3>
            <button
              type="button"
              onClick={() => onNavigateModule("fleet")}
              className="text-sm font-medium text-red-700 underline"
            >
              गाड़ी जोड़ें / बदलें
            </button>
          </div>
          {((profile.vehicles as Array<{ id: string; label: string; type: string }> | undefined) || []).length === 0 ? (
            <div className="p-4 rounded-xl bg-stone-50 text-center space-y-2">
              <p className="text-base text-stone-600">अभी कोई एम्बुलेंस गाड़ी नहीं जोड़ी गई है।</p>
              <button
                type="button"
                onClick={() => onNavigateModule("fleet")}
                className="min-h-[48px] px-4 py-2 rounded-xl bg-red-600 text-white font-medium text-base"
              >
                पहली गाड़ी जोड़ें
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {((profile.vehicles as Array<{ id: string; label: string; type: string }>) || []).map((v) => {
                const vehiclesLive = (live.vehicles as Record<string, { status: string }> | undefined) || {};
                const cur = vehiclesLive[v.id]?.status || "available";
                return (
                  <div key={v.id} className="p-3 rounded-xl border border-stone-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-base text-stone-900">{v.label}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-stone-100 text-stone-700">{v.type}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: "available", label: "उपलब्ध", cls: "bg-emerald-600 text-white" },
                          { id: "on_trip", label: "ट्रिप पर", cls: "bg-amber-600 text-white" },
                          { id: "offline", label: "ऑफ़लाइन", cls: "bg-stone-700 text-white" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onUpdateLiveStatus({
                              vehicles: {
                                ...vehiclesLive,
                                [v.id]: { status: opt.id, updatedAt: new Date().toISOString() },
                              },
                            })
                          }
                          className={`min-h-[48px] rounded-xl text-sm font-semibold transition ${
                            cur === opt.id ? opt.cls : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {catId === "health" && (
        <div className="space-y-3">
          {profile.facilityType === "lab" ? (
            <button
              type="button"
              onClick={() => onNavigateModule("bookings")}
              className="w-full bg-white rounded-2xl border border-stone-200 p-4 flex items-center justify-between text-left"
            >
              <div>
                <p className="font-semibold text-base text-stone-900">
                  सैंपल कलेक्शन: {apptCounts.newCount} नए अनुरोध
                </p>
                <p className="text-sm text-stone-500">
                  आज के कलेक्शन: {apptCounts.todayCount} • क्लिक करके देखें
                </p>
              </div>
              <ArrowRight className="w-5 h-5 text-stone-400" />
            </button>
          ) : profile.facilityType !== "clinic" && (
            <div className="bg-white rounded-2xl border border-stone-200 p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-base text-stone-900">इमरजेंसी सेवा</p>
                <p className="text-sm text-stone-500">पब्लिक पेज पर लाइव स्थिति दिखती है</p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateLiveStatus({ emergencyOpen: !live.emergencyOpen })}
                className={`min-h-[48px] px-5 rounded-xl font-semibold text-base ${
                  live.emergencyOpen ? "bg-emerald-600 text-white" : "bg-stone-200 text-stone-800"
                }`}
              >
                {live.emergencyOpen ? "चालू है" : "बंद है"}
              </button>
            </div>
          )}
          {profile.facilityType === "clinic" && (
            <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-base text-stone-900">आज की OPD स्थिति</p>
                <p className="text-sm text-stone-500">मरीज़ कतार, टोकन और पर्ची (Rx) के लिए</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "open", label: "🟢 OPD चालू", cls: "bg-emerald-600 text-white" },
                    { id: "break", label: "☕ ब्रेक", cls: "bg-amber-500 text-white" },
                    { id: "closed", label: "🔴 बंद", cls: "bg-stone-700 text-white" },
                  ] as const
                ).map((st) => {
                  const active = (live.opdStatus || "open") === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onUpdateLiveStatus({ opdStatus: st.id })}
                      className={`min-h-[42px] px-3 rounded-xl text-xs font-bold cursor-pointer ${
                        active ? st.cls : "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {profile.facilityType !== "clinic" && profile.facilityType !== "lab" && (
            <div className="grid grid-cols-2 gap-3">
              {[
                { key: "bedsGeneralFree", label: "खाली जनरल बेड" },
                { key: "bedsIcuFree", label: "खाली ICU बेड" },
              ].map((bed) => {
                const count = Number(live[bed.key] ?? 0);
                return (
                  <div key={bed.key} className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2">
                    <p className="text-sm font-medium text-stone-600">{bed.label}</p>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateLiveStatus({ [bed.key]: Math.max(0, count - 1) })}
                        className="min-h-[48px] min-w-[48px] rounded-xl bg-stone-100 text-xl font-bold text-stone-800"
                      >
                        −
                      </button>
                      <span className="text-2xl font-bold text-stone-900">{count}</span>
                      <button
                        type="button"
                        onClick={() => onUpdateLiveStatus({ [bed.key]: count + 1 })}
                        className="min-h-[48px] min-w-[48px] rounded-xl bg-sky-600 text-xl font-bold text-white"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigateModule("appointments")}
              className="bg-white rounded-2xl border border-stone-200 p-4 text-left"
            >
              <p className="text-xs text-stone-500">आज के अपॉइंटमेंट</p>
              <p className="text-2xl font-bold text-sky-900 mt-1">{apptCounts.todayCount}</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule("appointments")}
              className="bg-white rounded-2xl border border-stone-200 p-4 text-left"
            >
              <p className="text-xs text-stone-500">नए अनुरोध</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1">{apptCounts.newCount}</p>
            </button>
          </div>
          <div className="bg-white rounded-2xl border border-stone-200 p-4 flex items-center justify-between">
            <div>
              <p className="font-semibold text-base text-stone-900">
                आज के OPD डॉक्टर: {((profile.doctors as unknown[]) || []).length}
              </p>
              <p className="text-sm text-stone-500">नई पूछताछ: {inquiriesCount}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule("opd_doctors")}
              className="min-h-[48px] px-4 rounded-xl bg-sky-50 text-sky-800 font-medium text-sm"
            >
              OPD देखें
            </button>
          </div>
        </div>
      )}

      {catId === "medical" && (
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateModule("customer_lists")}
            className="bg-white rounded-2xl border border-stone-200 p-3.5 text-left"
          >
            <p className="text-xs text-stone-500">ग्राहक लिस्ट</p>
            <p className="text-2xl font-bold text-stone-900 mt-1">{stockSummary?.pendingListsCount ?? 0}</p>
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule("stock")}
            className="bg-white rounded-2xl border border-stone-200 p-3.5 text-left"
          >
            <p className="text-xs text-stone-500">कम / खत्म स्टॉक</p>
            <p className="text-2xl font-bold text-amber-700 mt-1">
              {(stockSummary?.lowCount ?? 0) + (stockSummary?.outCount ?? 0)}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule("stock")}
            className="bg-white rounded-2xl border border-stone-200 p-3.5 text-left"
          >
            <p className="text-xs text-stone-500">कुल आइटम</p>
            <p className="text-2xl font-bold text-stone-900 mt-1">{stockSummary?.totalCount ?? 0}</p>
          </button>
        </div>
      )}

      {catId === "other" && (
        <div className="bg-white rounded-2xl border border-stone-200 p-4 flex items-center justify-between">
          <div>
            <p className="font-semibold text-base text-stone-900">आज की स्थिति व पूछताछ</p>
            <p className="text-sm text-stone-500">नई पूछताछ: {inquiriesCount}</p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateLiveStatus({ openNow: live.openNow === false })}
            className={`min-h-[48px] px-4 rounded-xl font-semibold text-sm ${
              live.openNow !== false ? "bg-emerald-600 text-white" : "bg-stone-200 text-stone-800"
            }`}
          >
            {live.openNow !== false ? "उपलब्ध हूँ" : "अभी व्यस्त"}
          </button>
        </div>
      )}

      {renderQuickActions()}
    </div>
  );
}
