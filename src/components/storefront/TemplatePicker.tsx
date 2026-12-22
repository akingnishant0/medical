/**
 * Picker for the 5 public page templates, with a small live-looking preview of each layout.
 * No hooks: the parent keeps the chosen value and saves it.
 */
import { Check } from "lucide-react";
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
      <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1 -mx-1 px-1">
        {templates.map((th, idx) => {
          const active = th.id === value;
          return (
            <button
              key={th.id}
              type="button"
              onClick={() => onPick(th.id)}
              aria-pressed={active}
              className={cx(
                "snap-start shrink-0 w-[9.5rem] text-left rounded-2xl border p-2 transition cursor-pointer bg-white",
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
