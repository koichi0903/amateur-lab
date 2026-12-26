"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSaleValueTiming, type SaleValueTiming } from "@/lib/saleValueTiming";

export default function CampaignStatus({ startsAt, endsAt, startsAtLabel, endsAtLabel, initialNow }: {
  startsAt: string;
  endsAt: string;
  startsAtLabel: string;
  endsAtLabel: string;
  initialNow: number;
}) {
  const router = useRouter();
  const [now, setNow] = useState(initialNow);
  const initialStatus = getSaleValueTiming(startsAt, endsAt, initialNow).status;
  const timing = getSaleValueTiming(startsAt, endsAt, now);

  useEffect(() => {
    if (initialStatus === "ended") return;
    let previousStatus: SaleValueTiming["status"] = initialStatus;
    const tick = () => {
      const stamp = Date.now();
      const status = getSaleValueTiming(startsAt, endsAt, stamp).status;
      setNow(stamp);
      if (status !== previousStatus) {
        previousStatus = status;
        router.refresh();
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [endsAt, initialStatus, router, startsAt]);

  if (timing.status === "ended") {
    return (
      <div role="status" className="mt-2 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-bold leading-6 text-slate-800">
        <p>このセールは終了しました</p>
        <p className="mt-1 text-xs font-medium">開催期間: {startsAtLabel}〜{endsAtLabel}</p>
      </div>
    );
  }
  if (timing.status === "upcoming") {
    return <p className="mt-2 text-xs font-bold text-slate-600 sm:hidden">このセールは開催前です</p>;
  }
  return (
    <p className="mt-1 rounded-lg border border-pink-100 bg-pink-50 px-2.5 py-2 text-xs font-bold leading-5 text-pink-800 sm:hidden">
      <span className="mr-2 rounded bg-pink-700 px-1.5 py-0.5 text-white">開催中</span>
      終了まで <span className="tabular-nums">{timing.remainingLabel}</span>
    </p>
  );
}
