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
      <h3 className="line-clamp-2 min-h-12 text-[15px] font-black leading-6 text-slate-950">{work.title}</h3>
      <p className="mt-2 text-[13px] font-bold text-slate-600">現在価格</p>
      <p className={`mt-1 text-xl font-black tabular-nums ${colorClass}`}>{formatPrice(work.currentPrice)}</p>
      <p className="mt-1 text-[14px] font-bold text-slate-600">通常価格 <span className="line-through">{formatPrice(normal)}</span></p>
      <p className="mt-2 text-[13px] font-bold text-emerald-800">記録最安（90日） {formatPrice(work.low90Price)}</p>
      <p className="mt-1 inline-flex rounded-md bg-pink-50 px-2 py-1 text-[13px] font-black text-pink-800">{discountRate(work)}% OFF</p>
    </div>
  );
}

function InsightCard({ work, color, itemListName, index }: { work: HomePriceInsightWork; color: "blue" | "green"; itemListName: string; index: number }) {
  return (
    <TrackedWorkLink href={workDetailHref(work.id, "home")} workId={work.id} title={work.title} itemListName={itemListName} index={index} className="group min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-pink-300 hover:shadow-md">
      <div className="grid grid-cols-[42%_minmax(0,1fr)] gap-3 p-3">
        <div className="relative self-start overflow-hidden rounded-lg bg-slate-100">
          <div className="relative aspect-square w-full">
            <WorkImage src={work.image_url} alt={work.title} className="object-cover transition duration-300 group-hover:scale-105" sizes="(max-width: 640px) 42vw, 180px" />
          </div>
        </div>
        <PriceFields work={work} color={color} />
      </div>
      <div className="px-3 pb-3">
        <p className="mb-2 text-[13px] font-bold text-slate-600">{work.badge}</p>
        <div className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-1">
          <MiniPriceHistoryChart points={work.priceHistory} windowStartAt={work.priceWindowStartAt} windowEndAt={work.priceWindowEndAt} lowPrice={work.low90Price} currentPrice={work.currentPrice} variant="compact" />
        </div>
      </div>
    </TrackedWorkLink>
  );
}

function BuyTimingFeature({ work, rank }: { work: HomePriceInsightWork; rank: number }) {
  return (
    <TrackedWorkLink href={workDetailHref(work.id, "home")} workId={work.id} title={work.title} itemListName="buy_timing" index={rank} className="group min-w-0 overflow-hidden rounded-2xl border-2 border-amber-200 bg-white shadow-md transition hover:-translate-y-0.5 hover:border-pink-300 hover:shadow-lg">
      <div className="grid grid-cols-[42%_minmax(0,1fr)] items-start gap-3 p-3">
        <div className="relative self-start overflow-hidden rounded-xl bg-slate-100">
          <div className="relative aspect-square w-full">
            <WorkImage src={work.image_url} alt={work.title} className="object-cover transition duration-300 group-hover:scale-105" sizes="(max-width: 640px) 42vw, 300px" />
            <span className="absolute left-2 top-2 flex h-9 w-9 items-center justify-center rounded-lg bg-white/95 text-xl font-black text-slate-950 shadow-sm">{rank}</span>
          </div>
        </div>
        <PriceFields work={work} />
      </div>
      <div className="px-3 pb-3">
        <p className="mb-2 text-[13px] font-bold text-slate-600">価格履歴の記録</p>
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
  return (
    <section>
      <HomeSectionHeader eyebrow={eyebrow} title={title} href={href} nowrapSuffix={kind === "buy" ? "ランキング" : undefined} />
      {kind === "buy" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {works.slice(0, 3).map((work, index) => <BuyTimingFeature key={work.id} work={work} rank={index + 1} />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {works.slice(0, 5).map((work, index) => <div key={work.id} className={index === 4 ? "md:max-xl:hidden" : "min-w-0"}><InsightCard work={work} color={color} itemListName={kind === "lowest" ? "record_low" : "price_drop"} index={index + 1} /></div>)}
        </div>
      )}
    </section>
  );
}

export default function PriceInsightSections({
  priceDrops, lowestUpdates, buyTiming, activeCampaign = null, lowestUpdatesCount = null,
}: {
  priceDrops: HomePriceInsightWork[];
  lowestUpdates: HomePriceInsightWork[];
  buyTiming: HomePriceInsightWork[];
  activeCampaign?: SaleValueCampaign | null;
  lowestUpdatesCount?: number | null;
}) {
  if (!priceDrops.length && !lowestUpdates.length && !buyTiming.length && !activeCampaign) return null;
  return (
    <section className="bg-slate-50 py-16">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow="PRICE INTELLIGENCE" title="価格推移から、買い時を発掘" href="/compare" />
        <div className="mb-8 space-y-2">
          <p className="text-base leading-7 text-slate-700">FANZA作品の価格を記録し、買い時を数字で確かめられる価格履歴サイトです。現在価格・過去の記録最安値・価格推移を同じ画面で比べられます。</p>
          <p className="text-[13px] leading-5 text-slate-600">本日の最安値更新は、選択中の記録価格が最安値と同額または更新した作品数です{lowestUpdatesCount == null ? "。" : `（${lowestUpdatesCount.toLocaleString("ja-JP")}件）。`}</p>
        </div>
        {activeCampaign && <div className="mb-16"><SaleValueCampaignBanner campaign={activeCampaign} /></div>}
        {!activeCampaign && <div className="mb-8" /> }
        <div className="space-y-16">
          <InsightRow eyebrow="LOWEST UPDATE" title="過去最安値タイ・更新" href="/deals/lowest-price" works={lowestUpdates} kind="lowest" />
          <InsightRow eyebrow="PRICE DROP" title="価格急落" href="/sale" works={priceDrops} kind="drops" />
          <InsightRow eyebrow="BUY TIMING" title="今日の買い時ランキング" href="/price-insights" works={buyTiming} kind="buy" />
        </div>
      </div>
    </section>
  );
}
