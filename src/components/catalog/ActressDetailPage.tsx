import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Ruler, Shapes } from "lucide-react";
import Header from "@/components/layout/Header";
import WorkImage from "@/components/home/WorkImage";
import FanzaStyleWorkCard from "@/components/catalog/FanzaStyleWorkCard";
import IntegratedActressSection from "@/components/catalog/IntegratedActressSection";
import IntegratedActressWorksSection from "@/components/catalog/IntegratedActressWorksSection";
import ActressMakerHubLinks from "@/components/catalog/ActressMakerHubLinks";
import { getIntegratedActressSummary, getIntegratedActressWorksPage, type IntegratedActressWorkRow } from "@/lib/catalog/integratedActresses";
import type { Work } from "@/types/work";
import TrackedWorkLink from "@/app/components/TrackedWorkLink";
import ActressMobileFeaturedPrice from "./ActressMobileFeaturedPrice";
import { workDetailHref } from "@/lib/affiliateTracking";
import { selectActressMobileFeature } from "@/lib/catalog/actressMobileFeature";
import { pageMetadata } from "@/lib/seo";
import { getEntityIndexSummary, isEntityIndexable } from "@/lib/catalog/entityIndexSummaries";
import { ENTITY_PAGE_SIZE, getActressContext, getActressWorksPage } from "@/lib/catalog/entityWorks";
import { getActressProfiles } from "@/lib/catalog/actressProfiles";
import { buildInsightsForWorksMeasured, fetchRecordedLowDates, type HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import MiniPriceHistoryChart from "@/components/home/MiniPriceHistoryChart";
import { normalizeAffiliateUrlsForSite } from "@/lib/dmm/siteAffiliateUrl";
import { sortReleasedActressWorksFirst } from "@/lib/catalog/actressReleaseStatus";

export const revalidate = 43200;

export async function actressMetadata(actressName: string, page = 1): Promise<Metadata> {
  let robots: Metadata["robots"] = { index: false, follow: true };
  let image: string | undefined;
  let integration: Awaited<ReturnType<typeof getIntegratedActressSummary>> = null;
  try {
    const summary = await getEntityIndexSummary("actress", actressName);
    image = summary?.imageUrl ?? undefined;
    const pageResult = page === 1 ? await getActressWorksPage(actressName, 1) : null;
    if (page === 1 && summary && isEntityIndexable("actress", summary) && pageResult && !pageResult.error && pageResult.works.length > 0) robots = undefined;
  } catch {
    // Keep unavailable standard actress pages out of search indexes.
  }
  try {
    integration = await getIntegratedActressSummary(actressName);
  } catch {
    // Integration is an additive section; its failure must not suppress indexing.
  }
  const pageTitle = integration ? `${actressName}の通常・素人出演作品・価格履歴${page > 1 ? ` ${page}ページ目` : ""} | 発掘LAB` : `${actressName}の出演作品・プロフィール${page > 1 ? ` ${page}ページ目` : ""} | 発掘LAB`;
  const pageDescription = integration ? `${actressName}の通常FANZA作品${Number(integration.regular_work_count).toLocaleString("ja-JP")}件と素人作品${Number(integration.amateur_work_count).toLocaleString("ja-JP")}件を統合掲載。セール状況、記録上の最安値、価格の観測履歴を確認できます。` : `${actressName}のプロフィール、高コスパ作品、最新作、出演作品一覧を掲載。作品ごとの価格やレビュー情報も確認できます。`;
  return pageMetadata({ title: pageTitle, description: pageDescription, canonical: `/actress/${encodeURIComponent(actressName)}${page > 1 ? `/page/${page}` : ""}`, image, robots });
}

function releaseDate(value: string | null) { return value ? new Date(value).getTime() || 0 : 0; }
function priceOf(work: Work) { return work.sale_price > 0 ? work.sale_price : work.price; }
function costPerformanceScore(work: Work) {
  const reviewAverage = Math.min(Math.max(work.review_average ?? 0, 0), 5) / 5;
  const reviewConfidence = Math.min(Math.log10(Math.max(work.review_count ?? 0, 0) + 1) / 2.5, 1);
  const quality = Math.min(Math.max(work.score ?? 0, 0), 100) / 100;
  const discount = Math.min(Math.max(work.discount_rate ?? 0, 0), 100) / 100;
  const pricePenalty = Math.min(priceOf(work) / 5000, 1);
  return quality * 0.45 + reviewAverage * 0.25 + reviewConfidence * 0.15 + discount * 0.15 - pricePenalty * 0.12;
}

export async function ActressDetailPage({ actressName, currentPage }: { actressName: string; currentPage: number }) {
  const [summary, pageResult, contextResult, profiles, integratedSummary] = await Promise.all([
    getEntityIndexSummary("actress", actressName).catch(() => null),
    getActressWorksPage(actressName, currentPage).catch(() => ({
      error: { code: "UPSTREAM_UNAVAILABLE", message: "一時的に作品データを取得できません", details: "", hint: "" },
      works: [],
    })),
    getActressContext(actressName).catch(() => ({ error: null, works: [] })),
    getActressProfiles([actressName]).catch((error) => {
      console.error("[actress-profile] lookup failed", {
        actressName,
        message: error instanceof Error ? error.message : "unknown",
      });
      return [];
    }),
    getIntegratedActressSummary(actressName).catch(() => null),
  ]);
  const integratedPage: { rows: IntegratedActressWorkRow[]; totalCount: number; error?: boolean } | null = integratedSummary
    ? await getIntegratedActressWorksPage(actressName, currentPage, ENTITY_PAGE_SIZE).then((page) => ({
      ...page,
      totalCount: page.totalCount || Number(integratedSummary.regular_work_count) + Number(integratedSummary.amateur_work_count),
      error: false,
    })).catch((error) => {
      console.error("[integrated-actress] unified works page load failed", {
        actressName,
        page: currentPage,
        message: error instanceof Error ? error.message : "unknown",
      });
      return { rows: [], totalCount: Number(integratedSummary.regular_work_count) + Number(integratedSummary.amateur_work_count), error: true };
    })
    : null;
  const normalizedIntegratedPage = integratedPage ? normalizeAffiliateUrlsForSite(integratedPage) : null;
  const works = normalizeAffiliateUrlsForSite(sortReleasedActressWorksFirst(
    [...pageResult.works as Work[]],
    (work) => work.release_date ?? work.product_release_date,
    (a, b) => releaseDate(b.release_date ?? b.product_release_date) - releaseDate(a.release_date ?? a.product_release_date) || b.id - a.id,
  ));
  if (!pageResult.error && works.length === 0 && (!normalizedIntegratedPage || normalizedIntegratedPage.rows.length === 0)) notFound();
  const profile = profiles.find((item) => item.name === actressName);
  const contextWorks = normalizeAffiliateUrlsForSite(contextResult.works as Work[]);
  const totalCount = normalizedIntegratedPage
    ? normalizedIntegratedPage.totalCount
    : summary?.count ?? ((currentPage - 1) * ENTITY_PAGE_SIZE + works.length);
  const totalPages = Math.max(1, Math.ceil(totalCount / ENTITY_PAGE_SIZE));
  const topWork = works[0] ?? contextWorks[0];
  const highCostCandidates = [...contextWorks].filter((work) => priceOf(work) > 0);
  const highCostWorks = sortReleasedActressWorksFirst(
    highCostCandidates,
    (work) => work.release_date ?? work.product_release_date,
    (a, b) => costPerformanceScore(b) - costPerformanceScore(a) || (b.review_average ?? 0) - (a.review_average ?? 0) || (b.review_count ?? 0) - (a.review_count ?? 0) || b.id - a.id,
  ).slice(0, 6);
  const integratedRegularWorks = (integratedPage?.rows ?? [])
    .filter((row) => row.source_type === "regular" && row.regular_work)
    .map((row) => row.regular_work as unknown as Work);
  const insightCandidates = [...new Map([...highCostWorks, ...works].map((work) => [work.id, work])).values()];
  const recordCandidates = [...new Map([...insightCandidates, ...integratedRegularWorks].map((work) => [work.id, work])).values()];
  const observedAt = new Date().getTime();
  const priceInsightMeasurement = await buildInsightsForWorksMeasured(
    insightCandidates as unknown as HomePriceInsightWork[],
    new Date(observedAt - 90 * 24 * 60 * 60 * 1000).toISOString(),
    { requireBuyTimingSignal: false },
  ).catch(() => ({ insights: [], historyRowCount: 0, elapsedMs: 0 }));
  const recordedLowDates = await fetchRecordedLowDates(recordCandidates).catch(() => new Map<string, string>());
  const recordedLowsByWorkId = new Map(recordCandidates.flatMap((work) => {
    const date = recordedLowDates.get(work.product_id);
    return work.lowest_price != null && work.lowest_price > 0 && date
      ? [[work.id, { price: work.lowest_price, date }] as const]
      : [];
  }));
  const priceInsights = priceInsightMeasurement.insights;
  const priceInsightsByWorkId = new Map(priceInsights.map((insight) => [insight.id, insight]));
  const worksWithMultiDayPriceHistory = priceInsights.filter((insight) => {
    const observedDates = new Set(
      insight.priceHistory
        .filter((point) => !point.isCurrent)
        .map((point) => point.changedAt.slice(0, 10)),
    );
    return observedDates.size >= 2;
  }).length;
  const featuredWork = selectActressMobileFeature([...new Map([...works, ...contextWorks].map((work) => [work.id, work])).values()], priceInsightsByWorkId, observedAt);
  const isPriceHistoryPilot = false;
  const priceHistoryFeatures = isPriceHistoryPilot
    ? [...priceInsights]
      .filter((insight) => insight.priceHistory.filter((point) => !point.isCurrent).length >= 2)
      .sort((a, b) => (a.currentPrice - a.low90Price) / Math.max(a.low90Price, 1) - (b.currentPrice - b.low90Price) / Math.max(b.low90Price, 1))
      .slice(0, 3)
    : [];
  const hasMeasurements = Boolean(profile?.bust_cm || profile?.waist_cm || profile?.hip_cm);
  const profileImage = profile?.image_url_large || profile?.image_url_small || null;
  const representativeImage = summary?.imageUrl || topWork?.image_url || null;
  const pageHref = (targetPage: number) => targetPage > 1 ? `/actress/${encodeURIComponent(actressName)}/page/${targetPage}` : `/actress/${encodeURIComponent(actressName)}`;
  const topWorkGridClass = "grid max-w-[1500px] grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6";

  return <><Header /><main className="min-h-screen bg-[#f8fafc] text-slate-950"><div className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
    <Link href="/actress" className="inline-flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-pink-600"><ArrowLeft size={15} /> 女優一覧に戻る</Link>
    <section className="mt-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:mt-6 sm:p-7">
      <div className="flex items-start gap-3 sm:items-center sm:gap-6">
        <div className="relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-full border-4 border-pink-600 bg-slate-100 sm:h-32 sm:w-32">
          <WorkImage src={profileImage || representativeImage} fallbackSrc={profileImage ? representativeImage : null} alt={`${actressName}のプロフィール写真`} sizes="128px" unoptimized className="object-cover" />
        </div>
        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-3 sm:items-center sm:gap-5">
          <div>
            <h1 className="text-xl font-black sm:text-4xl">{actressName}の出演作品・プロフィール</h1>
            {profile?.ruby && <p className="mt-1 text-sm text-slate-500">{profile.ruby}</p>}
          </div>
          {profile && (profile.birthday || profile.height_cm) && <div className="space-y-2 text-sm">
            {profile.birthday && <p className="flex items-center gap-2 text-slate-500"><CalendarDays size={15} /> 生年月日 <strong className="text-slate-800">{profile.birthday}</strong></p>}
            {profile.height_cm && <p className="flex items-center gap-2 text-slate-500"><Ruler size={15} /> 身長 <strong className="text-slate-800">{profile.height_cm} cm</strong></p>}
          </div>}
          {profile && hasMeasurements && <p className="flex items-center gap-2 text-sm text-slate-500"><Shapes size={15} /> スリーサイズ <strong className="text-slate-800">B{profile.bust_cm ?? "-"} / W{profile.waist_cm ?? "-"} / H{profile.hip_cm ?? "-"}</strong></p>}
        </div>
      </div>
      <p className="mt-3 border-t border-slate-100 pt-3 text-sm leading-6 text-slate-600 sm:mt-5 sm:pt-4">出演作品は全{totalCount.toLocaleString("ja-JP")}作品。最新作品や価格・レビュー情報を見ながら、作品を比較できます。</p>
      {worksWithMultiDayPriceHistory > 0 && <p className="mt-3 hidden rounded-lg bg-pink-50 px-4 py-3 text-sm leading-6 text-slate-700 sm:block">高コスパ作品とこのページの作品一覧（最大{insightCandidates.length}作品）のうち、各作品の初期表示の販売形式・配信期間で90日以内に異なる2日以上の価格記録を比べられる作品は<strong className="text-pink-700"> {worksWithMultiDayPriceHistory}作品</strong>です。記録のない期間の価格は分かりません。</p>}
    </section>
    {integratedSummary && <IntegratedActressSection actressName={actressName} />}
    {currentPage === 1 && <ActressMakerHubLinks actressName={actressName} />}
    {isPriceHistoryPilot && <section aria-labelledby="actress-price-history" className="mt-6 rounded-xl border border-amber-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><p className="text-xs font-black tracking-wide text-amber-700">PRICE HISTORY · 90 DAYS</p><h2 id="actress-price-history" className="mt-1 text-lg font-black sm:text-xl">価格履歴から見る買い時</h2></div>
        <span className="text-xs font-bold text-slate-500">通常作品の代表例・{insightCandidates.length}作品／履歴{priceInsightMeasurement.historyRowCount}件を確認</span>
      </div>
      {priceHistoryFeatures.length ? <div className="mt-4 grid gap-3 lg:grid-cols-3">
        {priceHistoryFeatures.map((insight) => {
          const gap = Math.max(0, insight.currentPrice - insight.low90Price);
          const saleDays = [...new Set(insight.priceHistory.filter((point) => !point.isCurrent && point.priceKind === "sale").map((point) => point.changedAt.slice(0, 10)))];
          const intervals = saleDays.slice(1).map((day, index) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${saleDays[index]}T00:00:00Z`)) / 86400000));
          const medianInterval = intervals.length ? [...intervals].sort((a, b) => a - b)[Math.floor(intervals.length / 2)] : null;
          return <article key={insight.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <h3 className="line-clamp-2 min-h-10 text-sm font-black">{insight.title}</h3>
            <p className="mt-1 text-[11px] font-bold text-slate-500">{insight.seriesDisplayName}{insight.seriesPeriod ? `［${insight.seriesPeriod}］` : ""}</p>
            <div className="mt-2 flex items-baseline justify-between gap-2"><span className="text-sm font-bold">現在 ¥{insight.currentPrice.toLocaleString("ja-JP")}</span><span className="text-xs font-black text-pink-700">記録最安 ¥{insight.low90Price.toLocaleString("ja-JP")}{gap ? `・差 ¥${gap.toLocaleString("ja-JP")}` : "・最安値タイ"}</span></div>
            <div className="mt-2 rounded-md border border-slate-200 bg-white p-2"><MiniPriceHistoryChart points={insight.priceHistory} windowStartAt={insight.priceWindowStartAt} windowEndAt={insight.priceWindowEndAt} lowPrice={insight.low90Price} currentPrice={insight.currentPrice} variant="compact" /></div>
            <p className="mt-2 text-[11px] leading-4 text-slate-600">90日内の同一系列価格記録 {insight.priceHistory.filter((point) => !point.isCurrent).length}件。セール価格の観測日 {saleDays.length}日{medianInterval !== null ? `・観測日の間隔中央値 約${medianInterval}日` : ""}。記録の間隔は開催周期を保証しないため、次回日程は予測しません。</p>
          </article>;
        })}
      </div> : <p className="mt-3 rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">対象候補の90日価格履歴を十分に確認できませんでした。価格推移・セール間隔は表示していません。</p>}
      <p className="mt-3 text-xs leading-5 text-slate-500">作品一覧と高コスパ候補の一部を対象にした表示です。全作品の集計ではありません。価格は作品ごとに同じ販売形式・視聴期間の履歴だけを比較し、欠けた記録期間の価格は不明です。</p>
    </section>}
    {featuredWork && <section aria-labelledby="actress-mobile-feature" className="mt-3 rounded-lg border border-pink-200 bg-white p-3 shadow-sm sm:hidden">
      <h2 id="actress-mobile-feature" className="mb-2 text-xs font-bold text-slate-600">この女優の代表作</h2>
      <TrackedWorkLink href={workDetailHref(featuredWork.work.id, "actress")} workId={featuredWork.work.id} title={featuredWork.work.title} itemListName="actress_mobile_feature" className="flex items-center gap-3 rounded focus-visible:outline-2 focus-visible:outline-pink-600">
        <div className="relative h-[64px] w-[80px] shrink-0 overflow-hidden rounded-md bg-slate-100">
          <WorkImage src={featuredWork.work.image_url} alt="" sizes="80px" className="object-cover" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-bold leading-5 text-slate-900">{featuredWork.work.title}</p>
          <ActressMobileFeaturedPrice key={featuredWork.work.id} price={featuredWork.price} regularPrice={featuredWork.work.price} kind={featuredWork.kind} saleEndTime={featuredWork.saleEndTime} />
        </div>
        <span aria-hidden="true" className="shrink-0 text-lg font-bold text-pink-700">›</span>
      </TrackedWorkLink>
    </section>}
    {worksWithMultiDayPriceHistory > 0 && <details className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 sm:hidden">
      <summary className="cursor-pointer font-bold">価格記録について</summary>
      <p className="mt-2 leading-5">直近90日で同じ販売形式・視聴期間の価格を2日以上比較できるのは{worksWithMultiDayPriceHistory}作品です。記録のない日の価格は不明です。</p>
    </details>}

    {highCostWorks.length > 0 && <section className="mt-8"><SectionTitle title="高コスパ作品" count={highCostWorks.length} color="amber" /><div className={topWorkGridClass}>{highCostWorks.map((work) => <FanzaStyleWorkCard key={`cost-${work.id}`} work={work} sourcePage="actress" insight={priceInsightsByWorkId.get(work.id)} recordedLow={recordedLowsByWorkId.get(work.id)} showScheduledRelease />)}</div></section>}
    {normalizedIntegratedPage?.error ? <div className="mt-10 rounded-lg border border-amber-200 bg-amber-50 p-8 text-center text-sm font-bold text-amber-900">統合した作品一覧を読み込めませんでした。</div> : normalizedIntegratedPage ? <IntegratedActressWorksSection actressName={actressName} currentPage={currentPage} rows={normalizedIntegratedPage.rows} totalCount={normalizedIntegratedPage.totalCount} recordedLowsByWorkId={recordedLowsByWorkId} /> : pageResult.error ? <div className="mt-10 rounded-lg border border-red-200 bg-white p-10 text-center font-black">作品を読み込めませんでした</div> : works.length > 0 && <section className="mt-10"><SectionTitle title="出演作品一覧" count={totalCount} color="pink" /><div className={topWorkGridClass}>{works.map((work) => <div key={work.id} className="min-w-0"><span className="mb-1 inline-flex rounded bg-sky-100 px-2 py-1 text-[10px] font-black text-sky-800">FANZA通常</span><FanzaStyleWorkCard work={work} sourcePage="actress" insight={priceInsightsByWorkId.get(work.id)} recordedLow={recordedLowsByWorkId.get(work.id)} showScheduledRelease /></div>)}</div>{totalPages > 1 && <nav aria-label={`${actressName}の出演作品一覧のページ送り`} className="mt-8 flex items-center justify-center gap-3"><span className="text-xs font-bold text-slate-400">{currentPage} / {totalPages}</span>{currentPage < totalPages && <Link href={pageHref(currentPage + 1)} className="rounded bg-slate-950 px-5 py-3 text-sm font-black text-white hover:bg-pink-600">次のページ →</Link>}</nav>}</section>}

  </div></main></>;
}

function SectionTitle({ title, count, color }: { title: string; count?: number; color: "amber" | "pink" }) { return <div className="mb-4 flex items-center gap-3"><span className={`h-7 w-1 rounded-full ${color === "amber" ? "bg-amber-400" : "bg-pink-500"}`} /><h2 className="text-xl font-black">{title}</h2>{count != null && <span className="text-xs font-bold text-zinc-500">({count}件)</span>}</div>; }
