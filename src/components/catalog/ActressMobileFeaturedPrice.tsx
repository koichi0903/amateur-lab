"use client";

import { useEffect, useState } from "react";

type Props = { price: number; regularPrice: number; kind: "sale" | "record-low" | "current"; saleEndTime: number | null };

export default function ActressMobileFeaturedPrice({ price, regularPrice, kind, saleEndTime }: Props) {
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (kind !== "sale" || saleEndTime == null) return;
    let timeout: number | undefined;
    const update = () => {
      const remaining = saleEndTime - Date.now();
      if (remaining <= 0) setExpired(true);
      else timeout = window.setTimeout(update, Math.min(remaining, 60_000));
    };
    update();
    return () => window.clearTimeout(timeout);
  }, [kind, saleEndTime]);

  const sale = kind === "sale" && !expired;
  const shownPrice = kind === "sale" && expired ? regularPrice : price;

  return (
    <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <strong className="text-lg font-black leading-none text-pink-700">¥{shownPrice.toLocaleString("ja-JP")}</strong>
      <span className="text-xs font-bold text-slate-600">
        {sale ? "セール中" : kind === "record-low" ? "90日間の記録最安水準" : "現在価格"}
      </span>
    </p>
  );
}