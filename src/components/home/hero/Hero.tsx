"use client";

import Link from "next/link";
import { Heart, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import type { SaleValueCampaign } from "@/lib/saleValueCampaigns";
import WorkCategorySwitch from "@/components/catalog/WorkCategorySwitch";
import { HomeWorkTabs } from "@/components/home/HomeCatalogFilter";

type FeaturedWork = { id: number; title: string; image_url: string | null; currentPrice: number; badge?: string };

function yen(value: number | null | undefined) {
  return value && value > 0 ? `¥${value.toLocaleString("ja-JP")}` : "価格確認中";
}

export default function Hero({
  activeCatalog = "fanza", mobileSummary, newUserEntry,
  trackedWorksCount, makerCount, lowestUpdatesCount = null, featuredWork = null,
}: {
  activeCatalog?: "fanza" | "amateur";
  activeCampaign?: SaleValueCampaign | null;
  mobileSummary?: ReactNode;
  newUserEntry?: ReactNode;
  trackedWorksCount?: number | null;
  makerCount?: number | null;
  lowestUpdatesCount?: number | null;
  featuredWork?: FeaturedWork | null;
}) {
  const isAmateur = activeCatalog === "amateur";
  const guideContent = (
    <div className="mt-4 grid gap-5 lg:grid-cols-2 lg:gap-10">
      <div className="flex items-center gap-3 text-base font-bold text-slate-700"><Heart size={19} className="shrink-0 text-pink-600" />気になった作品のハートをタップしてお気に入りに保存できます</div>
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3 text-base font-bold text-slate-700"><Sparkles size={19} className="shrink-0 text-violet-600" /><span><strong>好み発掘</strong>がお気に入りを分析して、あなたの好みの作品をおすすめします</span></div><Link href={isAmateur ? "/amateur/personal-pick" : "/personal-pick"} className="shrink-0 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-black text-white transition hover:bg-violet-700">✦ 好みを発掘する</Link></div>
    </div>
  );

  if (isAmateur) {
    return (
      <section className="border-b border-slate-200 bg-[#f8fafc] px-4 pb-4 pt-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1200px] px-1 pb-4 sm:px-2">
          <h1 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">FANZA素人作品</h1>
          <p className="mt-2 text-base leading-6 text-slate-600">素人作品だけを、レビュー・キャンペーン・新着の棚から探せます。</p>
          {mobileSummary}
          <div className="mt-4"><WorkCategorySwitch active="amateur" /></div>
          <details className="mt-4 rounded-xl border border-slate-200 bg-white px-4 text-base text-slate-900"><summary className="min-h-11 cursor-pointer py-3 font-black">使い方ガイド</summary><div className="pb-4">{guideContent}</div></details>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-white px-4 py-4 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-[1200px]">
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,55fr)_minmax(0,45fr)] md:grid-rows-[auto_auto_auto] md:gap-x-8 md:gap-y-4">
          <div className="order-1 min-w-0 md:col-start-1 md:row-start-1">
            <p className="text-[13px] font-black tracking-[.16em] text-pink-700">発掘LAB｜FANZA価格履歴</p>
            <h1 className="mt-2 text-[clamp(30px,8vw,36px)] font-black leading-[1.08] tracking-tight text-slate-950 md:text-4xl">価格履歴で、今買うか待つかを判断。</h1>
          </div>

          {featuredWork ? (
            <Link href={`/works/${featuredWork.id}`} className="group order-2 min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md transition hover:border-pink-300 hover:shadow-lg md:col-start-2 md:row-span-3 md:row-start-1">
              <div className="relative overflow-hidden bg-slate-950">
                {featuredWork.image_url ? (
                  <img src={featuredWork.image_url} alt={featuredWork.title} className="block h-auto max-h-[340px] w-full object-contain md:max-h-none" />
                ) : (
                  <div className="flex aspect-[4/3] w-full items-center justify-center bg-slate-100 text-base font-bold text-slate-500">ジャケット画像なし</div>
                )}
                <span className="absolute left-3 top-3 inline-flex rounded-full bg-slate-950/90 px-3 py-2 text-[13px] font-black text-white shadow">{featuredWork.badge ?? "価格記録のピックアップ"}</span>
                <span className="absolute bottom-3 right-3 rounded-lg bg-pink-600 px-3 py-2 text-lg font-black text-white shadow-lg">{yen(featuredWork.currentPrice)}</span>
              </div>
              <div className="p-4">
                <h2 className="line-clamp-2 text-[15px] font-black leading-6 text-slate-900">{featuredWork.title}</h2>
              </div>
            </Link>
          ) : (
            <Link href="/deals/lowest-price" className="order-2 flex min-h-36 items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center text-base font-black text-slate-700 shadow-sm md:col-start-2 md:row-span-3 md:row-start-1">最安値の記録を見る →</Link>
          )}

          <div className="order-3 min-w-0 md:col-start-1 md:row-start-2">
            <div className="grid min-w-0 grid-cols-3 items-center rounded-xl border border-slate-200 bg-slate-50 px-2 py-2">
            <div className="min-w-0 whitespace-nowrap text-center text-[11px] font-bold tracking-tight text-slate-600 sm:text-[13px]">記録中 <strong className="text-[13px] font-black tabular-nums tracking-tight text-slate-950 sm:text-lg">{trackedWorksCount == null ? "—" : trackedWorksCount.toLocaleString("ja-JP")}</strong>作品</div>
            <div className="min-w-0 whitespace-nowrap border-l border-slate-200 text-center text-[11px] font-bold tracking-tight text-slate-600 sm:text-[13px]">メーカー <strong className="text-[13px] font-black tabular-nums tracking-tight text-slate-950 sm:text-lg">{makerCount == null ? "—" : makerCount.toLocaleString("ja-JP")}</strong>社</div>
            <div className="min-w-0 whitespace-nowrap border-l border-slate-200 text-center text-[11px] font-bold tracking-tight text-emerald-800 sm:text-[13px]">本日更新 <strong className="text-[13px] font-black tabular-nums tracking-tight text-emerald-950 sm:text-lg">{lowestUpdatesCount == null ? "—" : lowestUpdatesCount.toLocaleString("ja-JP")}</strong>件</div>
            </div>
            <p className="mt-1 whitespace-nowrap text-[11px] leading-4 text-slate-500">※本日更新＝選択プランで記録最安値タイ・更新の作品数{lowestUpdatesCount == null ? "" : `（${lowestUpdatesCount.toLocaleString("ja-JP")}件）`}</p>
          </div>

          <div className="order-4 min-w-0 md:col-start-1 md:row-start-3">
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/feed" className="inline-flex min-h-11 items-center rounded-full bg-slate-950 px-4 text-sm font-black text-white transition hover:bg-pink-600">最安値フィード →</Link>
              {newUserEntry}
            </div>
            <div className="mt-3"><HomeWorkTabs /></div>
          </div>
        </div>
      </div>
    </section>
  );
}
