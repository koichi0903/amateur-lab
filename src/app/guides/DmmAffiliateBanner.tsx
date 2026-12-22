"use client";

import { useEffect, useRef, useState } from "react";

const BANNER_SCRIPT_URL = "https://widget-view.dmm.co.jp/js/banner_placement.js?affiliate_id=koichi1928-026&banner_id=1277_300_250";

export default function DmmAffiliateBanner() {
  const bannerRef = useRef<HTMLModElement>(null);
  const [available, setAvailable] = useState(true);

  useEffect(() => {
    const banner = bannerRef.current;
    if (!banner) return;

    const script = document.createElement("script");
    script.className = "widget-banner-script";
    script.src = BANNER_SCRIPT_URL;
    banner.insertAdjacentElement("afterend", script);

    let timeout: ReturnType<typeof setTimeout> | undefined;
    const observer = new MutationObserver(() => {
      const image = banner.querySelector("img");
      if (!image) return;
      image.addEventListener("error", () => setAvailable(false), { once: true });
      if (image.complete && image.naturalWidth === 0) setAvailable(false);
      if (image.complete && image.naturalWidth > 0 && timeout) clearTimeout(timeout);
    });
    observer.observe(banner, { childList: true, subtree: true, attributes: true });
    script.onerror = () => setAvailable(false);
    timeout = setTimeout(() => {
      if (!banner.querySelector("img")) setAvailable(false);
    }, 5000);

    return () => {
      observer.disconnect();
      if (timeout) clearTimeout(timeout);
      script.remove();
      banner.replaceChildren();
    };
  }, []);

  return available ? <div className="h-[250px] w-[300px] overflow-hidden"><ins ref={bannerRef} className="widget-banner" /></div> : null;
}
