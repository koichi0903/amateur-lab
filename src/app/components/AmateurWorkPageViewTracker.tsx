"use client";

import { useEffect, useRef } from "react";
import { resolveAffiliateSource, type AffiliateSource } from "@/lib/affiliateTracking";
import { readExternalAttribution, readXPostKey } from "./Analytics";

type Props = {
  contentId: string;
  price: number | null;
  discountRate: number | null;
  sourcePage?: AffiliateSource;
};

const PREFIX = "hakkutsu-lab:amateur-work-page-view:v1";

export default function AmateurWorkPageViewTracker({
  contentId,
  price,
  discountRate,
  sourcePage,
}: Props) {
  const sentRef = useRef(false);

  useEffect(() => {
    if (sentRef.current) return;
    sentRef.current = true;

    let source: AffiliateSource = "direct";
    try {
      source = resolveAffiliateSource(window.location.search, window.location.hash, sourcePage);
    } catch {
      source = sourcePage ?? "direct";
    }

    const key = `${PREFIX}:${contentId}:${source}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Continue when browser storage is unavailable.
    }

    void fetch("/api/amateur-work-page-view", {
      method: "POST",
      headers: { "content-type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        contentId,
        sourcePage: source,
        price,
        discountRate,
        externalAttribution: readExternalAttribution(),
        xPostKey: readXPostKey(),
      }),
    }).catch(() => undefined);
  }, [contentId, discountRate, price, sourcePage]);

  return null;
}
