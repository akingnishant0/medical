/**
 * Picker for the 10 public page templates, with a small live-looking preview of each layout.
 * No hooks: the parent keeps the chosen value and saves it.
 */
import { Check, ExternalLink } from "lucide-react";
import { getTemplatesForCategory, type ShopThemeDef, type ShopUiTheme } from "@/lib/shop-themes";
import { cx } from "./Storefront";

function Bar({ cls }: { cls: string }) {
  return <span className={cx("block rounded-full", cls)} />;
}

/** Miniature of each template's layout (not a screenshot, drawn with boxes). */
export function TemplateThumb({ theme }: { theme: ShopThemeDef }) {
  switch (theme.hero) {
    case "clinic":
      return (
        <div className="h-full bg-slate-50 flex flex-col">
          <div className="bg-sky-700 px-2 pt-2 pb-5 space-y-1">
            <Bar cls="h-1.5 w-12 bg-white/90" />
            <Bar cls="h-1 w-8 bg-white/50" />
          </div>
          <div className="px-1.5 -mt-3 grid grid-cols-4 gap-1">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={cx("h-6 rounded-sm shadow-sm", i === 0 ? "bg-sky-500" : "bg-white border border-sky-100")} />
            ))}
          </div>
          <div className="p-1.5 grid grid-cols-3 gap-1 flex-1">
            <div className="col-span-2 space-y-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-1 bg-white border border-sky-100 rounded-sm p-0.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-100" />
                  <Bar cls="h-1 flex-1 bg-slate-300" />
                </div>
              ))}
            </div>
            <div className="rounded-sm bg-sky-100" />
          </div>
        </div>
      );
    case "trust":
      return (
        <div className="h-full bg-[#F8F6F1] flex flex-col">
          <div className="bg-[#0F1F3D] p-2 space-y-1.5 relative overflow-hidden">
            <span className="absolute -right-3 -top-3 w-10 h-10 rounded-full bg-[#C9A24B]/30" />
            <span className="block w-4 h-4 rounded-full ring-1 ring-[#C9A24B] bg-[#0F1F3D]" />
            <Bar cls="h-2 w-14 bg-white/90" />
            <span className="block h-px w-8 bg-[#C9A24B]" />
            <span className="block h-2.5 w-9 rounded-sm bg-[#C9A24B]" />
          </div>
          <div className="mx-1.5 mt-1.5 grid grid-cols-3 bg-white border border-[#E7E1D3] rounded-sm">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-3 border-r last:border-0 border-[#ECE6D8]" />
            ))}
          </div>
          <div className="p-1.5 grid grid-cols-2 gap-1 flex-1">
            {[0, 1].map((i) => (
              <div key={i} className="bg-white border border-[#E7E1D3] rounded-sm p-1 space-y-1">
                <Bar cls="h-1 w-8 bg-[#0F1F3D]/70" />
                <span className="block h-px bg-[#C9A24B]/60" />
              </div>
            ))}
          </div>
        </div>
      );
    case "minimal":
      return (
        <div className="h-full bg-white flex flex-col items-center pt-2.5 px-2">
          <span className="w-5 h-5 rounded-full bg-slate-900" />
          <Bar cls="h-2.5 w-16 bg-slate-900 mt-1.5" />
          <Bar cls="h-1 w-10 bg-slate-300 mt-1" />
          <div className="flex gap-1 mt-1.5">
            <span className="h-2.5 w-7 rounded-full bg-slate-900" />
            <span className="h-2.5 w-7 rounded-full border border-slate-300" />
          </div>
          <div className="w-full mt-2 space-y-1.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex justify-between border-b border-slate-100 pb-1">
                <Bar cls="h-1 w-12 bg-slate-400" />
                <Bar cls="h-1 w-4 bg-teal-500" />
              </div>
            ))}
          </div>
        </div>
      );
    case "night":
      return (
        <div className="h-full bg-[#0B1220] p-1.5 flex flex-col gap-1">
          <div className="flex items-center gap-1">
            <span className="w-3.5 h-3.5 rounded bg-green-500" />
            <Bar cls="h-1.5 w-12 bg-white/80" />
          </div>
          <div className="rounded bg-[#111A2E] border border-[#1E2A44] p-1 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400" />
            <Bar cls="h-1 w-8 bg-green-400/80" />
          </div>
          <span className="block h-4 rounded bg-green-500" />
          <div className="grid grid-cols-2 gap-1">
            <span className="h-2.5 rounded bg-[#1A2540]" />
            <span className="h-2.5 rounded bg-red-600" />
          </div>
          <div className="grid grid-cols-2 gap-1 flex-1">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="rounded bg-[#111A2E] border border-[#1E2A44]" />
            ))}
          </div>
        </div>
      );
    case "herbal":
      return (
        <div className="h-full bg-[#F6F1E4] p-1.5 flex flex-col gap-1">
          <div className="rounded-t-full rounded-b-lg bg-gradient-to-b from-[#3F6B3A] to-[#24402A] pt-4 pb-2 flex flex-col items-center gap-1">
            <span className="w-4 h-4 rounded-full bg-[#E8EFD9]" />
            <Bar cls="h-1.5 w-12 bg-[#FFF8E6]" />
            <span className="h-2.5 w-8 rounded-full bg-[#C2703D]" />
          </div>
          <div className="grid grid-cols-3 gap-1">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-3 rounded bg-[#FFFCF3] border border-[#E4D9BE]" />
            ))}
          </div>
          {[0, 1].map((r) => (
            <div key={r} className="relative pb-1">
              <div className="grid grid-cols-2 gap-1 px-0.5">
                <span className="h-5 rounded-t bg-[#FFFCF3] border border-[#E4D9BE]" />
                <span className="h-5 rounded-t bg-[#FFFCF3] border border-[#E4D9BE]" />
              </div>
              <span className="absolute inset-x-0 bottom-0 h-1 rounded bg-[#8C6239]" />
            </div>
          ))}
        </div>
      );
    case "pulse":
      return (
        <div className="h-full bg-indigo-50 p-1.5 flex flex-col gap-1">
          <div className="rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-cyan-500 p-1.5">
            <div className="rounded-lg bg-white/20 border border-white/40 p-1 space-y-1">
              <Bar cls="h-1.5 w-12 bg-white" />
              <div className="grid grid-cols-2 gap-0.5">
                <span className="h-2 rounded bg-white" />
                <span className="h-2 rounded bg-white/30" />
              </div>
            </div>
          </div>
          <div className="flex justify-around">
            {[0, 1, 2].map((i) => (
              <span key={i} className="w-5 h-5 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-400" />
            ))}
          </div>
          <div className="flex gap-1 flex-1 overflow-hidden">
            {[0, 1, 2].map((i) => (
              <div key={i} className="w-9 shrink-0 rounded-lg bg-white border border-indigo-100 overflow-hidden">
                <span className={cx("block h-5", i % 2 ? "bg-cyan-400" : "bg-indigo-500")} />
              </div>
            ))}
          </div>
        </div>
      );
    case "rx":
      return (
        <div className="h-full bg-[#FFFDF8] p-2 flex flex-col gap-1 bg-[repeating-linear-gradient(180deg,transparent_0,transparent_7px,rgb(30_58_138/0.08)_7px,rgb(30_58_138/0.08)_8px)]">
          <div className="flex items-start gap-1">
            <span className="text-lg leading-none font-bold text-[#B91C1C]">℞</span>
            <Bar cls="h-2 w-14 bg-[#1E3A8A] mt-1" />
          </div>
          <span className="block border-t-2 border-b border-[#1E3A8A] h-1" />
          <Bar cls="h-1 w-16 bg-slate-300" />
          <div className="space-y-1.5 mt-1">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-1 border-b border-dashed border-[#C9C1AA] pb-0.5">
                <span className="text-[8px] font-bold text-[#B91C1C]">{i}.</span>
                <Bar cls="h-1 flex-1 bg-[#1E3A8A]/60" />
              </div>
            ))}
          </div>
          <span className="self-end mt-auto -rotate-6 border border-[#B91C1C] rounded px-1 text-[7px] font-black text-[#B91C1C]">✓</span>
        </div>
      );
    case "bento":
      return (
        <div className="h-full bg-[#F5F3FF] p-1.5 grid grid-cols-2 gap-1 auto-rows-fr">
          <span className="col-span-2 row-span-2 rounded-xl bg-[#4338CA]" />
          <span className="rounded-xl bg-emerald-200" />
          <span className="rounded-xl bg-[#FDBA74]" />
          <span className="rounded-xl bg-[#1E1B4B]" />
          <span className="rounded-xl bg-white border border-violet-100" />
          <span className="col-span-2 rounded-xl bg-pink-100" />
        </div>
      );
    case "editorial":
      return (
        <div className="h-full bg-[#FAF7F2] flex flex-col">
          <div className="bg-[#134E4A] p-1.5 space-y-1">
            <Bar cls="h-0.5 w-full bg-white/30" />
            <Bar cls="h-3 w-16 bg-[#FAF7F2]" />
            <Bar cls="h-3 w-12 bg-[#FAF7F2]" />
            <span className="block h-0.5 w-6 bg-[#F97366]" />
            <span className="block h-2.5 w-9 bg-[#F97366]" />
          </div>
          <div className="p-1.5 space-y-1.5">
            {["01", "02", "03"].map((n) => (
              <div key={n} className="flex items-center gap-1 border-b border-[#E7E0D4] pb-0.5">
                <span className="text-[9px] font-bold text-[#F97366]">{n}</span>
                <Bar cls="h-1 flex-1 bg-[#134E4A]/60" />
              </div>
            ))}
          </div>
        </div>
      );
    case "saffron":
      return (
        <div className="h-full bg-orange-50 flex flex-col">
          <div className="bg-orange-700 p-2 space-y-1 bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.12)_0_6px,transparent_6px_12px)]">
            <Bar cls="h-2.5 w-16 bg-white" />
            <Bar cls="h-1 w-10 bg-white/60" />
          </div>
          <span className="block h-1 bg-[repeating-linear-gradient(90deg,#FDBA74_0_8px,#C2410C_8px_16px)]" />
          <div className="p-1.5 flex gap-1">
            <span className="h-2.5 w-8 rounded bg-orange-700" />
            <span className="h-2.5 w-7 rounded border border-orange-200 bg-white" />
          </div>
          <div className="px-1.5 grid grid-cols-2 gap-1 flex-1 pb-1.5">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="rounded bg-white border border-orange-100" />
            ))}
          </div>
        </div>
      );
    case "split":
      return (
        <div className="h-full bg-teal-50 p-1.5 flex flex-col gap-1">
          <div className="grid grid-cols-[1.4fr_1fr] rounded-lg overflow-hidden border border-teal-100 bg-white">
            <div className="p-1.5 space-y-1">
              <Bar cls="h-1.5 w-10 bg-teal-900" />
              <Bar cls="h-1 w-8 bg-slate-300" />
              <span className="block h-2 w-7 rounded-full bg-emerald-700" />
            </div>
            <div className="bg-gradient-to-br from-emerald-700 to-teal-600 p-1 space-y-1">
              <Bar cls="h-1 w-6 bg-white/80" />
              <div className="grid grid-cols-3 gap-0.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="h-2 rounded-sm bg-white/25" />
                ))}
              </div>
            </div>
          </div>
          <div className="flex-1 space-y-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-1 bg-white rounded-md border border-teal-100 p-0.5">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-100" />
                <Bar cls="h-1 flex-1 bg-slate-300" />
              </div>
            ))}
          </div>
        </div>
      );
    case "maroon":
      return (
        <div className="h-full bg-[#FFFBF2] p-1.5 flex flex-col gap-1">
          <div className="rounded bg-[#7F1D1D] p-0.5">
            <div className="rounded-sm border border-[#D4A373] bg-[#FFFBF2] py-2 flex flex-col items-center gap-1">
              <span className="w-4 h-4 rounded-full bg-[#7F1D1D]" />
              <Bar cls="h-1.5 w-12 bg-[#7F1D1D]" />
              <span className="block h-px w-8 bg-[#D4A373]" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1 flex-1">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="rounded-sm bg-white border border-[#EADBC8]" />
            ))}
          </div>
        </div>
      );
    case "slate":
      return (
        <div className="h-full bg-slate-100 flex flex-col">
          <div className="bg-slate-900 p-2 space-y-1">
            <Bar cls="h-2 w-14 bg-white" />
            <Bar cls="h-1 w-8 bg-sky-400" />
          </div>
          <div className="grid grid-cols-3 bg-slate-800">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-4 border-r last:border-0 border-slate-700 flex items-center px-1">
                <Bar cls="h-1.5 w-4 bg-sky-300" />
              </span>
            ))}
          </div>
          <div className="p-1.5 space-y-1 flex-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-1 bg-white border border-slate-200 p-0.5">
                <span className="w-2.5 h-2.5 bg-slate-200" />
                <Bar cls="h-1 flex-1 bg-slate-300" />
              </div>
            ))}
          </div>
        </div>
      );
    case "token":
      return (
        <div className="h-full bg-[#FAF5FF] p-1.5 flex flex-col gap-1">
          <div className="relative rounded-lg bg-violet-700 p-1.5 overflow-hidden">
            <span className="absolute -left-1 top-1/2 w-2 h-2 rounded-full bg-[#FAF5FF]" />
            <span className="absolute -right-1 top-1/2 w-2 h-2 rounded-full bg-[#FAF5FF]" />
            <div className="flex justify-between items-start">
              <Bar cls="h-1.5 w-10 bg-white" />
              <span className="-rotate-6 border border-yellow-300 rounded px-0.5 text-[6px] font-black text-yellow-300">OPEN</span>
            </div>
            <span className="block border-t border-dashed border-white/40 my-1" />
            <div className="grid grid-cols-3 gap-0.5">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1.5 rounded-sm bg-white/30" />
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <span className="h-2.5 rounded bg-violet-700" />
            <span className="h-2.5 rounded bg-yellow-300" />
          </div>
          <div className="flex gap-1 flex-1 overflow-hidden">
            {[0, 1, 2].map((i) => (
              <span key={i} className="w-8 shrink-0 rounded-lg bg-white border border-violet-100" />
            ))}
          </div>
        </div>
      );
    default:
      return (
        <div className="h-full bg-emerald-50 p-1.5 flex flex-col gap-1">
          <div className="rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 p-1.5 space-y-1 relative overflow-hidden">
            <span className="absolute -right-2 -top-2 w-7 h-7 rounded-full bg-white/15" />
            <div className="flex items-center gap-1">
              <span className="w-3.5 h-3.5 rounded-md bg-white/90" />
              <Bar cls="h-1.5 w-10 bg-white/90" />
            </div>
            <div className="flex gap-1">
              <span className="h-2.5 w-7 rounded-full bg-white" />
              <span className="h-2.5 w-5 rounded-full bg-white/30" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-3 rounded-lg bg-white border border-emerald-100" />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1 flex-1">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="rounded-lg bg-white border border-emerald-100 p-0.5">
                <span className="block h-2.5 rounded-md bg-emerald-100" />
              </div>
            ))}
          </div>
        </div>
      );
  }
}

