/** App mark: a rounded medical cross with a pulse dot. Placeholder brand until a name is chosen. */
export function BrandMark({ vendor = false, className = "w-9 h-9 sm:w-10 sm:h-10" }: { vendor?: boolean; className?: string }) {
  return (
    <span
      className={`relative ${className} rounded-xl ${
        vendor ? "bg-gradient-to-br from-teal-600 to-teal-800" : "bg-gradient-to-br from-[#0A5A72] to-[#0FA67A]"
      } text-white flex items-center justify-center shadow-card shrink-0`}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="w-[58%] h-[58%]" fill="currentColor">
        <path d="M9.5 3.5a1.5 1.5 0 0 1 1.5-1.5h2a1.5 1.5 0 0 1 1.5 1.5V9.5h6a1.5 1.5 0 0 1 1.5 1.5v2a1.5 1.5 0 0 1-1.5 1.5h-6v6a1.5 1.5 0 0 1-1.5 1.5h-2a1.5 1.5 0 0 1-1.5-1.5v-6h-6A1.5 1.5 0 0 1 2 13v-2a1.5 1.5 0 0 1 1.5-1.5h6v-6Z" />
      </svg>
      <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#34D399] border-2 border-white" />
    </span>
  );
}
