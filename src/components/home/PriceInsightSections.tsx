import Link from "next/link";
import { ArrowDownRight, Crown, Trophy } from "lucide-react";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";
import WorkImage from "@/components/home/WorkImage";
import MiniPriceHistoryChart from "@/components/home/MiniPriceHistoryChart";
import { workDetailHref } from "@/lib/affiliateTracking";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import type { SaleValueCampaign } from "@/lib/saleValueCampaigns";
import SaleValueCampaignBanner from "@/components/sale/SaleValueCampaignBanner";
import TrackedWorkLink from "@/app/components/TrackedWorkLink";

const formatPrice = (value: number | null | undefined) =>
  value && value > 0 ? `¥${value.toLocaleString("ja-JP")}` : "価格確認中";

function discountRate(work: HomePriceInsightWork) {
  const normal = work.list_price ?? work.price;
  return normal > 0 ? Math.max(0, Math.round((1 - work.currentPrice / normal) * 100)) : 0;
}

function PriceFields({ work, color = "pink" }: { work: HomePriceInsightWork; color?: "pink" | "green" | "blue" }) {
  const normal = work.list_price ?? work.price;
  const colorClass = color === "green" ? "text-emerald-700" : color === "blue" ? "text-blue-700" : "text-pink-700";
  return (
    <div className="min-w-0">
      <h3 className="line-clamp-2 min-h-10 text-[13px] font-black leading-5 text-slate-950 md:min-h-12 md:text-[15px] md:leading-6">{work.title}</h3>
      <p className="mt-1 text-[11px] font-bold text-slate-600 md:mt-2 md:text-[13px]">現在価格</p>
      <p className={`mt-0.5 text-lg font-black tabular-nums md:mt-1 md:text-xl ${colorClass}`}>{formatPrice(work.currentPrice)}</p>
      <p className="mt-0.5 text-[12px] font-bold text-slate-600 md:mt-1 md:text-[14px]">通常価格 <span className="line-through">{formatPrice(normal)}</span></p>
      <p className="mt-1 text-[11px] font-bold text-emerald-800 md:mt-2 md:text-[13px]">記録最安（90日） {formatPrice(work.low90Price)}</p>
      <p className="mt-1 inline-flex rounded-md bg-pink-50 px-1.5 py-0.5 text-[11px] font-black text-pink-800 md:mt-2 md:px-2 md:py-1 md:text-[13px]">{discountRate(work)}% OFF</p>
    </div>
  );
}

function MoreCard({ href, spanFullRow = false }: { href: string; spanFullRow?: boolean }) {
  return (
    <Link href={href} className={`group flex h-full min-h-[220px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-pink-200 bg-white p-4 text-center text-pink-700 shadow-sm transition hover:border-pink-400 hover:bg-pink-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 ${spanFullRow ? "col-span-2" : ""} md:hidden`}>
      <span className="text-base font-black">もっと見る</span>
      <span aria-hidden="true" className="text-2xl leading-none transition-transform group-hover:translate-x-1">→</span>
    </Link>
  );
}

function InsightCard({ work, color, itemListName, index }: { work: HomePriceInsightWork; color: "blue" | "green"; itemListName: string; index: number }) {
  return (
    <TrackedWorkLink href={workDetailHref(work.id, "home")} workId={work.id} title={work.title} itemListName={itemListName} index={index} className="group min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-pink-300 hover:shadow-md">
      <div className="grid grid-cols-1 gap-2 p-2 md:grid-cols-[42%_minmax(0,1fr)] md:gap-3 md:p-3">
        <div className="relative self-start overflow-hidden rounded-lg bg-slate-100">
          <div className="relative aspect-[4/3] w-full md:aspect-square">
            <WorkImage src={work.image_url} alt={work.title} className="object-cover transition duration-300 group-hover:scale-105" sizes="(max-width: 640px) 45vw, 180px" />
          </div>
        </div>
        <PriceFields work={work} color={color} />
      </div>
      <div className="px-2 pb-2 md:px-3 md:pb-3">
        <p className="mb-1 text-[11px] font-bold text-slate-600 md:mb-2 md:text-[13px]">{work.badge}</p>
        <div className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-1">
          <MiniPriceHistoryChart points={work.priceHistory} windowStartAt={work.priceWindowStartAt} windowEndAt={work.priceWindowEndAt} lowPrice={work.low90Price} currentPrice={work.currentPrice} variant="compact" />
        </div>
      </div>
    </TrackedWorkLink>
  );
}

