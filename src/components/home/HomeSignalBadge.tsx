import type { ReactNode } from "react";

export default function HomeSignalBadge({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  return (
    <span className={`inline-flex items-center rounded-full bg-slate-950/90 font-black text-white shadow-sm ${compact ? "px-3 py-1 text-[12px]" : "px-3 py-2 text-[13px]"}`}>
      {children}
    </span>
  );
}
