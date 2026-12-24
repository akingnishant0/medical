"use client";

import { useState } from "react";
import Link from "next/link";
import { LifeBuoy, CheckCircle2, ArrowLeft, Send, MessageCircle, Phone } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";

export default function SupportPage() {
  const { lang, t } = useI18n();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("Medical Store / Pharmacy");
  const [topic, setTopic] = useState("Registration & Approval");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ticketId, setTicketId] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, role, topic, message }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        ticketId?: string;
        error?: string;
      };
      if (!res.ok || !d.ok) {
        setErr(d.error || t("अनुरोध सबमिट नहीं हो सका।", "Could not submit support request."));
        return;
      }
      setTicketId(d.ticketId || "submitted");
      setMessage("");
      trackEvent("support_request_submitted", { role, topic });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-5 pb-10">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[var(--navy)]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t("होम पर वापस जाएँ", "Back to Home")}</span>
      </Link>

      <div className="relative overflow-hidden rounded-[var(--radius-sheet)] bg-gradient-to-br from-[#074457] via-[#0A5A72] to-[#0B8763] text-white p-6 space-y-2 shadow-lift">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
          <LifeBuoy className="w-4 h-4" />
          <span>{t("सहायता केंद्र (Support)", "MediList Support")}</span>
        </div>
        <h1 className="text-2xl font-bold">{t("मदद चाहिए? हमें लिखें", "Need help? Contact Support")}</h1>
        <p className="text-xs text-emerald-50/90">
          {t(
            "रजिस्ट्रेशन, अप्रूवल, Marg ERP या किसी भी समस्या के लिए नीचे फॉर्म भरें — आपका टिकट सीधे एडमिन पैनल में जाएगा।",
            "Fill out the form below for registration, approval, Marg ERP, or any issue — your ticket goes straight to our admin team."
          )}
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <a
            href="https://wa.me/917055333390?text=%E0%A4%A8%E0%A4%AE%E0%A4%B8%E0%A5%8D%E0%A4%A4%E0%A5%87%2C%20%E0%A4%AE%E0%A5%81%E0%A4%9D%E0%A5%87%20MediList%20%E0%A4%AA%E0%A4%B0%20%E0%A4%B8%E0%A4%B9%E0%A4%BE%E0%A4%AF%E0%A4%A4%E0%A4%BE%20%E0%A4%9A%E0%A4%BE%E0%A4%B9%E0%A4%BF%E0%A4%8F%E0%A5%A4"
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] px-4 rounded-xl bg-white text-[#074457] text-xs font-bold inline-flex items-center gap-1.5 shadow-card"
          >
            <MessageCircle className="w-4 h-4 text-emerald-600" />
            <span>{t("WhatsApp सहायता: +91 70553 33390", "WhatsApp Help: +91 70553 33390")}</span>
          </a>
          <a
            href="tel:+917055333390"
            className="min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Phone className="w-4 h-4" />
            <span>{t("कॉल करें: 7055333390", "Call: 7055333390")}</span>
          </a>
        </div>
      </div>

      {ticketId ? (
        <div className="bg-white rounded-3xl border border-emerald-200 p-6 text-center space-y-3 shadow-card">
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">
            {t("सपोर्ट टिकट दर्ज हो गया!", "Support ticket submitted!")}
          </h2>
          <p className="text-xs text-slate-600">
            {t(
              "हमारी एडमिन टीम को आपका संदेश मिल गया है और वे जल्द ही आपके मोबाइल नंबर पर संपर्क करेंगे।",
              "Our admin team has received your message and will contact you on your phone number soon."
            )}
          </p>
          <div className="inline-block px-3 py-1 rounded-lg bg-slate-100 text-xs font-mono font-bold text-slate-800">
            Ticket ID: {ticketId}
          </div>
          <div className="pt-2 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setTicketId(null)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              {t("एक और टिकट भेजें", "Send another request")}
            </button>
            <Link
              href="/"
              className="min-h-[44px] px-5 rounded-xl bg-[var(--navy)] text-white text-xs font-bold inline-flex items-center"
            >
              {t("होम पर जाएँ", "Go Home")}
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="bg-white rounded-3xl border border-[var(--border)] shadow-card p-6 space-y-4">
          {err && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {err}
            </div>
          )}

          <div>
            <label htmlFor="sup-name" className="block text-xs font-bold text-slate-700 mb-1">
              {t("आपका नाम *", "Your Name *")}
            </label>
            <input
              id="sup-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("जैसे: राजेश शर्मा", "e.g. Rajesh Sharma")}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="sup-phone" className="block text-xs font-bold text-slate-700 mb-1">
              {t("मोबाइल / WhatsApp नंबर *", "Mobile / WhatsApp Number *")}
            </label>
            <input
              id="sup-phone"
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98XXXXXXXX"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sup-role" className="block text-xs font-bold text-slate-700 mb-1">
                {t("आप कौन हैं?", "I am a")}
              </label>
              <select
                id="sup-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
              >
                <option value="Medical Store / Pharmacy">
                  {lang === "hi" ? "मेडिकल स्टोर / फ़ार्मेसी" : "Medical Store / Pharmacy"}
                </option>
                <option value="Hospital / Clinic / Doctor">
                  {lang === "hi" ? "अस्पताल / क्लिनिक / डॉक्टर" : "Hospital / Clinic / Doctor"}
                </option>
                <option value="Wholesaler">
                  {lang === "hi" ? "दवा होलसेलर" : "Medicine Wholesaler"}
                </option>
                <option value="Patient / Customer">
                  {lang === "hi" ? "मरीज़ / ग्राहक" : "Patient / Customer"}
                </option>
              </select>
            </div>

            <div>
              <label htmlFor="sup-topic" className="block text-xs font-bold text-slate-700 mb-1">
                {t("विषय / समस्या", "Topic")}
              </label>
              <select
                id="sup-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
              >
                <option value="Registration & Approval">
                  {lang === "hi" ? "रजिस्ट्रेशन व अप्रूवल" : "Registration & Approval"}
                </option>
                <option value="Marg ERP & API">
                  {lang === "hi" ? "Marg ERP व API" : "Marg ERP & API"}
                </option>
                <option value="1-Month Trial & Payment">
                  {lang === "hi" ? "1-महीना ट्रायल व पेमेंट" : "1-Month Trial & Payment"}
                </option>
                <option value="Medicines & Doctors Listing">
                  {lang === "hi" ? "दवा / डॉक्टर लिस्टिंग" : "Medicines & Doctors Listing"}
                </option>
                <option value="Other">
                  {lang === "hi" ? "अन्य समस्या" : "Other Issue"}
                </option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="sup-msg" className="block text-xs font-bold text-slate-700 mb-1">
              {t("आपका संदेश *", "Message *")}
            </label>
            <textarea
              id="sup-msg"
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t("अपनी समस्या या सवाल विस्तार से लिखें...", "Describe your issue or question...")}
              className="w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] rounded-2xl bg-[var(--emerald)] hover:bg-[var(--emerald-dark)] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            <span>{busy ? t("भेजा जा रहा है...", "Sending...") : t("सपोर्ट टिकट भेजें", "Submit Support Request")}</span>
          </button>
        </form>
      )}
    </div>
  );
}
