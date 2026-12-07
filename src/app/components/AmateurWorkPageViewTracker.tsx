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

const PREFIX = "hakkutsu-lab:amateur-work-page-view:v2";

export default function AmateurWorkPageViewTracker({
  contentId,
  price,
  discountRate,
  sourcePage,
}: Props) {
  const sentRef = useRef(false);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (sentRef.current || inFlightRef.current) return;

    let source: AffiliateSource = "direct";
    try {
      source = resolveAffiliateSource(window.location.search, window.location.hash, sourcePage);
    } catch {
      source = sourcePage ?? "direct";
    }

    const key = `${PREFIX}:${contentId}:${source}`;
    try {
      if (window.sessionStorage.getItem(key)) {
        sentRef.current = true;
        return;
      }
    } catch {
      // Continue when browser storage is unavailable.
    }

    inFlightRef.current = true;
    void (async () => {
      try {
        const response = await fetch("/api/amateur-work-page-view", {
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
        });
        if (!response.ok) {
          console.warn("[amateur-work-page-view] request failed", { status: response.status });
          return;
        }

        try {
          window.sessionStorage.setItem(key, "1");
        } catch {
          // Keep the successful request even when browser storage is unavailable.
        }
        sentRef.current = true;
      } catch (error) {
        console.warn("[amateur-work-page-view] request failed", {
          message: error instanceof Error ? error.message : "unknown",
        });
      } finally {
        inFlightRef.current = false;
      }
    })();
  }, [contentId, discountRate, price, sourcePage]);

  return null;
}
