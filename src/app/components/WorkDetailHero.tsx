"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ExternalLink, ImageIcon, PlayCircle } from "lucide-react";
import type { Work } from "@/types/work";
import type { PriceHistoryItem } from "@/types/price";
import ImageViewer from "./ImageViewer";
import ActressTags from "./ActressTags";
import FavoriteButton from "@/components/favorites/FavoriteButton";
import AffiliateLink from "./AffiliateLink";
import PriceChartTabs from "./PriceChartTabs";
import {
  createChartData,
  formatDisplayName,
  getDefaultPriceSeriesKey,
  getPriceSeries,
  getPriceSeriesSummary,
  priceSeriesKey,
} from "@/lib/createChartData";
import PriceAlertButton from "./PriceAlertButton";
import { getSampleMovieFallbackCopy } from "@/lib/sampleMovieFallback";
import { isOfficialSampleMovieUrl } from "@/lib/officialSampleMovie";
import SaleCountdown from "@/components/home/SaleCountdown";
import { useWorkDetailPurchasePrice } from "./WorkDetailPurchase";
import BuyerFirstPurchaseNote from "./BuyerFirstPurchaseNote";
import { isBuyTimingEligible } from "@/lib/buyTimingEligibility";

type Props = {
  work: Work;
  sampleImages: { image_url: string; sort_order: number }[];
  sampleMovieUrl?: string | null;
  officialSampleEmbedUrl?: string | null;
  priceHistory: PriceHistoryItem[];
  defaultPriceSeries?: { displayName: string; period: string | null } | null;
  displayPrice: number | null;
  regularPrice: number | null;
  discountRate: number;
};

function formatDate(value: string | null | undefined) {
  return value ? value.slice(0, 10).replace(/-/g, "/") : "—";
}