export function TemplatePicker({
  category,
  value,
  onPick,
  savingId,
  previewHref,
}: {
  category: string | null | undefined;
  value: ShopUiTheme;
  onPick: (id: ShopUiTheme) => void;
  savingId?: ShopUiTheme | null;
  previewHref?: string;
}) {
  const templates = getTemplatesForCategory(category);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-600">
        <span>सभी {templates.length} पब्लिक पेज टेम्पलेट (चुनने के लिए क्लिक करें)</span>
        <a href="/templates" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#0A5A72] hover:underline">
          पूरे नमूना पेज देखें <ExternalLink className="w-3 h-3" aria-hidden />
        </a>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {templates.map((th, idx) => {
          const active = th.id === value;
          return (
            <button
              key={th.id}
              type="button"
              onClick={() => onPick(th.id)}
              aria-pressed={active}
              className={cx(
                "w-full text-left rounded-2xl border p-2 transition cursor-pointer bg-white",
                active ? "border-[#0A5A72] ring-2 ring-[#0A5A72]/30 shadow-card" : "border-slate-200 hover:border-slate-300"
              )}
            >
              <div className="relative h-44 rounded-xl overflow-hidden border border-black/5">
                <TemplateThumb theme={th} />
                {active && (
                  <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#0A5A72] text-white flex items-center justify-center shadow">
                    <Check className="w-3.5 h-3.5" aria-hidden />
                  </span>
                )}
                {idx === 0 && !active && (
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-white/90 text-[9px] font-bold text-slate-800">
                    सुझाव
                  </span>
                )}
              </div>
              <div className="pt-2 space-y-0.5">
                <div className="flex items-center gap-1">
                  {th.swatches.map((c) => (
                    <span key={c} className="w-3 h-3 rounded-full border border-black/10" style={{ background: c }} />
                  ))}
                </div>
                <div className="text-xs font-bold text-slate-900 leading-tight">{th.labelHi}</div>
                <div className="text-[10px] text-slate-500 leading-snug line-clamp-2">{th.descHi}</div>
                <div className="text-[10px] font-semibold text-[#0A5A72]">{savingId === th.id ? "सेव हो रहा है..." : th.bestForHi}</div>
              </div>
            </button>
          );
        })}
      </div>
      {previewHref && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-bold text-[#0A5A72]">
          <span className="text-slate-500 font-semibold">अपने पेज पर झलक देखें:</span>
          {templates.map((th) => (
            <a
              key={th.id}
              href={`${previewHref}${previewHref.includes("?") ? "&" : "?"}design=${th.id}`}
              target="_blank"
              rel="noreferrer"
              className="hover:underline"
            >
              {th.labelHi.replace(/^\d+\.\s*/, "")}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
