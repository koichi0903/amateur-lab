"use client";

import Link from "next/link";
import { Heart, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import WorkCategorySwitch from "@/components/catalog/WorkCategorySwitch";
import WorkImage from "@/components/home/WorkImage";
import SaleValueCampaignBanner from "@/components/sale/SaleValueCampaignBanner";
import type { SaleValueCampaign } from "@/lib/saleValueCampaigns";

type FeaturedWork = { id: number; title: string; image_url: string | null; currentPrice: number; badge?: string };

function yen(value: number | null | undefined) {
  return value && value > 0 ? `¥${value.toLocaleString("ja-JP")}` : "価格確認中";
}

export default function Hero({
  activeCatalog = "fanza", activeCampaign = null, mobileSummary, newUserEntry,
  trackedWorksCount, makerCount, lowestUpdatesCount = 0, featuredWork = null,
}: {
  activeCatalog?: "fanza" | "amateur"; activeCampaign?: SaleValueCampaign | null;
  mobileSummary?: ReactNode; newUserEntry?: ReactNode;
  trackedWorksCount?: number | null; makerCount?: number | null; lowestUpdatesCount?: number;
  featuredWork?: FeaturedWork | null;
}) {
  const isAmateur = activeCatalog === "amateur";
  const guideContent = (
    <div className="mt-4 grid gap-5 lg:grid-cols-2 lg:gap-10">
      <div className="flex items-center gap-3 text-sm font-bold text-slate-700"><Heart size={19} className="shrink-0 text-pink-600" />気になった作品のハートをタップしてお気に入りに保存できます</div>
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3 text-sm font-bold text-slate-700"><Sparkles size={19} className="shrink-0 text-violet-600" /><span><strong>好み発掘</strong>がお気に入りを分析して、あなたの好みの作品をおすすめします</span></div><Link href={isAmateur ? "/amateur/personal-pick" : "/personal-pick"} className="shrink-0 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-black text-white transition hover:bg-violet-700">✦ 好みを発掘する</Link></div>
    </div>
  );

  if (isAmateur) {
    return (
      <section className="border-b border-slate-200 bg-[#f8fafc] px-4 pb-4 pt-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1500px] px-1 pb-4 sm:px-2">
          <h1 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">FANZA素人作品</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">素人作品だけを、レビュー・キャンペーン・新着の棚から探せます。</p>
          {mobileSummary}
          <div className="mt-4"><WorkCategorySwitch active="amateur" /></div>
          <details className="mt-4 rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900"><summary className="min-h-11 cursor-pointer py-3 font-black">使い方ガイド</summary><div className="pb-4">{guideContent}</div></details>
        </div>
      </section>
    );
  }

  return (
    <section className="border-b border-slate-200 bg-gradient-to-b from-white to-slate-50 px-4 pb-5 pt-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1500px]">
        {activeCampaign && <div className="mb-4"><SaleValueCampaignBanner campaign={activeCampaign} /></div>}
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(260px,0.72fr)] md:items-center md:gap-8">
          <div className="min-w-0">
            <p className="text-xs font-black tracking-[.16em] text-pink-700">発掘LAB｜FANZA価格履歴</p>
            <h1 className="mt-1 text-[1.65rem] font-black leading-tight tracking-tight text-slate-950 sm:text-3xl">価格履歴で、今買うか待つかを判断。</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">発掘LABは、FANZA作品の価格履歴を記録し、買い時を判断する材料を届けます。</p>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm"><p className="text-[11px] font-bold text-slate-500">価格を記録中</p><p className="mt-0.5 text-2xl font-black leading-none tabular-nums text-slate-950">{trackedWorksCount == null ? "—" : trackedWorksCount.toLocaleString("ja-JP")}</p><p className="mt-1 text-[10px] font-bold text-slate-500">作品</p></div>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm"><p className="text-[11px] font-bold text-slate-500">登録メーカー</p><p className="mt-0.5 text-2xl font-black leading-none tabular-nums text-slate-950">{makerCount == null ? "—" : makerCount.toLocaleString("ja-JP")}</p><p className="mt-1 text-[10px] font-bold text-slate-500">社</p></div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 shadow-sm"><p className="text-[11px] font-bold text-emerald-800">最安値タイ・更新ピックアップ</p><p className="mt-0.5 text-2xl font-black leading-none tabular-nums text-emerald-900">{lowestUpdatesCount.toLocaleString("ja-JP")}</p><p className="mt-1 text-[10px] font-bold text-emerald-800">件を表示中</p></div>
            </div>
            <p className="mt-2 text-[10px] leading-4 text-slate-500">最安値の数は本日分の更新総数ではなく、ホームに表示する候補件数です（最大5件）。</p>
            {newUserEntry}
          </div>
          {featuredWork ? (
            <Link href={`/works/${featuredWork.id}`} className="group grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(112px,0.9fr)] overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-md transition hover:border-pink-300 hover:shadow-lg md:grid-cols-1 md:p-3">
              <div className="relative row-span-2 aspect-[4/5] overflow-hidden rounded-xl bg-gradient-to-br from-slate-100 to-pink-50 md:row-span-1">
                <WorkImage src={featuredWork.image_url} alt={featuredWork.title} sizes="(max-width: 768px) 42vw, 320px" className="object-contain p-1 transition duration-300 group-hover:scale-[1.02]" />
                <span className="absolute left-2 top-2 rounded-full bg-slate-950/85 px-2.5 py-1 text-[10px] font-black text-white">価格記録のピックアップ</span>
              </div>
              <div className="flex min-w-0 flex-col justify-center px-2 py-2 md:px-1"><p className="text-[10px] font-black tracking-wide text-pink-700">今チェックしたい作品</p><h2 className="mt-1 line-clamp-3 text-sm font-black leading-5 text-slate-900 md:line-clamp-2">{featuredWork.title}</h2><p className="mt-2 text-[10px] font-bold text-slate-500">{featuredWork.badge ?? "価格履歴あり"}</p><p className="mt-0.5 text-xl font-black text-pink-700">{yen(featuredWork.currentPrice)}</p></div>
            </Link>
          ) : (
            <Link href="/deals/lowest-price" className="flex min-h-36 items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm font-black text-slate-700 shadow-sm">最安値の記録を見る →</Link>
          )}
        </div>
        {mobileSummary}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3"><WorkCategorySwitch active="fanza" /><Link href="/feed" className="inline-flex min-h-10 items-center rounded-full bg-slate-950 px-4 text-xs font-black text-white transition hover:bg-pink-600">▶ 最安値フィードを見る</Link></div>
        <details className="mt-3 rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900"><summary className="min-h-10 cursor-pointer py-2.5 font-black"><span aria-hidden="true" className="mr-1.5">💡</span>使い方ガイド</summary><div className="pb-4">{guideContent}</div></details>
      </div>
    </section>
  );
}
