"use client";

import { Clock3 } from "lucide-react";
import { useEffect, useState } from "react";
import { parseDatabaseDate } from "@/lib/dateTime";

const MINUTE_MS = 60 * 1000;

function remainingLabel(saleEndAt: string, now: number) {
  const saleEndTime = parseDatabaseDate(saleEndAt)?.getTime() ?? Number.NaN;
  const remaining = saleEndTime - now;
  if (!Number.isFinite(remaining) || remaining <= 0) return null;

  const totalMinutes = Math.ceil(remaining / MINUTE_MS);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}日${hours}時間`;
  if (hours > 0) return `${hours}時間${minutes}分`;
  return `${minutes}分`;
}

export default function SaleCountdown({ saleEndAt, large = false }: { saleEndAt: string | null; large?: boolean }) {
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!saleEndAt) return;

    const update = () => setLabel(remainingLabel(saleEndAt, Date.now()));
    update();
    const timer = window.setInterval(update, MINUTE_MS);

    return () => window.clearInterval(timer);
  }, [saleEndAt]);

  if (!label) return null;

  return (
    <span className={`flex shrink-0 flex-col items-end gap-0.5 text-right ${large ? "text-[13px]" : "text-[10px] sm:text-[11px]"} font-black leading-tight text-amber-700`}>
      <span className="flex items-center gap-1 whitespace-nowrap">
        <Clock3 aria-hidden="true" size={large ? 14 : 12} />
        終了まで
      </span>
      <span className="whitespace-nowrap">{label}</span>
    </span>
  );
}
