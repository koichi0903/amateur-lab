import Link from "next/link";
import type { Work } from "@/types/work";
import { workDetailHref } from "@/lib/affiliateTracking";
import WorkImage from "@/components/home/WorkImage";
import SaleCountdown from "@/components/home/SaleCountdown";
import MiniPriceHistoryChart from "@/components/home/MiniPriceHistoryChart";
import { parseDatabaseDate } from "@/lib/dateTime";
import AffiliateLink from "@/app/components/AffiliateLink";
import FavoriteButton from "@/components/favorites/FavoriteButton";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import type { AffiliateSource } from "@/lib/affiliateTracking";
import TrackedWorkLink from "@/app/components/TrackedWorkLink";
import type { SaleValueComparison } from "@/lib/saleValuePriceSeries";
import { formatActressReleaseDate, isUnreleasedActressWork } from "@/lib/catalog/actressReleaseStatus";

const releaseDateOf = (work: Work) => {
  const value = work.release_date ?? work.product_release_date;
  if (!value) return null;
  const match = value.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[1]}年${Number(match[2])}月${Number(match[3])}日` : value;
};
const discountRateOf = (work: Work) => work.discount_rate > 0
  ? Math.round(work.discount_rate)
  : work.price > 0 && work.sale_price > 0 && work.sale_price < work.price
    ? Math.round((1 - work.sale_price / work.price) * 100)
    : 0;
const splitValues = (value: string | null) => value?.split(" / ").map((item) => item.trim()).filter(Boolean) ?? [];
const displayActressName = (name: string) => name === "河北彩花" || name === "河北彩伽" || name === "河北彩花（河北彩伽）" ? "河北彩花（河北彩伽）" : name;
const recordDateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).format(date);
};
const tagsOf = (work: Work) => {
  const actresses = splitValues(work.actress);
  const genres = splitValues(work.genre);
  return actresses.length === 1
    ? [{ label: displayActressName(actresses[0]), href: `/actress/${encodeURIComponent(actresses[0])}` }, ...genres.slice(0, 3).map((genre) => ({ label: genre, href: `/genre/${encodeURIComponent(genre)}` }))]
    : genres.slice(0, 4).map((genre) => ({ label: genre, href: `/genre/${encodeURIComponent(genre)}` }));
};

export default function FanzaStyleWorkCard({ work, sourcePage = "direct", itemListName, insight, recordedLow, rank, compact = false, showChart = true, dark = false, valueComparison, homeLayout = false, sourceLabel, compactMobile = false, showScheduledRelease = false }: { work: Work; sourcePage?: AffiliateSource; itemListName?: string; insight?: HomePriceInsightWork; recordedLow?: { price: number; date: string }; rank?: number; compact?: boolean; showChart?: boolean; dark?: boolean; valueComparison?: SaleValueComparison; homeLayout?: boolean; sourceLabel?: "通常" | "素人" | "FANZA作品" | "FANZA素人"; compactMobile?: boolean; showScheduledRelease?: boolean }) {
  const saleEndAt = parseDatabaseDate(work.sale_end_at)?.getTime();
  // Sale state must follow the real-time end timestamp, even while page data is cached.
  // eslint-disable-next-line react-hooks/purity -- time-sensitive sale expiry is intentional.
  const saleNotExpired = !work.sale_end_at || (saleEndAt != null && saleEndAt > Date.now());
  const isSale = valueComparison?.isSale ?? (work.sale_price > 0 && work.price > work.sale_price && saleNotExpired);
  const price = valueComparison?.currentPrice ?? (isSale ? work.sale_price : work.price);
  const latestPriceRecordAt = valueComparison?.latestPriceRecordAt ?? insight?.priceHistory.reduce<string | null>((latest, point) => !latest || point.changedAt > latest ? point.changedAt : latest, null) ?? null;
  const priceRecordDate = latestPriceRecordAt ? recordDateLabel(latestPriceRecordAt) : null;
  const priceRecordIsStale = latestPriceRecordAt != null && Date.now() - Date.parse(latestPriceRecordAt) > 30 * 24 * 60 * 60 * 1000;
  const discountRate = valueComparison && isSale ? Math.round((1 - price / work.price) * 100) : discountRateOf(work);
  const chart = valueComparison ? (valueComparison.chart && { ...valueComparison.chart, currentPrice: price }) : insight ? {
    currentPrice: insight.currentPrice,
    points: insight.priceHistory,
    windowStartAt: insight.priceWindowStartAt,
    windowEndAt: insight.priceWindowEndAt,
    lowPrice: insight.low90Price,
  } : null;
  const selectionListName = itemListName ?? sourcePage;
  const historyPoints = chart?.points ?? [];
  const recordedHistoryCount = historyPoints.filter((point) => !("isCurrent" in point && point.isCurrent)).length;
  const historyHasPriceChange = new Set(historyPoints.map((point) => point.price)).size > 1;
  const hasHistorySignal = recordedHistoryCount >= 2 && (
    price === chart?.lowPrice || historyHasPriceChange
  );
  const showDecisionChart = showChart && Boolean(chart) && hasHistorySignal;
  const scheduledRelease = showScheduledRelease && isUnreleasedActressWork(work.release_date ?? work.product_release_date);
  return (
    <article className={`group flex h-full min-w-0 flex-col rounded-2xl border p-2.5 shadow-sm transition hover:-translate-y-1 ${dark ? "border-zinc-800 bg-zinc-900 hover:border-pink-500" : "border-slate-200 bg-white hover:border-pink-200 hover:shadow-lg"} ${compact ? "sm:p-2" : "sm:p-3"}`}>
      <div className="min-w-0">
        <div className={`relative -mx-2.5 -mt-2.5 aspect-square overflow-hidden rounded-t-2xl sm:-mx-3 sm:-mt-3 ${dark ? "bg-zinc-950" : "bg-slate-100"}`}>
          <TrackedWorkLink href={workDetailHref(work.id, sourcePage)} workId={work.id} title={work.title} itemListName={selectionListName} index={rank} className="absolute inset-0">
            <WorkImage src={work.image_url} alt={work.title} sizes="(max-width: 640px) 45vw, (max-width: 1280px) 22vw, 240px" className="h-full w-full object-cover object-[75%_center] transition duration-300 group-hover:scale-105" />
          </TrackedWorkLink>
          <FavoriteButton workId={work.id} iconOnly className={`absolute bottom-2 right-2 z-10 flex h-7 w-7 items-center justify-center rounded-full text-lg leading-none shadow-sm transition ${dark ? "bg-zinc-800/90 text-zinc-200 hover:bg-zinc-700 hover:text-pink-400" : "bg-white/90 text-slate-700 hover:bg-white hover:text-pink-600"}`} />
          {rank != null && <span className={`absolute left-2 top-2 rounded-md bg-white/95 px-2 py-1 ${homeLayout ? (compactMobile ? "text-[11px] sm:text-[13px]" : "text-[13px]") : "text-xs"} font-black text-slate-900 shadow-sm`}>{rank}位</span>}
          {sourceLabel && <span className="absolute right-2 top-2 hidden rounded-md bg-slate-950/90 px-1.5 py-1 text-[10px] font-black text-white shadow-sm md:block md:px-2 md:text-[12px]">{sourceLabel}</span>}
          {isSale && discountRate > 0 && <span className={`absolute bottom-2 left-2 rounded-full bg-pink-600 px-2 py-1 ${homeLayout ? (compactMobile ? "text-[11px] sm:text-[13px]" : "text-[13px]") : "text-[10px]"} font-black text-white shadow-sm`}>{discountRate}%OFF</span>}
        </div>
        {sourceLabel && <p className="mt-1 text-[11px] font-black text-slate-600 sm:text-[12px] md:hidden">{sourceLabel}</p>}
        <h3 className={`${sourceLabel ? "mt-1 md:mt-3" : "mt-3"} line-clamp-2 font-black ${homeLayout ? (compactMobile ? "min-h-10 text-[13px] leading-5 sm:min-h-12 sm:text-[15px] sm:leading-6" : "min-h-12 text-[15px] leading-6") : "min-h-10 text-sm leading-5"} ${dark ? "text-white" : "text-slate-900"}`}>{work.title}</h3>
        {releaseDateOf(work) && (scheduledRelease
          ? <p className={`mt-1 ${homeLayout ? (compactMobile ? "text-[11px] sm:text-[13px]" : "text-[13px]") : "text-[11px]"} font-bold text-amber-800`}><span className="mr-1 inline-flex rounded bg-amber-100 px-1.5 py-0.5 font-black">発売予定</span>{formatActressReleaseDate(work.release_date ?? work.product_release_date ?? "")}</p>
          : <p className={`mt-1 ${homeLayout ? (compactMobile ? "text-[11px] sm:text-[13px]" : "text-[13px]") : "text-[11px]"} font-bold ${dark ? "text-zinc-500" : "text-slate-500"}`}>発売日：{releaseDateOf(work)}</p>)}
        <div className="mt-1 flex min-h-11 max-h-11 min-w-0 content-start flex-wrap gap-1 overflow-hidden">
          {tagsOf(work).map((tag) => <Link prefetch={tag.href.startsWith("/genre/") ? false : undefined} key={tag.href} href={tag.href} className={`max-w-full truncate rounded-md px-1.5 py-1 ${homeLayout ? (compactMobile ? "text-[11px] sm:text-[13px]" : "text-[13px]") : "text-[10px]"} font-bold transition ${dark ? "bg-zinc-800 text-zinc-400 hover:bg-pink-950 hover:text-pink-300" : "bg-slate-100 text-slate-600 hover:bg-pink-100 hover:text-pink-700"}`}>{tag.label}</Link>)}
        </div>
      </div>
      <div className={`mt-3 flex min-h-[70px] items-end justify-between gap-2 border-t pt-2 ${dark ? "border-zinc-800" : "border-slate-100"}`}>
        <div className="min-w-0">
          {isSale && <p className={homeLayout ? (compactMobile ? "text-[12px] font-bold text-slate-500 line-through sm:text-[14px]" : "text-[14px] font-bold text-slate-500 line-through") : "text-[10px] font-bold text-slate-400 line-through"}>¥{work.price.toLocaleString("ja-JP")}</p>}
          <p title={valueComparison?.seriesLabel ?? undefined} className={`${homeLayout ? (compactMobile ? "text-lg sm:text-xl" : "text-xl") : "text-base"} font-black ${isSale ? "text-pink-500" : dark ? "text-white" : "text-slate-900"}`}>{price > 0 ? `¥${price.toLocaleString("ja-JP")}` : "価格未取得"}</p>
          {price > 0 && priceRecordDate && <p className={`text-[10px] ${dark ? "text-zinc-500" : "text-slate-500"}`}>{priceRecordIsStale ? "価格記録時点" : "価格記録日"}：{priceRecordDate}</p>}
        </div>
        {isSale && work.sale_end_at && <SaleCountdown saleEndAt={work.sale_end_at} large={homeLayout} />}
      </div>
      {valueComparison && <div className={`mt-2 rounded-lg px-2 py-1.5 ${homeLayout ? "text-[13px]" : "text-[10px]"} font-black ${dark ? "bg-zinc-800 text-zinc-300" : "bg-emerald-50 text-emerald-800"}`}>
        {valueComparison.recordedLow != null && valueComparison.difference != null ? <>
          <p>{valueComparison.difference < 0 ? "記録上の最安値を更新" : valueComparison.difference === 0 ? "記録上の最安値タイ" : "記録上の最安値より上"}</p>
          <p className="mt-0.5 font-bold">記録最安 ¥{valueComparison.recordedLow.toLocaleString("ja-JP")} / 現在との差 {valueComparison.difference > 0 ? "+" : valueComparison.difference < 0 ? "-" : ""}¥{Math.abs(valueComparison.difference).toLocaleString("ja-JP")}</p>
        </> : <p>記録上の最安値データなし</p>}
      </div>}
      {recordedLow && recordedHistoryCount >= 2 && recordDateLabel(recordedLow.date) && <div className={`mt-2 rounded-lg px-2 py-1.5 ${homeLayout ? "text-[13px]" : "text-[10px]"} font-black ${dark ? "bg-zinc-800 text-zinc-300" : "bg-emerald-50 text-emerald-800"}`}>
        <p>記録最安値 ¥{recordedLow.price.toLocaleString("ja-JP")} / {recordDateLabel(recordedLow.date)}</p>
        <p className="mt-0.5 font-bold">{price === recordedLow.price ? "現在価格は記録最安値" : price < recordedLow.price ? "現在価格が記録を更新" : `記録最安値との差 +¥${(price - recordedLow.price).toLocaleString("ja-JP")}`}</p>
      </div>}
      <div className={`mt-2 flex min-h-5 items-center justify-between ${homeLayout ? "text-[13px]" : "text-[11px]"} font-bold ${dark ? "text-zinc-500" : "text-slate-500"}`}><span className="text-amber-500">★ {work.review_average > 0 ? work.review_average.toFixed(1) : "-"}</span><span>({work.review_count ?? 0})</span></div>
      {showDecisionChart && chart ? <div className="mt-2 rounded-lg border border-slate-100 bg-slate-50 px-2 py-1"><MiniPriceHistoryChart {...chart} variant={homeLayout ? "main" : "compact"} /></div> : showChart && chart && recordedHistoryCount >= 2 && <p className="mt-2 rounded-lg bg-emerald-50 px-2 py-1.5 text-[11px] font-bold text-emerald-800">最安 ¥{chart.lowPrice.toLocaleString("ja-JP")} ・ {historyHasPriceChange ? "価格変動あり" : price === chart.lowPrice ? "現在価格が記録最安" : "価格変動なし"}</p>}
      <div className="mt-auto flex flex-col gap-1.5 pt-2"><>{work.affiliate_url ? <AffiliateLink href={work.affiliate_url} workId={work.id} placement="listing-card" sourcePage={sourcePage} className={`flex min-h-9 w-full items-center justify-center rounded-lg bg-pink-600 px-2 ${homeLayout ? "text-[13px]" : "text-[11px]"} font-black text-white hover:bg-pink-700`}>FANZAで見る</AffiliateLink> : <span className={`flex min-h-9 w-full items-center justify-center rounded-lg px-2 ${homeLayout ? "text-[13px]" : "text-[11px]"} font-black ${dark ? "bg-zinc-800 text-zinc-500" : "bg-slate-100 text-slate-400"}`}>FANZAで見る</span>}</><TrackedWorkLink href={workDetailHref(work.id, sourcePage)} workId={work.id} title={work.title} itemListName={selectionListName} index={rank} className={`flex min-h-8 w-full items-center justify-center rounded-lg border px-2 ${homeLayout ? "text-[13px]" : "text-[10px]"} font-black ${dark ? "border-zinc-700 text-zinc-300 hover:bg-zinc-800" : "border-pink-200 text-pink-700 hover:bg-pink-50"}`}>詳細を見る</TrackedWorkLink></div>
    </article>
  );
}
