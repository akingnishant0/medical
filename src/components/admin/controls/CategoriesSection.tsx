"use client";

import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Card, Pill, STATUS_LABEL_HI, btn, dateHi, input } from "./shared";

interface CountRow {
  categoryId: string;
  total: number;
  active: number;
  verificationPending: number;
  unclaimed: number;
  expiringIn7: number;
  expired: number;
}
interface ShopRow {
  id: string;
  name: string;
  categoryId: string;
  subcategory: string | null;
  area: string;
  district: string | null;
  listStatus: string;
  planStatus: string | null;
  paidUntil: string | null;
}
interface OverviewData {
  categories: Array<{ id: string; labelHi: string; emoji: string }>;
  counts: CountRow[];
  filterOptions: { districts: string[]; subcategories: string[]; plans: string[] };
  total: number;
  shops: ShopRow[];
}
interface ShopDetail {
  shop: {
    id: string;
    name: string;
    categoryLabelHi: string;
    subcategory: string | null;
    area: string;
    district: string | null;
    pincode: string | null;
    listStatus: string;
    planStatus: string | null;
    paidUntil: string | null;
    phoneMasked: string;
    profile: Record<string, unknown>;
  };
  documents: Array<{ id: string; title: string; verifiedAt: string | null; validTill: string | null }>;
  planHistory: Array<{ id: string; planId: string; period: string; amountInr: number; status: string; paidUntil?: string | null; createdAt: string; adminReason?: string | null }>;
  moduleStates: Array<{ moduleId: string; enabled: boolean; setBy: string; reason?: string | null }>;
  history: Array<{ id: string; action: string; createdAt: string; meta: Record<string, unknown> }>;
}

const toneFor = (s: string) => (s === "active" ? "good" : s === "expiring" || s === "pending" ? "warn" : s === "expired" ? "bad" : "neutral");

