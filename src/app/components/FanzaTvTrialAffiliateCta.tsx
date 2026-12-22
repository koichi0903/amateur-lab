"use client";

import DmmAffiliateBanner from "@/app/guides/DmmAffiliateBanner";
import GuideAffiliateCtaTracker from "@/app/guides/GuideAffiliateCtaTracker";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";

export default function FanzaTvTrialAffiliateCta() {
  return (
    <section id="fanza-tv-trial" className="bg-white py-16 lg:col-span-2" aria-label="FANZA TV無料お試しの公式アフィリエイト案内">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow="FANZA TV FREE TRIAL" title="見放題を無料で試す" nowrapPhrase="見放題を無料で試す" href="/guide/first-purchase" moreLabel="ガイドを見る" />
        <div className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-6 md:p-8">
          <div className="min-w-0">
            <p className="text-[13px] font-black tracking-wider text-pink-700">PR</p>
            <h3 className="mt-2 text-xl font-black text-slate-950">FANZA TV無料お試し</h3>
            <p className="mt-4 text-base leading-7 text-slate-700">条件を満たす初回登録には14日間の無料体験があります。支払方法や登録プランによって対象外となる場合があり、すべての方が無料になるわけではありません。無料体験終了後は自動更新となり、継続する場合は月額料金が発生します。視聴できるのは対象作品です。</p>
          </div>
          <div className="w-full max-w-[300px] justify-self-center">
            <GuideAffiliateCtaTracker guideSlug="first-purchase" ctaId="fanza-tv-trial-banner" ctaKey="fanza-tv-trial-banner">
              <DmmAffiliateBanner />
            </GuideAffiliateCtaTracker>
          </div>
        </div>
      </div>
    </section>
  );
}