function formatPriceHistoryDate(value: Date) {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

function formatDuration(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return `${value}分`;
  if (typeof value !== "string" || !value.trim()) return null;
  const hours = value.match(/(\d+)\s*時間/)?.[1];
  const minutes = value.match(/(\d+)\s*分/)?.[1];
  if (hours || minutes) return `${hours ? `${hours}時間` : ""}${minutes ? `${minutes}分` : ""}`;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? `${numeric}分` : null;
}

export default function WorkDetailHero({ work, sampleImages, sampleMovieUrl, officialSampleEmbedUrl, priceHistory, defaultPriceSeries, displayPrice, regularPrice, discountRate }: Props) {
  const [clockNow, setClockNow] = useState<number | null>(null);
  useEffect(() => {
    const updateClock = () => setClockNow(Date.now());
    updateClock();
    const timer = window.setInterval(updateClock, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const playableMovieUrl = isOfficialSampleMovieUrl(sampleMovieUrl) ? sampleMovieUrl : null;
  const officialWorkUrl = work.affiliate_url ?? work.url;
  const sampleFallback = getSampleMovieFallbackCopy(work);
  const hasSampleDestination = Boolean(playableMovieUrl || officialSampleEmbedUrl || officialWorkUrl);
  const genres = work.genre?.split(/\s*\/\s*/).map((name) => name.trim()).filter(Boolean) ?? [];
  const [selected, setSelected] = useState<"cover" | "movie" | number>("cover");
  const [viewerOpen, setViewerOpen] = useState(false);
  const [preferNativeSamplePlayer, setPreferNativeSamplePlayer] = useState(false);
  const [nativeSampleFailed, setNativeSampleFailed] = useState(false);
  const [officialSampleFailed, setOfficialSampleFailed] = useState(false);
  const { setPrice: setPurchasePrice } = useWorkDetailPurchasePrice();
  const [selectedPriceSeriesKey, setSelectedPriceSeriesKey] = useState(() => {
    const representativeSeries = displayPrice != null && displayPrice > 0
      ? getPriceSeries(priceHistory).find((series) => {
          const points = createChartData(priceHistory, series.displayName, series.period);
          return points[points.length - 1]?.price === displayPrice;
        })
      : null;
    const seoPilotSeries = defaultPriceSeries
      ? getPriceSeries(priceHistory).find(
          (series) =>
            series.displayName === defaultPriceSeries.displayName &&
            series.period === defaultPriceSeries.period,
        )
      : null;
    const preferredSeries = representativeSeries ?? seoPilotSeries;
    return preferredSeries ? priceSeriesKey(preferredSeries) : getDefaultPriceSeriesKey(priceHistory);
  });
  const officialPlayerRef = useRef<HTMLDivElement>(null);
  const [officialPlayerSize, setOfficialPlayerSize] = useState({ width: 260, height: 167 });
  const showImage = selected !== "movie";
  const selectedSampleIndex = typeof selected === "number" ? selected : null;
  const compactOfficialSampleEmbedUrl = officialSampleEmbedUrl
    ?.replace(/width=\d+/, `width=${officialPlayerSize.width}`)
    .replace(/height=\d+/, `height=${officialPlayerSize.height}`);
  const useOfficialSample = Boolean(
    !preferNativeSamplePlayer && compactOfficialSampleEmbedUrl && !officialSampleFailed,
  );
  // Autoplay denial and a cross-origin iframe load are not playback failures.
  const samplePlaybackFailed =
    !useOfficialSample && (nativeSampleFailed || (officialSampleFailed && !playableMovieUrl));
  const availablePriceSeries = getPriceSeries(priceHistory);
  const activePriceSeriesKey = availablePriceSeries.some((series) => priceSeriesKey(series) === selectedPriceSeriesKey)
    ? selectedPriceSeriesKey
    : getDefaultPriceSeriesKey(priceHistory);

  useEffect(() => {
    const updatePlayerPreference = () => {
      setPreferNativeSamplePlayer(
        window.matchMedia("(pointer: coarse)").matches ||
        window.matchMedia("(max-width: 767px)").matches ||
        navigator.maxTouchPoints > 0,
      );
    };
    updatePlayerPreference();
    window.addEventListener("resize", updatePlayerPreference);
    return () => window.removeEventListener("resize", updatePlayerPreference);
  }, []);

  useLayoutEffect(() => {
    const player = officialPlayerRef.current;
    if (!player || !officialSampleEmbedUrl) return;
    const updatePlayerSize = () => {
      const width = Math.max(260, Math.round(player.getBoundingClientRect().width));
      const height = Math.round((width * 167) / 260);
      setOfficialPlayerSize((current) => current.width === width && current.height === height ? current : { width, height });
    };
    updatePlayerSize();
    const observer = new ResizeObserver(updatePlayerSize);
    observer.observe(player);
    return () => observer.disconnect();
  }, [officialSampleEmbedUrl]);
  const currentLabel = displayPrice != null && displayPrice > 0 ? `¥${displayPrice.toLocaleString("ja-JP")}` : "価格未取得";
  const hasDiscount = Boolean(displayPrice && regularPrice && regularPrice > displayPrice);
  const selectedPriceSummary = getPriceSeriesSummary(priceHistory, activePriceSeriesKey);
  const selectedSeriesPrice = selectedPriceSummary?.latest.price ?? displayPrice;
  const ninetyDaysAgo = clockNow === null ? Number.POSITIVE_INFINITY : clockNow - 90 * 24 * 60 * 60 * 1000;
  const selectedSeries90DayPrices = priceHistory
    .filter((item) =>
      item.display_name.replace(/\s+/g, "").trim() === selectedPriceSummary?.series.displayName &&
      (item.period ?? null) === (selectedPriceSummary?.series.period ?? null) &&
      Date.parse(item.changed_at) >= ninetyDaysAgo,
    )
    .map((item) => item.sale_price != null && item.sale_price > 0 ? item.sale_price : item.normal_price ?? 0)
    .filter((price) => price > 0);
  const lowestSelectedSeries90Days = selectedSeries90DayPrices.length ? Math.min(...selectedSeries90DayPrices) : null;
  const distanceTo90DayLow = selectedSeriesPrice != null && lowestSelectedSeries90Days != null && selectedSeriesPrice > lowestSelectedSeries90Days
    ? selectedSeriesPrice - lowestSelectedSeries90Days
    : null;
  const showBuyTiming = Boolean(selectedPriceSummary && isBuyTimingEligible({
    recordCount: selectedPriceSummary.recordCount,
    firstAt: selectedPriceSummary.firstDate,
    lastAt: selectedPriceSummary.lastDate,
    currentPrice: selectedSeriesPrice,
    lowestPrice: selectedPriceSummary.lowestPrice,
  }));
  const fallbackSampleImage = sampleImages[0]?.image_url ?? work.image_url;
  const priceCheckedAt = selectedPriceSummary
    ? formatPriceHistoryDate(selectedPriceSummary.lastDate)
    : formatDate(priceHistory[0]?.changed_at);
  const latestPriceRecordAt = selectedPriceSummary?.lastDate ?? (priceHistory[0]?.changed_at ? new Date(priceHistory[0].changed_at) : null);
  const priceRecordIsStale = clockNow != null && (latestPriceRecordAt == null || clockNow - latestPriceRecordAt.getTime() > 30 * 24 * 60 * 60 * 1000);
  useEffect(() => {
    setPurchasePrice(selectedSeriesPrice);
  }, [selectedSeriesPrice, setPurchasePrice]);

  const durationLabel = formatDuration(work.duration);
  const priceStatus = hasDiscount
    ? `${priceRecordIsStale ? "価格記録時点" : "現在の代表価格"}はセール中：通常${regularPrice?.toLocaleString("ja-JP")}円が${displayPrice?.toLocaleString("ja-JP")}円（${discountRate}%OFF）`
    : displayPrice && displayPrice > 0
      ? `${priceRecordIsStale ? "価格記録時点の価格" : "現在の代表価格"}：${displayPrice.toLocaleString("ja-JP")}円`
      : "代表価格は未取得です";
  const lowestStatus = selectedPriceSummary
    ? `選択中の価格系列で、記録上の最安値は${selectedPriceSummary.lowestPrice.toLocaleString("ja-JP")}円です。`
    : "価格履歴から最安値を確認できません。";
  const workSummary = [
    priceStatus,
    `価格記録日：${priceCheckedAt}`,
    lowestStatus,
    durationLabel ? `収録時間は${durationLabel}。` : null,
  ].filter(Boolean).join("\n");

  return <section className="grid gap-2 lg:grid-cols-[minmax(0,1.08fr)_minmax(380px,0.92fr)] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-0">
    <div className="min-w-0 lg:col-start-2 lg:row-start-1">
      <div className="mb-2 inline-flex rounded bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600 lg:hidden">{work.product_id}</div>
      <h1 className="work-detail-title text-[20px] font-black leading-[1.375] text-slate-950">{work.title}</h1>
    </div>
    <div className="min-w-0 border-y border-slate-200 py-3 lg:col-start-2 lg:row-start-2 lg:mt-5 lg:py-4">
      <div className="mb-1 text-xs font-semibold text-slate-500">{priceRecordIsStale ? `価格記録時点の価格（${priceCheckedAt}）` : "現在の代表価格"}</div>
      <div className="flex items-end gap-3"><strong className="text-[48px] font-black leading-none text-pink-600">{currentLabel}</strong><span className="text-xs text-slate-500">価格記録日：{priceCheckedAt}</span>{hasDiscount && <><span className="text-sm text-slate-400 line-through">¥{regularPrice?.toLocaleString("ja-JP")}</span><span className="rounded bg-pink-100 px-2 py-1 text-xs font-black text-pink-700">{discountRate}%OFF</span></>}</div>
      {distanceTo90DayLow != null && <p className="mt-2 text-sm font-bold text-amber-800">記録上の最安値まで あと¥{distanceTo90DayLow.toLocaleString("ja-JP")}</p>}
      {work.affiliate_url && <AffiliateLink href={work.affiliate_url} workId={work.id} placement="detail-sidebar" sourcePage="direct" ariaLabel={work.title + "を表示中の系列価格でFANZA購入する"} className="mt-3 flex min-h-12 w-full items-center justify-center rounded-lg bg-pink-600 px-4 py-3 text-sm font-black text-white shadow-sm hover:bg-pink-700">FANZAで購入する{selectedSeriesPrice != null && selectedSeriesPrice > 0 ? ` ¥${selectedSeriesPrice.toLocaleString("ja-JP")}` : ""}</AffiliateLink>}
      <BuyerFirstPurchaseNote />
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-500"><span>発売日：<strong className="text-slate-800">{formatDate(work.release_date)}</strong></span>{durationLabel && <span>{durationLabel}</span>}<span>レビュー：<strong className="text-slate-800">★ {work.review_average > 0 ? work.review_average.toFixed(1) : "—"}（{work.review_count ?? 0}件）</strong></span></div>
    </div>
    <div className="order-first min-w-0 lg:order-none lg:col-start-1 lg:row-span-3 lg:row-start-1">
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border bg-zinc-950 shadow-lg">
        {discountRate > 0 && <div className="absolute left-3 top-3 z-10 rounded-lg bg-pink-600 px-3 py-1 text-xs font-black text-white shadow">{discountRate}%OFF</div>}
        {!showImage && useOfficialSample && compactOfficialSampleEmbedUrl ? <div ref={officialPlayerRef} className="relative h-full w-full overflow-hidden"><iframe key={compactOfficialSampleEmbedUrl} src={compactOfficialSampleEmbedUrl} title={`${work.title} 公式無料サンプル動画`} className="absolute inset-0 h-full w-full border-0" scrolling="no" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen onError={() => setOfficialSampleFailed(true)} referrerPolicy="strict-origin-when-cross-origin" /></div> : playableMovieUrl && !showImage && !nativeSampleFailed ? <video key={playableMovieUrl} autoPlay={preferNativeSamplePlayer} muted={preferNativeSamplePlayer} controls playsInline preload="metadata" poster={work.image_url ?? undefined} onError={() => setNativeSampleFailed(true)} className="h-full w-full object-contain" aria-label={`${work.title} 公式無料サンプル動画`}><source src={playableMovieUrl} type="video/mp4" onError={() => setNativeSampleFailed(true)} /></video> : samplePlaybackFailed && !showImage && officialWorkUrl ? <div className="relative h-full w-full bg-zinc-900">{fallbackSampleImage && <Image src={fallbackSampleImage} alt={work.title} fill sizes="(max-width: 1024px) 100vw, 720px" className="object-contain" />}<div className="absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-black/80 to-transparent p-4 pt-12"><AffiliateLink href={officialWorkUrl} workId={work.id} placement="sample-movie-fallback" sourcePage="direct" deliveryMode={sampleFallback.deliveryMode} ariaLabel={work.title + "のサンプルをFANZAで見る"} className="flex min-h-11 max-w-lg items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-center text-sm font-black text-zinc-900 shadow-lg hover:bg-pink-50"><PlayCircle size={20} className="shrink-0 text-pink-600" /><span>FANZAでサンプルを見る</span><ExternalLink size={15} className="shrink-0 text-zinc-500" /></AffiliateLink></div></div> : showImage && selectedSampleIndex != null && sampleImages[selectedSampleIndex] ? <button type="button" onClick={() => setViewerOpen(true)} className="relative block h-full w-full cursor-zoom-in" aria-label={`${work.title}のサンプル画像${selectedSampleIndex + 1}を拡大する`}><Image src={sampleImages[selectedSampleIndex].image_url} alt={work.title} fill sizes="(max-width: 1024px) 100vw, 720px" className="object-contain" /><span className="absolute bottom-3 right-3 rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white">{selectedSampleIndex + 1} / {sampleImages.length}</span></button> : <div className="relative h-full w-full"><Image src={work.image_url ?? ""} alt={work.title} fill sizes="(max-width: 1024px) 100vw, 720px" className="bg-white object-contain" />{officialWorkUrl ? <div className="absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-black/70 to-transparent p-4 pt-12"><AffiliateLink href={officialWorkUrl} workId={work.id} placement="sample-movie-fallback" sourcePage="direct" deliveryMode={sampleFallback.deliveryMode} ariaLabel={`${work.title}のサンプルをFANZA公式で確認する`} className="flex min-h-11 max-w-lg items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-center text-sm font-black text-zinc-900 shadow-lg hover:bg-pink-50"><PlayCircle size={20} className="shrink-0 text-pink-600" /><span>{sampleFallback.label}</span><ExternalLink size={15} className="shrink-0 text-zinc-500" /></AffiliateLink></div> : <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white"><ImageIcon size={13} />作品画像</div>}</div>}
      </div>
      <div className="mt-3 flex min-w-0 gap-2 overflow-x-auto pb-1" aria-label="動画・画像サムネイル">
        <button type="button" onClick={() => setSelected("movie")} aria-label="サンプル動画または作品画像を表示" aria-pressed={selected === "movie"} className={`relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition ${selected === "movie" ? "border-pink-500 ring-2 ring-pink-300" : "border-zinc-300"}`}><Image src={work.image_url ?? ""} alt="" fill sizes="96px" className="object-cover" />{hasSampleDestination && <span className="absolute inset-0 flex items-center justify-center bg-black/30"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-black"><PlayCircle size={20} /></span></span>}</button>
        {sampleImages.map((image, index) => <button key={image.sort_order} type="button" onClick={() => setSelected(index)} aria-label={`サンプル画像${index + 1}を表示`} aria-pressed={selected === index} className={`relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition ${selected === index ? "border-pink-500 ring-2 ring-pink-300" : "border-zinc-300"}`}><Image src={image.image_url} alt="" fill sizes="96px" className="object-cover" /></button>)}
      </div>
      {selected === "movie" && officialWorkUrl && <div className={`mt-3 items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 ${samplePlaybackFailed ? "flex" : "hidden lg:flex"}`} role="note" aria-label="動画が再生できない場合のサンプル表示"><div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-md bg-white">{fallbackSampleImage && <Image src={fallbackSampleImage} alt={work.title + "の公式サンプル画像"} fill sizes="96px" className="object-cover" />}</div><div className="min-w-0 flex-1"><p className="text-xs font-semibold leading-5 text-slate-700">動画が再生できない場合は、サンプル画像をご覧ください。</p><AffiliateLink href={officialWorkUrl} workId={work.id} placement="sample-movie-fallback" sourcePage="direct" deliveryMode={sampleFallback.deliveryMode} ariaLabel={work.title + "のサンプルをFANZAで見る"} className="mt-1 inline-flex min-h-8 items-center gap-1 text-sm font-black text-pink-700 underline underline-offset-2"><span>FANZAでサンプルを見る</span><ExternalLink size={13} /></AffiliateLink></div></div>}
        {viewerOpen && selectedSampleIndex != null && <ImageViewer images={sampleImages} current={selectedSampleIndex ?? 0} onClose={() => setViewerOpen(false)} onPrev={() => setSelected((selectedSampleIndex ?? 0) === 0 ? sampleImages.length - 1 : (selectedSampleIndex ?? 0) - 1)} onNext={() => setSelected(((selectedSampleIndex ?? 0) + 1) % sampleImages.length)} />}
    </div>

    <div className="min-w-0 lg:col-start-2 lg:row-start-3">
      <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-600">{workSummary}</p>
      <div className="mt-6 mb-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {priceHistory.length > 0 ? <>
          {selectedPriceSummary && <div className="mb-4 rounded-xl bg-slate-50 p-3 text-sm" aria-live="polite">
            <div className="mb-3 font-bold text-slate-800">
              選択中：{formatDisplayName(selectedPriceSummary.series.displayName)}
              {selectedPriceSummary.series.period ? `［${selectedPriceSummary.series.period}］` : ""}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <div className="text-xs text-slate-500">この系列の最新記録価格</div>
                <div className="font-bold text-pink-700">¥{selectedPriceSummary.latest.price.toLocaleString("ja-JP")}
                  {selectedPriceSummary.latest.isSale && <span className="ml-1 text-xs font-medium text-red-600">セール記録</span>}
                </div>
                {showBuyTiming && <div className="mt-1 flex flex-wrap items-center gap-2"><span className="rounded-full bg-emerald-100 px-2 py-1 text-[11px] font-bold text-emerald-800">記録上の最安値に近い価格</span><span className="text-xs font-bold text-emerald-800">今が買い時です</span></div>}
                {selectedPriceSummary.latest.isSale && work.sale_end_at && <div className="mt-2 flex justify-start"><SaleCountdown saleEndAt={work.sale_end_at} /></div>}
                {selectedPriceSummary.latest.item.sale_price != null && selectedPriceSummary.latest.item.normal_price != null && <div className="text-xs text-slate-500">通常価格 ¥{selectedPriceSummary.latest.item.normal_price.toLocaleString("ja-JP")}</div>}
              </div>
              <div>
                <div className="text-xs text-slate-500">この系列の記録上の最安値</div>
                <div className="font-bold text-slate-800">¥{selectedPriceSummary.lowestPrice.toLocaleString("ja-JP")}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">記録件数・期間</div>
                <div className="font-semibold text-slate-800">{selectedPriceSummary.recordCount}件</div>
                <div className="text-xs text-slate-500">{formatPriceHistoryDate(selectedPriceSummary.firstDate)}〜{formatPriceHistoryDate(selectedPriceSummary.lastDate)}</div>
              </div>
            </div>
          </div>}
          <PriceChartTabs
            history={priceHistory}
            selectedSeriesKey={activePriceSeriesKey}
            onSelectedSeriesChange={setSelectedPriceSeriesKey}
          />
        </> : <p className="py-8 text-center text-sm text-slate-500">価格推移はまだありません。</p>}
      </div>
      <div className="flex items-stretch gap-2">
        {work.affiliate_url ? <AffiliateLink href={work.affiliate_url} workId={work.id} placement="detail-sidebar" sourcePage="direct" className="flex h-14 min-w-0 flex-1 items-center justify-center rounded-lg bg-pink-600 px-3 text-base font-bold text-white shadow-sm hover:bg-pink-700">FANZAで販売条件を見る</AffiliateLink> : <span className="flex h-14 min-w-0 flex-1 items-center justify-center rounded-lg bg-slate-100 px-3 text-base font-bold text-slate-400">FANZAリンク準備中</span>}
        <FavoriteButton workId={work.id} iconOnly className="flex h-14 w-[72px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-2xl leading-none text-slate-600 transition hover:border-pink-200 hover:bg-pink-50" />
      </div>
      <PriceAlertButton workId={work.id} workTitle={work.title} actress={work.actress} maker={work.maker} />
      <div className="mt-5 flex min-w-0 flex-wrap gap-2 border-t border-slate-200 pt-4">{work.actress && <ActressTags actress={work.actress} />}{work.maker && <Link href={`/maker/${encodeURIComponent(work.maker)}`} className="max-w-full break-words rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-700">🏢 {work.maker}</Link>}{genres.map((genre, index) => <Link key={`${genre}-${index}`} href={`/genre/${encodeURIComponent(genre)}`} className="max-w-full break-words rounded-full bg-indigo-100 px-3 py-1 text-sm font-semibold text-indigo-700">🏷 {genre}</Link>)}</div>
    </div>
  </section>;
}
