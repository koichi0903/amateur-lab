"use client";

import DmmAffiliateBanner from "@/app/guides/DmmAffiliateBanner";
import GuideAffiliateCtaTracker from "@/app/guides/GuideAffiliateCtaTracker";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";

export default function FanzaTvTrialAffiliateCta() {
  return (
    <section id="fanza-tv-trial" className="bg-slate-50 py-16" aria-label="FANZA TV無料お試しの公式アフィリエイト案内">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow="FANZA TV FREE TRIAL" title="見放題を無料で試す" href="/guide/first-purchase" moreLabel="ガイドを見る" />
        <div className="grid items-center gap-8 rounded-2xl border border-slate-200 bg-white p-6 md:grid-cols-[minmax(0,1fr)_300px] md:p-8">
          <div>
            <p className="text-[13px] font-black tracking-wider text-pink-700">PR</p>
            <h3 className="mt-2 text-xl font-black text-slate-950">FANZA TV無料お試し</h3>
            <p className="mt-4 text-base leading-7 text-slate-700">対象作品・利用条件・無料期間は、FANZA公式ページでご確認ください。</p>
            <p className="mt-4 text-[13px] leading-5 text-slate-600">公式バナー素材（300×250）を原寸で掲載しています。</p>
          </div>
          <div className="h-[250px] w-[300px] justify-self-center overflow-hidden">
            <GuideAffiliateCtaTracker guideSlug="first-purchase" ctaId="fanza-tv-trial-banner" ctaKey="fanza-tv-trial-banner">
              <DmmAffiliateBanner />
            </GuideAffiliateCtaTracker>
          </div>
        </div>
      </div>
    </section>
  );
}
