"use client";

import Link from "next/link";
import { Heart, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import type { SaleValueCampaign } from "@/lib/saleValueCampaigns";
import WorkCategorySwitch from "@/components/catalog/WorkCategorySwitch";
import HomeSignalBadge from "@/components/home/HomeSignalBadge";
import SaleCountdown from "@/components/home/SaleCountdown";

type FeaturedWork = { id: number; title: string; image_url: string | null; currentPrice: number; badge?: string };
type SalePreviewWork = Pick<FeaturedWork, "id" | "title" | "image_url"> & { price: number; sale_price: number; discount_rate: number };

function yen(value: number | null | undefined) {
  return value && value > 0 ? `¥${value.toLocaleString("ja-JP")}` : "価格確認中";
}

export default function Hero({
  activeCatalog = "fanza", mobileSummary, newUserEntry,
  trackedWorksCount, makerCount, dailyUpdatedWorkCount = null, featuredWork = null,
  salePreviewWorks = [], activeCampaign = null,
}: {
  activeCatalog?: "fanza" | "amateur";
  activeCampaign?: SaleValueCampaign | null;
  mobileSummary?: ReactNode;
  newUserEntry?: ReactNode;
  trackedWorksCount?: number | null;
  makerCount?: number | null;
  dailyUpdatedWorkCount?: number | null;
  featuredWork?: FeaturedWork | null;
  salePreviewWorks?: SalePreviewWork[];
}) {
  const isAmateur = activeCatalog === "amateur";
  const visibleStats = [
    trackedWorksCount != null && trackedWorksCount > 0 ? { label: "記録中", value: trackedWorksCount.toLocaleString("ja-JP"), suffix: "作品" } : null,
    makerCount != null && makerCount > 0 ? { label: "メーカー", value: makerCount.toLocaleString("ja-JP"), suffix: "社" } : null,
    dailyUpdatedWorkCount != null && dailyUpdatedWorkCount > 0 ? { label: "本日更新", value: dailyUpdatedWorkCount.toLocaleString("ja-JP"), suffix: "件" } : null,
  ].filter((stat): stat is { label: string; value: string; suffix: string } => stat !== null);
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

          {activeCampaign?.endsAt && <Link href={`/sale/value/${activeCampaign.slug}`} className="order-2 flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-black text-rose-900 md:col-start-1 md:row-start-2"><span className="truncate">{activeCampaign.name} | SALE ENDS</span><SaleCountdown saleEndAt={activeCampaign.endsAt} /></Link>}
          {salePreviewWorks.length > 0 && <div className="order-4 min-w-0 md:col-start-1 md:row-start-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <p className="text-xs font-black text-rose-700">開催中セールの作品</p>
              <Link href="/sale" className="text-xs font-bold text-slate-600 hover:text-pink-700">セール一覧 →</Link>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {salePreviewWorks.slice(0, 3).map((work) => {
                const discount = work.discount_rate > 0 ? Math.round(work.discount_rate) : Math.round((1 - work.sale_price / work.price) * 100);
                return <Link prefetch={false} key={work.id} href={`/works/${work.id}`} className="group min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                  {work.image_url ? <img src={work.image_url} alt={work.title} className="h-20 w-full object-cover object-right sm:h-24" /> : <div className="h-20 bg-slate-100 sm:h-24" />}
                  <div className="px-2 py-1.5">
                    <p className="line-clamp-1 text-[10px] font-bold text-slate-700">{work.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1 text-xs font-black"><span className="text-rose-700">¥{work.sale_price.toLocaleString("ja-JP")}</span><span className="text-[10px] text-rose-700">{discount}%OFF</span></p>
                  </div>
                </Link>;
              })}
            </div>
          </div>}

          {featuredWork ? (
            <Link prefetch={false} href={`/works/${featuredWork.id}`} className="group order-3 min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md transition hover:border-pink-300 hover:shadow-lg md:col-start-2 md:row-span-3 md:row-start-1">
              <div className="relative overflow-hidden bg-slate-950">
                {featuredWork.image_url ? (
                  <img src={featuredWork.image_url} alt={featuredWork.title} className="block h-[170px] w-full object-cover object-[75%_center] md:h-auto md:max-h-none md:object-contain" />
                ) : (
                  <div className="flex aspect-[4/3] w-full items-center justify-center bg-slate-100 text-base font-bold text-slate-500">ジャケット画像なし</div>
                )}
                <span className="absolute left-3 top-3"><HomeSignalBadge>{featuredWork.badge ?? "価格記録のピックアップ"}</HomeSignalBadge></span>
                <span className="absolute bottom-3 right-3 rounded-lg bg-pink-600 px-3 py-2 text-lg font-black text-white shadow-lg">{yen(featuredWork.currentPrice)}</span>
              </div>
              <div className="p-4">
                <h2 className="line-clamp-2 text-[15px] font-black leading-6 text-slate-900">{featuredWork.title}</h2>
              </div>
            </Link>
          ) : null}

          {visibleStats.length > 0 ? <div className="order-5 min-w-0 md:col-start-1 md:row-start-4">
            <div className="grid min-w-0 grid-cols-3 items-center rounded-xl border border-slate-200 bg-slate-50 px-2 py-2">
              {visibleStats.map((stat, index) => <div key={stat.label} className={`min-w-0 whitespace-nowrap text-center text-[11px] font-bold tracking-tight text-slate-600 sm:text-[13px] ${index > 0 ? "border-l border-slate-200" : ""}`}>{stat.label} <strong className="text-[13px] font-black tabular-nums tracking-tight text-slate-950 sm:text-lg">{stat.value}</strong>{stat.suffix}</div>)}
            </div>
          </div> : null}

          <div className="order-5 min-w-0 md:col-start-1 md:row-start-5">
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/feed" className="inline-flex min-h-11 items-center rounded-full bg-slate-950 px-4 text-sm font-black text-white transition hover:bg-pink-600">FANZA最安値フィード →</Link>
              {newUserEntry}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
