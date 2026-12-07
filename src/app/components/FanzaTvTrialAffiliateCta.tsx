"use client";

import DmmAffiliateBanner from "@/app/guides/DmmAffiliateBanner";
import GuideAffiliateCtaTracker from "@/app/guides/GuideAffiliateCtaTracker";

export default function FanzaTvTrialAffiliateCta() {
  return <aside className="mt-3 rounded-lg border border-pink-100 bg-white p-3" aria-label="FANZA TV無料お試しの公式アフィリエイト案内">
    <p className="text-[10px] font-black tracking-wider text-pink-700">PR</p>
    <h2 className="mt-1 text-sm font-black text-slate-900">FANZA TV無料お試し</h2>
    <p className="mt-1 text-xs leading-5 text-slate-600">無料体験の対象・利用条件は、FANZA公式ページでご確認ください。</p>
    <div className="mt-2 flex justify-center overflow-hidden rounded bg-slate-50 p-2"><GuideAffiliateCtaTracker guideSlug="first-purchase" ctaId="fanza-tv-trial-banner" ctaKey="fanza-tv-trial-banner"><DmmAffiliateBanner /></GuideAffiliateCtaTracker></div>
  </aside>;
}