function BuyTimingFeature({ work, rank }: { work: HomePriceInsightWork; rank: number }) {
  return (
    <TrackedWorkLink href={workDetailHref(work.id, "home")} workId={work.id} title={work.title} itemListName="buy_timing" index={rank} className="group min-w-0 overflow-hidden rounded-xl border-2 border-amber-200 bg-white shadow-md transition hover:-translate-y-0.5 hover:border-pink-300 hover:shadow-lg md:rounded-2xl">
      <div className="grid grid-cols-1 items-start gap-2 p-2 md:grid-cols-[42%_minmax(0,1fr)] md:gap-3 md:p-3">
        <div className="relative self-start overflow-hidden rounded-lg bg-slate-100 md:rounded-xl">
          <div className="relative aspect-[4/3] w-full md:aspect-square">
            <WorkImage src={work.image_url} alt={work.title} className="object-cover transition duration-300 group-hover:scale-105" sizes="(max-width: 640px) 45vw, 300px" />
            <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-md bg-white/95 text-base font-black text-slate-950 shadow-sm md:h-9 md:w-9 md:rounded-lg md:text-xl">{rank}</span>
          </div>
        </div>
        <PriceFields work={work} />
      </div>
      <div className="px-2 pb-2 md:px-3 md:pb-3">
        <p className="mb-1 text-[11px] font-bold text-slate-600 md:mb-2 md:text-[13px]">価格履歴の記録</p>
        <div className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-1">
          <MiniPriceHistoryChart points={work.priceHistory} windowStartAt={work.priceWindowStartAt} windowEndAt={work.priceWindowEndAt} lowPrice={work.low90Price} currentPrice={work.currentPrice} variant="main" />
        </div>
      </div>
    </TrackedWorkLink>
  );
}

function InsightRow({ eyebrow, title, href, works, kind }: { eyebrow: string; title: string; href: string; works: HomePriceInsightWork[]; kind: "lowest" | "drops" | "buy" }) {
  if (!works.length) return null;
  const Icon = kind === "lowest" ? Trophy : kind === "drops" ? ArrowDownRight : Crown;
  const color = kind === "lowest" ? "green" : "blue";
  const visibleWorks = works.slice(0, kind === "buy" ? 3 : 5);
  return (
    <section>
      <HomeSectionHeader eyebrow={eyebrow} title={title} href={href} hideMoreOnMobile nowrapSuffix={kind === "buy" ? "ランキング" : undefined} />
      {kind === "buy" ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-1 md:gap-5 lg:grid-cols-3">
          {visibleWorks.map((work, index) => <BuyTimingFeature key={work.id} work={work} rank={index + 1} />)}
          <MoreCard href={href} spanFullRow={visibleWorks.length % 2 === 0} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-5">
          {visibleWorks.map((work, index) => <div key={work.id} className={index === 4 ? "md:max-xl:hidden" : "min-w-0"}><InsightCard work={work} color={color} itemListName={kind === "lowest" ? "record_low" : "price_drop"} index={index + 1} /></div>)}
          <MoreCard href={href} spanFullRow={visibleWorks.length % 2 === 0} />
        </div>
      )}
    </section>
  );
}

export default function PriceInsightSections({
  priceDrops, lowestUpdates, buyTiming, activeCampaign = null,
}: {
  priceDrops: HomePriceInsightWork[];
  lowestUpdates: HomePriceInsightWork[];
  buyTiming: HomePriceInsightWork[];
  activeCampaign?: SaleValueCampaign | null;
}) {
  if (!priceDrops.length && !lowestUpdates.length && !buyTiming.length && !activeCampaign) return null;
  return (
    <section className="bg-slate-50 py-16">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow="PRICE INTELLIGENCE" title="価格推移から、買い時を発掘" />
        <div className="space-y-16">
          <InsightRow eyebrow="LOWEST UPDATE" title="過去最安値タイ・更新" href="/deals/lowest-price" works={lowestUpdates} kind="lowest" />
          <InsightRow eyebrow="PRICE DROP" title="価格急落" href="/sale" works={priceDrops} kind="drops" />
          <InsightRow eyebrow="BUY TIMING" title="今日の買い時ランキング" href="/price-insights" works={buyTiming} kind="buy" />
        </div>
        {activeCampaign && <div className="mt-16"><SaleValueCampaignBanner campaign={activeCampaign} /></div>}
      </div>
    </section>
  );
}
