"use client";

import DmmAffiliateBanner from "@/app/guides/DmmAffiliateBanner";
import GuideAffiliateCtaTracker from "@/app/guides/GuideAffiliateCtaTracker";

export default function FanzaTvTrialAffiliateCta() {
  return <section id="fanza-tv-trial" className="mx-auto mt-10 flex max-w-[920px] flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:justify-between sm:p-6" aria-label="FANZA TV無料お試しの公式アフィリエイト案内">
    <div className="max-w-sm self-start">
      <p className="text-[10px] font-black tracking-wider text-pink-700">PR</p>
      <h2 className="mt-1 text-lg font-black text-slate-900">FANZA TV無料お試し</h2>
      <p className="mt-1 text-xs leading-5 text-slate-600">無料体験の対象・利用条件は、FANZA公式ページでご確認ください。</p>
    </div>
    <div className="flex w-full justify-center sm:w-[316px] sm:shrink-0"><div className="h-[250px] w-[300px] max-w-full overflow-hidden rounded bg-slate-50"><GuideAffiliateCtaTracker guideSlug="first-purchase" ctaId="fanza-tv-trial-banner" ctaKey="fanza-tv-trial-banner"><DmmAffiliateBanner /></GuideAffiliateCtaTracker></div></div>
  </section>;
}
