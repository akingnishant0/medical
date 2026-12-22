"use client";

import { useEffect, useState } from "react";
import { Phone, CheckCircle2, XCircle } from "lucide-react";
import type { ModulePanelProps } from "../types";
import type { ShopInquiry, ShopInquiryStatus } from "@/lib/types";

const STATUS_LABELS: Record<ShopInquiryStatus, string> = {
  new: "नई",
  contacted: "बात हो गई",
  closed: "बंद",
};

export function InquiriesPanel({ onToast }: ModulePanelProps) {
  const [items, setItems] = useState<ShopInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | ShopInquiryStatus>("all");

  useEffect(() => {
    let active = true;
    fetch("/api/shop/inquiries", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { inquiries?: ShopInquiry[] } | null) => {
        if (active && data?.inquiries) setItems(data.inquiries);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateStatus = async (id: string, status: ShopInquiryStatus) => {
    const prev = items;
    setItems((cur) => cur.map((x) => (x.id === id ? { ...x, status } : x)));
    try {
      const res = await fetch("/api/shop/inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) throw new Error("Failed");
      onToast("पूछताछ स्टेटस अपडेट हो गया।");
    } catch {
      setItems(prev);
      onToast("स्टेटस बदलने में समस्या आई।", "error");
    }
  };

  const visible = filter === "all" ? items : items.filter((i) => i.status === filter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-stone-900">ग्राहक पूछताछ</h2>
        <div className="flex gap-1.5">
          {(["all", "new", "contacted", "closed"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`min-h-[40px] px-3 rounded-xl text-sm font-medium ${
                filter === f ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700"
              }`}
            >
              {f === "all" ? "सभी" : STATUS_LABELS[f]}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {[1, 2].map((n) => (
            <div key={n} className="h-24 rounded-2xl bg-stone-100 animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center space-y-2">
          <p className="text-base font-medium text-stone-800">अभी कोई पूछताछ नहीं है</p>
          <p className="text-sm text-stone-500">
            जब ग्राहक आपके पब्लिक पेज से कॉल-बैक या पूछताछ भेजेंगे, तो वे यहाँ दिखेंगी।
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((inq) => (
            <div key={inq.id} className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-base font-bold text-stone-900">{inq.contactName}</p>
                  <p className="text-sm text-stone-600">{inq.contactPhone}</p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-stone-100 text-stone-800">
                  {STATUS_LABELS[inq.status]}
                </span>
              </div>
              {inq.preferredTime && (
                <p className="text-sm text-stone-700">पसंदीदा समय / विवरण: {inq.preferredTime}</p>
              )}
              {inq.note && <p className="text-sm text-stone-600 bg-stone-50 p-2.5 rounded-xl">{inq.note}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href={`tel:${inq.contactPhone}`}
                  className="min-h-[48px] px-4 rounded-xl bg-emerald-600 text-white font-semibold text-sm inline-flex items-center gap-1.5"
                >
                  <Phone className="w-4 h-4" />
                  कॉल करें
                </a>
                {inq.status !== "contacted" && (
                  <button
                    type="button"
                    onClick={() => updateStatus(inq.id, "contacted")}
                    className="min-h-[48px] px-4 rounded-xl bg-sky-50 text-sky-800 font-semibold text-sm inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    बात हो गई
                  </button>
                )}
                {inq.status !== "closed" && (
                  <button
                    type="button"
                    onClick={() => updateStatus(inq.id, "closed")}
                    className="min-h-[48px] px-4 rounded-xl bg-stone-100 text-stone-700 font-semibold text-sm inline-flex items-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" />
                    बंद करें
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