export function CategoriesSection({ onOpenModules }: { onOpenModules: (shopId: string) => void }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [f, setF] = useState({ category: "", sub: "", status: "", district: "", plan: "", q: "" });
  const [detail, setDetail] = useState<ShopDetail | null>(null);

  const load = useCallback(async (filters: typeof f) => {
    const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]);
    const r = await fetch(`/api/admin/controls/overview?${qs}`, { cache: "no-store" });
    if (r.ok) setData(await r.json());
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/controls/overview", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setData(d);
      });
    return () => {
      active = false;
    };
  }, []);

  const openShop = async (id: string) => {
    const r = await fetch(`/api/admin/controls/overview?shopId=${encodeURIComponent(id)}`, { cache: "no-store" });
    if (r.ok) setDetail(await r.json());
  };

  const label = (id: string) => {
    const c = data?.categories.find((x) => x.id === id);
    return c ? `${c.emoji} ${c.labelHi}` : id;
  };

  if (detail) {
    const s = detail.shop;
    return (
      <div className="space-y-4">
        <button type="button" className={btn} onClick={() => setDetail(null)}>
          ← सूची पर लौटें
        </button>
        <Card title={s.name} right={<Pill tone={toneFor(s.listStatus)}>{STATUS_LABEL_HI[s.listStatus] || s.listStatus}</Pill>}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <dt className="text-stone-500">कैटेगरी</dt>
            <dd>{s.categoryLabelHi}{s.subcategory ? ` • ${s.subcategory}` : ""}</dd>
            <dt className="text-stone-500">इलाका</dt>
            <dd>{[s.area, s.district, s.pincode].filter(Boolean).join(", ")}</dd>
            <dt className="text-stone-500">फ़ोन</dt>
            <dd>{s.phoneMasked}</dd>
            <dt className="text-stone-500">प्लान</dt>
            <dd>{s.planStatus || "—"} • {dateHi(s.paidUntil)} तक</dd>
          </dl>
          <button type="button" className={btn} onClick={() => onOpenModules(s.id)}>
            मॉड्यूल देखें / बदलें
          </button>
        </Card>
        <Card title={`दस्तावेज़ (${detail.documents.length})`}>
          {detail.documents.length === 0 && <p className="text-sm text-stone-500">कोई दस्तावेज़ नहीं।</p>}
          <ul className="text-sm space-y-1">
            {detail.documents.map((d) => (
              <li key={d.id} className="flex justify-between gap-2">
                <span>{d.title}</span>
                <Pill tone={d.verifiedAt ? "good" : "warn"}>{d.verifiedAt ? "सत्यापित" : "बाकी"}</Pill>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="प्लान इतिहास">
          {detail.planHistory.length === 0 && <p className="text-sm text-stone-500">अभी कोई पेड प्लान नहीं।</p>}
          <ul className="text-sm space-y-1">
            {detail.planHistory.map((p) => (
              <li key={p.id}>
                {p.planId} • ₹{p.amountInr} ({p.period === "yearly" ? "साल" : "माह"}) • {p.status} • {dateHi(p.paidUntil)}
                {p.adminReason ? ` • कारण: ${p.adminReason}` : ""}
              </li>
            ))}
          </ul>
        </Card>
        <Card title="एडमिन बदलाव (इतिहास)">
          {detail.history.length === 0 && <p className="text-sm text-stone-500">कोई बदलाव दर्ज नहीं।</p>}
          <ul className="text-sm space-y-1">
            {detail.history.map((h) => (
              <li key={h.id}>
                {dateHi(h.createdAt)} • {h.action}
                {(h.meta as { reason?: string }).reason ? ` • ${(h.meta as { reason?: string }).reason}` : ""}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {(data?.counts || []).map((c) => (
          <button
            key={c.categoryId}
            type="button"
            onClick={() => {
              const next = { ...f, category: c.categoryId };
              setF(next);
              void load(next);
            }}
            className={`text-left bg-white rounded-2xl border p-3 hover:border-orange-300 ${
              f.category === c.categoryId ? "border-orange-500" : "border-stone-200"
            }`}
          >
            <p className="font-bold text-stone-900">{label(c.categoryId)}</p>
            <p className="text-xs text-stone-600 mt-1">
              कुल {c.total} • चालू {c.active} • सत्यापन बाकी {c.verificationPending} • अनक्लेम्ड {c.unclaimed}
            </p>
            <p className="text-xs mt-0.5">
              <span className="text-amber-800">7 दिन में खत्म {c.expiringIn7}</span> •{" "}
              <span className="text-red-800">खत्म {c.expired}</span>
            </p>
          </button>
        ))}
        {data && data.counts.length === 0 && <p className="text-sm text-stone-500">अभी कोई दुकान नहीं जुड़ी।</p>}
      </div>

      <Card title={`दुकानें (${data?.total ?? 0})`}>
        <form
          className="grid grid-cols-2 lg:grid-cols-6 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void load(f);
          }}
        >
          <div className="col-span-2 lg:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-3.5 text-stone-400" />
            <input className={`${input} pl-9`} placeholder="नाम, इलाका, पिनकोड…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
          </div>
          <select className={input} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} aria-label="कैटेगरी">
            <option value="">सभी कैटेगरी</option>
            {data?.categories.map((c) => (
              <option key={c.id} value={c.id}>{c.labelHi}</option>
            ))}
          </select>
          <select className={input} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} aria-label="स्थिति">
            <option value="">सभी स्थिति</option>
            {Object.entries(STATUS_LABEL_HI).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <select className={input} value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} aria-label="ज़िला">
            <option value="">सभी ज़िले</option>
            {data?.filterOptions.districts.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select className={input} value={f.sub} onChange={(e) => setF({ ...f, sub: e.target.value })} aria-label="उप-कैटेगरी">
            <option value="">सभी उप-कैटेगरी</option>
            {data?.filterOptions.subcategories.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select className={input} value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })} aria-label="प्लान">
            <option value="">सभी प्लान स्थिति</option>
            {data?.filterOptions.plans.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <button type="submit" className={`${btn} col-span-2 lg:col-span-1`}>
            खोजें
          </button>
        </form>
        <ul className="divide-y divide-stone-100">
          {(data?.shops || []).map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => openShop(s.id)} className="w-full text-left py-3 flex flex-wrap items-center gap-2 hover:bg-stone-50 rounded-xl px-1">
                <span className="font-semibold text-stone-900 flex-1 min-w-[160px]">{s.name}</span>
                <span className="text-xs text-stone-500">{label(s.categoryId)} • {s.area}{s.district ? `, ${s.district}` : ""}</span>
                <Pill tone={toneFor(s.listStatus)}>{STATUS_LABEL_HI[s.listStatus] || s.listStatus}</Pill>
              </button>
            </li>
          ))}
          {data && data.shops.length === 0 && <li className="py-3 text-sm text-stone-500">इन फ़िल्टर से कोई दुकान नहीं मिली।</li>}
        </ul>
      </Card>
    </div>
  );
}
