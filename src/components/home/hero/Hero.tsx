"use client";

import Link from "next/link";
import { Heart, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import WorkCategorySwitch from "@/components/catalog/WorkCategorySwitch";
import WorkImage from "@/components/home/WorkImage";
import type { SaleValueCampaign } from "@/lib/saleValueCampaigns";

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
    <section className="bg-white px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="mx-auto max-w-[1200px]">
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,55fr)_minmax(0,45fr)] md:gap-8">
          <div className="min-w-0">
            <p className="text-[13px] font-black tracking-[.16em] text-pink-700">発掘LAB｜FANZA価格履歴</p>
            <h1 className="mt-2 text-4xl font-black leading-[1.08] tracking-tight text-slate-950">価格履歴で、今買うか待つかを判断。</h1>
            <p className="mt-4 text-base leading-7 text-slate-700">FANZA作品の価格を記録し、買い時を数字で確かめられる価格履歴サイトです。</p>

            <div className="mt-6 grid grid-cols-3 gap-2">
              <div className="min-w-0 rounded-xl border border-slate-200 bg-white px-2 py-3 shadow-sm sm:px-3">
                <p className="text-[13px] font-bold leading-5 text-slate-600">記録中作品</p>
                <p className="mt-2 whitespace-nowrap text-[clamp(28px,3vw,36px)] font-black leading-none tabular-nums tracking-tight text-slate-950">{trackedWorksCount == null ? "—" : trackedWorksCount.toLocaleString("ja-JP")}</p>
                <p className="mt-2 text-[13px] font-bold text-slate-600">作品</p>
              </div>
              <div className="min-w-0 rounded-xl border border-slate-200 bg-white px-2 py-3 shadow-sm sm:px-3">
                <p className="text-[13px] font-bold leading-5 text-slate-600">メーカー</p>
                <p className="mt-2 whitespace-nowrap text-[clamp(28px,3vw,36px)] font-black leading-none tabular-nums tracking-tight text-slate-950">{makerCount == null ? "—" : makerCount.toLocaleString("ja-JP")}</p>
                <p className="mt-2 text-[13px] font-bold text-slate-600">社</p>
              </div>
              <div className="min-w-0 rounded-xl border border-emerald-200 bg-emerald-50 px-2 py-3 shadow-sm sm:px-3">
                <p className="text-[13px] font-bold leading-5 text-emerald-900">本日 最安値更新</p>
                <p className="mt-2 whitespace-nowrap text-[clamp(28px,3vw,36px)] font-black leading-none tabular-nums tracking-tight text-emerald-950">{lowestUpdatesCount == null ? "—" : lowestUpdatesCount.toLocaleString("ja-JP")}</p>
                <p className="mt-2 text-[13px] font-bold text-emerald-900">作品</p>
              </div>
            </div>
            <p className="mt-2 text-[13px] leading-5 text-slate-600">本日更新された価格履歴のうち、選択中の記録価格が最安値と同額または更新した作品数。</p>

            <div className="mt-6">{newUserEntry}</div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <WorkCategorySwitch active="fanza" />
              <Link href="/feed" className="inline-flex min-h-11 items-center rounded-full bg-slate-950 px-5 text-base font-black text-white transition hover:bg-pink-600">最安値フィードを見る →</Link>
            </div>
          </div>

          {featuredWork ? (
            <Link href={`/works/${featuredWork.id}`} className="group min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md transition hover:border-pink-300 hover:shadow-lg">
              <div className="px-4 pt-4">
                <span className="inline-flex rounded-full bg-slate-950 px-3 py-2 text-[13px] font-black text-white">価格記録のピックアップ</span>
              </div>
              {featuredWork.image_url ? (
                <img src={featuredWork.image_url} alt={featuredWork.title} className="mt-4 block h-auto w-full" />
              ) : (
                <div className="mt-4 flex aspect-[4/3] w-full items-center justify-center bg-slate-100 text-base font-bold text-slate-500">ジャケット画像なし</div>
              )}
              <div className="p-4">
                <h2 className="line-clamp-2 text-[15px] font-black leading-6 text-slate-900">{featuredWork.title}</h2>
                <p className="mt-4 text-[13px] font-bold text-slate-600">{featuredWork.badge ?? "価格履歴あり"}</p>
                <p className="mt-2 text-xl font-black text-pink-700">{yen(featuredWork.currentPrice)}</p>
              </div>
            </Link>
          ) : (
            <Link href="/deals/lowest-price" className="flex min-h-36 items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center text-base font-black text-slate-700 shadow-sm">最安値の記録を見る →</Link>
          )}
        </div>
      </div>
    </section>
  );
}
