"use client";

import Link from "next/link";
import { Heart, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import WorkCategorySwitch from "@/components/catalog/WorkCategorySwitch";
import SaleValueCampaignBanner from "@/components/sale/SaleValueCampaignBanner";
import type { SaleValueCampaign } from "@/lib/saleValueCampaigns";

export default function Hero({
  activeCatalog = "fanza",
  activeCampaign = null,
  mobileSummary,
  newUserEntry,
  trackedWorksCount,
  lowestUpdatesCount,
}: {
  activeCatalog?: "fanza" | "amateur";
  activeCampaign?: SaleValueCampaign | null;
  mobileSummary?: ReactNode;
  newUserEntry?: ReactNode;
  trackedWorksCount?: number | null;
  lowestUpdatesCount?: number;
}) {
  const [isOpen, setIsOpen] = useState(true);
  const isAmateur = activeCatalog === "amateur";
  const guideContent = (
    <div className="mt-4 grid gap-5 lg:grid-cols-2 lg:gap-10">
      <div className="flex items-center gap-3 text-sm font-bold text-slate-700"><Heart size={19} className="shrink-0 text-pink-600" />気になった作品のハートをタップしてお気に入りに保存できます</div>
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3 text-sm font-bold text-slate-700"><Sparkles size={19} className="shrink-0 text-violet-600" /><span><strong>好み発掘</strong>がお気に入りを分析して、あなたの好みの作品をおすすめします</span></div><Link href={isAmateur ? "/amateur/personal-pick" : "/personal-pick"} className="shrink-0 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-black text-white transition hover:bg-violet-700">✦ 好みを発掘する</Link></div>
    </div>
  );

  return (
    <section className="border-b border-slate-200 bg-[#f8fafc] px-4 pb-4 pt-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1500px]">
        <div className="px-1 pb-4 sm:px-2">
          <h1 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">{isAmateur ? "FANZA素人作品" : "FANZA作品の価格と買い時を比較"}</h1>
          {!isAmateur && <SaleValueCampaignBanner campaign={activeCampaign} />}
          <p className="mt-2 text-sm leading-6 text-slate-600">{isAmateur ? "素人作品だけを、レビュー・キャンペーン・新着の棚から探せます。" : "価格履歴・最安値との距離・セールの動きをもとに、今チェックしたいFANZA作品を探せます。"}</p>
          {!isAmateur && <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold text-slate-600">
            {trackedWorksCount != null && <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5">価格を記録中 約{trackedWorksCount.toLocaleString("ja-JP")}作品</span>}
            {lowestUpdatesCount != null && lowestUpdatesCount > 0 && <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5">最安値タイ・更新のピックアップ {lowestUpdatesCount}件</span>}
          </div>}
          {!isAmateur && newUserEntry}
          {mobileSummary}
          <div className="mt-4">
            <WorkCategorySwitch active={activeCatalog} />
          </div>
          {!isAmateur && (
            <Link href="/feed" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-slate-950 px-5 text-sm font-black text-white transition hover:bg-pink-600">
              ▶ 最安値フィードを見る
            </Link>
          )}
        </div>
        <details className="rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 sm:hidden">
          <summary className="min-h-11 cursor-pointer py-3 font-black">
            <span aria-hidden="true" className="mr-1.5">💡</span>使い方ガイド
          </summary>
          <div className="pb-4">{guideContent}</div>
        </details>
        {isOpen && (
          <div className="hidden rounded-2xl border border-slate-200 bg-white px-5 py-5 shadow-sm sm:block sm:px-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-sm font-black text-slate-900"><span className="text-amber-500">💡</span>使い方ガイド</div>
              <button type="button" aria-label="使い方ガイドを閉じる" onClick={() => setIsOpen(false)} className="text-xl leading-none text-slate-400 transition hover:text-slate-700">×</button>
            </div>
            {guideContent}
          </div>
        )}
      </div>
    </section>
  );
}