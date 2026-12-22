"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Phone, Star, CheckCircle2, XCircle, Clock } from "lucide-react";

interface BookingStatusData {
  id: string;
  kind: string;
  mode: string;
  shopName: string;
  shopSlug: string;
  shopPhone: string;
  resourceName: string | null;
  bookingDate: string | null;
  slotStart: string | null;
  windowLabel: string | null;
  items: Array<{ id: string; name: string; price?: number | null }>;
  status: string;
  proposedDate: string | null;
  proposedSlot: string | null;
  proposedWindow: string | null;
  shopNote: string | null;
  maskedPhone: string;
  canCancel: boolean;
  canReview: boolean;
  hasReview: boolean;
}

const STATUS_HI: Record<string, string> = {
  requested: "अनुरोध भेजा गया",
  confirmed: "पक्का हो गया",
  rescheduled: "नया समय प्रस्तावित",
  cancelled_by_shop: "दुकान द्वारा रद्द",
  cancelled_by_customer: "आपके द्वारा रद्द",
  completed: "पूरा हुआ",
  no_show: "उपस्थित नहीं हुए",
};

export default function BookingStatusPage() {
  return (
    <Suspense fallback={<div className="max-w-lg mx-auto p-6 text-center text-slate-500">लोड हो रहा है...</div>}>
      <BookingStatusInner />
    </Suspense>
  );
}

function BookingStatusInner() {
  const { token } = useParams<{ token: string }>();
  const [booking, setBooking] = useState<BookingStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!token) return;
    fetch(`/api/bookings/status?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) {
          setErr("बुकिंग नहीं मिली या लिंक अमान्य है।");
          return;
        }
        const d = (await r.json()) as { booking: BookingStatusData };
        setBooking(d.booking);
      })
      .catch(() => setErr("लोड करने में समस्या आई।"))
      .finally(() => setLoading(false));
  }, [token]);

  const handleCancel = async () => {
    if (!token) return;
    const res = await fetch("/api/bookings/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", token }),
    });
    if (res.ok) {
      setBooking((b) => (b ? { ...b, status: "cancelled_by_customer", canCancel: false } : b));
      setMsg("बुकिंग रद्द कर दी गई है।");
    }
  };

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setErr("");
    const res = await fetch("/api/bookings/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "review", token, rating, comment }),
    });
    const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !d.ok) {
      setErr(d.error || "रिव्यू सेव नहीं हो सका।");
      return;
    }
    setBooking((b) => (b ? { ...b, canReview: false, hasReview: true } : b));
    setMsg("आपका रिव्यू जोड़ दिया गया है। धन्यवाद!");
  };

  if (loading) {
    return <div className="max-w-lg mx-auto p-6 text-center text-slate-500">लोड हो रहा है...</div>;
  }

  if (!booking) {
    return (
      <div className="max-w-lg mx-auto p-6 text-center space-y-3">
        <p className="text-base font-bold text-slate-800">{err || "बुकिंग नहीं मिली।"}</p>
        <Link href="/shops" className="text-sm font-semibold underline text-slate-900">
          दुकानें देखें
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto space-y-4 text-[16px]">
      <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{booking.shopName}</h1>
            {booking.resourceName && <p className="text-sm text-slate-600">{booking.resourceName}</p>}
          </div>
          <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-900 text-xs font-bold">
            {STATUS_HI[booking.status] || booking.status}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 space-y-1.5 text-sm">
          {booking.bookingDate && (
            <p className="flex items-center gap-2 font-semibold text-slate-900">
              <Clock className="w-4 h-4" />
              {booking.bookingDate} {booking.slotStart || booking.windowLabel || ""}
            </p>
          )}
          <p className="text-slate-600">मोबाइल: {booking.maskedPhone}</p>
          {booking.shopNote && <p className="text-slate-700">संदेश: {booking.shopNote}</p>}
          {booking.status === "rescheduled" && booking.proposedDate && (
            <p className="text-amber-900 font-semibold">
              प्रस्तावित नया समय: {booking.proposedDate} {booking.proposedSlot || booking.proposedWindow || ""}
            </p>
          )}
        </div>

        {booking.items.length > 0 && (
          <div className="space-y-1 text-sm">
            <p className="font-bold text-slate-800">चुनी गई सेवाएँ:</p>
            {booking.items.map((it) => (
              <div key={it.id} className="flex justify-between">
                <span>{it.name}</span>
                {it.price !== undefined && it.price !== null && <strong>₹{it.price}</strong>}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {booking.shopPhone && (
            <a
              href={`tel:${booking.shopPhone}`}
              className="flex-1 min-h-[48px] px-4 rounded-xl bg-emerald-600 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5"
            >
              <Phone className="w-4 h-4" /> कॉल करें
            </a>
          )}
          {booking.canCancel && (
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[48px] px-4 rounded-xl bg-red-50 text-red-800 font-bold text-sm inline-flex items-center gap-1.5"
            >
              <XCircle className="w-4 h-4" /> रद्द करें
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

      {booking.canReview && (
        <form onSubmit={handleReview} className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-lg font-bold text-slate-900">अपना अनुभव साझा करें</h2>
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRating(n)}
                className={`min-h-[48px] min-w-[48px] rounded-xl border flex items-center justify-center ${
                  rating >= n ? "bg-amber-50 border-amber-300 text-amber-500" : "border-slate-200 text-slate-300"
                }`}
              >
                <Star className="w-5 h-5 fill-current" />
              </button>
            ))}
          </div>
          <textarea
            maxLength={200}
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="टिप्पणी (वैकल्पिक, अधिकतम 200 अक्षर, फ़ोन/लिंक न लिखें)"
            className="w-full p-3 rounded-xl border border-slate-300 text-base"
          />
          <button type="submit" className="w-full min-h-[48px] rounded-xl bg-slate-900 text-white font-bold text-base">
            रिव्यू भेजें
          </button>
        </form>
      )}
    </div>
  );
}
