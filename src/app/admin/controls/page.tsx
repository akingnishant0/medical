"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutGrid,
  IndianRupee,
  Wallet,
  SlidersHorizontal,
  Flag,
  ShieldCheck,
  Plug,
  MessageSquare,
  ArrowLeft,
} from "lucide-react";
import { CategoriesSection } from "@/components/admin/controls/CategoriesSection";
import { PlansSection } from "@/components/admin/controls/PlansSection";
import { PaymentsSection } from "@/components/admin/controls/PaymentsSection";
import { ModulesSection } from "@/components/admin/controls/ModulesSection";
import { FlagsSection, IntegrationsSection, LeadsSection, ModerationSection } from "@/components/admin/controls/InfoSections";
import type { ControlsCan } from "@/components/admin/controls/shared";

type SectionId = "categories" | "plans" | "payments" | "modules" | "flags" | "moderation" | "integrations" | "leads";

const SECTIONS: Array<{ id: SectionId; labelHi: string; icon: typeof LayoutGrid }> = [
  { id: "categories", labelHi: "कैटेगरी", icon: LayoutGrid },
  { id: "plans", labelHi: "प्लान और दाम", icon: IndianRupee },
  { id: "payments", labelHi: "पेमेंट कतार", icon: Wallet },
  { id: "modules", labelHi: "मॉड्यूल", icon: SlidersHorizontal },
  { id: "flags", labelHi: "फ़ीचर फ़्लैग", icon: Flag },
  { id: "moderation", labelHi: "मॉडरेशन", icon: ShieldCheck },
  { id: "integrations", labelHi: "इंटीग्रेशन", icon: Plug },
  { id: "leads", labelHi: "लीड", icon: MessageSquare },
];

const NO_RIGHTS: ControlsCan = { changePrices: false, changeModules: false, changeIntegrations: false, extendOrSuspend: false };

export default function AdminControlsPage() {
  const [state, setState] = useState<{ checked: boolean; role: string | null; can: ControlsCan }>({
    checked: false,
    role: null,
    can: NO_RIGHTS,
  });
  const router = useRouter();
  const [section, setSection] = useState<SectionId>("categories");
  const [moduleShopId, setModuleShopId] = useState("");
  const [toast, setToast] = useState<{ msg: string; bad: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/controls/overview", { cache: "no-store" })
      .then(async (r) => (r.ok ? r.json() : null))
      .then((d: { role?: string; can?: ControlsCan } | null) => {
        if (!active) return;
        setState({ checked: true, role: d?.role || null, can: d?.can || NO_RIGHTS });
      });
    return () => {
      active = false;
    };
  }, []);

  const notify = (msg: string, bad = false) => {
    setToast({ msg, bad });
    setTimeout(() => setToast(null), 3500);
  };

  if (!state.checked) return <main className="p-6 text-sm text-stone-600">लोड हो रहा है…</main>;
  if (!state.role) {
    return (
      <main className="p-6 max-w-md mx-auto space-y-3">
        <h1 className="text-xl font-bold">कंट्रोल पैनल</h1>
        <p className="text-sm text-stone-700">यह पेज खोलने के लिए एडमिन (मालिक या रिव्यूअर) लॉगिन ज़रूरी है।</p>
        <Link href="/admin" className="inline-block min-h-[44px] px-4 py-2.5 rounded-xl bg-orange-600 text-white font-semibold">एडमिन लॉगिन</Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-stone-50 text-stone-900 p-3 sm:p-5 pb-16 text-[15px]">
      {toast && (
        <div role="status" className={`fixed top-4 right-4 z-[60] px-4 py-3 rounded-2xl shadow-lg text-sm font-semibold border ${toast.bad ? "bg-red-50 text-red-900 border-red-200" : "bg-emerald-50 text-emerald-900 border-emerald-200"}`}>
          {toast.msg}
        </div>
      )}
      <header className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h1 className="text-xl font-bold">कंट्रोल पैनल</h1>
          <p className="text-xs text-stone-600">
            भूमिका: {state.role === "owner" ? "मालिक (सब कुछ)" : "रिव्यूअर (सत्यापन व मॉडरेशन)"} • हर बदलाव का रिकॉर्ड रखा जाता है
          </p>
        </div>
        <Link href="/admin" className="min-h-[44px] px-3 rounded-xl border border-stone-200 bg-white text-sm font-semibold inline-flex items-center gap-1">
          <ArrowLeft className="w-4 h-4" /> पुराना एडमिन
        </Link>
      </header>

      {/* Mobile tabs */}
      <nav aria-label="कंट्रोल सेक्शन" className="lg:hidden flex gap-1.5 overflow-x-auto pb-2 mb-3 -mx-1 px-1">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            className={`min-h-[44px] px-3 rounded-xl text-sm font-semibold whitespace-nowrap inline-flex items-center gap-1.5 ${section === s.id ? "bg-orange-600 text-white" : "bg-white border border-stone-200"}`}
          >
            <s.icon className="w-4 h-4" /> {s.labelHi}
          </button>
        ))}
      </nav>

      <div className="lg:grid lg:grid-cols-[220px_1fr] lg:gap-5 items-start">
        <aside className="hidden lg:flex flex-col gap-1 bg-white rounded-2xl border border-stone-200 p-2 sticky top-4">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`min-h-[44px] px-3 rounded-xl text-left text-sm font-semibold inline-flex items-center gap-2 ${section === s.id ? "bg-orange-50 text-orange-900" : "text-stone-700 hover:bg-stone-100"}`}
            >
              <s.icon className="w-4 h-4" /> {s.labelHi}
            </button>
          ))}
        </aside>
        <div className="min-w-0">
          {section === "categories" && (
            <CategoriesSection
              onOpenModules={(id) => {
                setModuleShopId(id);
                setSection("modules");
              }}
            />
          )}
          {section === "plans" && <PlansSection canEdit={state.can.changePrices} notify={notify} />}
          {section === "payments" && <PaymentsSection canExtend={state.can.extendOrSuspend} notify={notify} />}
          {section === "modules" && <ModulesSection shopId={moduleShopId} canEdit={state.can.changeModules} notify={notify} />}
          {section === "flags" && <FlagsSection />}
          {section === "moderation" && (
            <ModerationSection
              notify={notify}
              onOpenLegacyDocs={() => {
                try {
                  sessionStorage.setItem("dy_admin_tab", "documents");
                } catch {
                  // ignore
                }
                router.push("/admin");
              }}
            />
          )}
          {section === "integrations" && <IntegrationsSection canEdit={state.can.changeIntegrations} notify={notify} />}
          {section === "leads" && <LeadsSection />}
        </div>
      </div>
    </main>
  );
}
