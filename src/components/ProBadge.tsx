export function ProBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`relative inline-flex items-center overflow-hidden rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-500 before:absolute before:inset-0 before:bg-[linear-gradient(90deg,transparent_0%,rgba(251,191,36,0.4)_50%,transparent_100%)] before:bg-[length:200%_100%] before:animate-[shimmer_3s_ease-in-out_infinite] ${className}`}
    >
      Pro
    </span>
  );
}
