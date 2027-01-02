import Header from "@/components/layout/Header";
import Link from "next/link";
import type { Metadata } from "next";
import Hero from "@/components/home/hero/Hero";
import HomeWorkCatalog from "@/components/home/HomeWorkCatalog";
import { getHomeAmateurPriceInsightContentIds } from "@/lib/homeAmateurPriceInsightIds";
import { HomeCatalogFilterProvider, HomeWorkTabs } from "@/components/home/HomeCatalogFilter";
import PriceInsightSections from "@/components/home/PriceInsightSections";
import ManufacturerSaleCycleSection from "@/components/home/ManufacturerSaleCycleSection";
import TabConditionalSection from "@/components/home/TabConditionalSection";
import HomeActressSaleSection from "@/components/home/HomeActressSaleSection";
import { supabase } from "@/lib/supabase";
import type { Work } from "@/types/work";
import { buildInsightsForWorks, type HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import { getHomeRanking } from "@/lib/getHomeRanking";
import { NON_VR_GENRE_OR_FILTER, isNonVrWork, isVrWork } from "@/lib/vr";
import { sortTrendingWorks } from "@/lib/trendingRanking";
import { pageMetadata } from "@/lib/seo";
import { getActiveSaleValueCampaign } from "@/lib/saleValueCampaigns";
import { getFanzaAmateurHomeSections } from "@/lib/dmm/fanzaAmateurCatalog";
import FanzaTvTrialAffiliateCta from "@/app/components/FanzaTvTrialAffiliateCta";
import { getHomeHeroDailyRecordLowCount, getHomeHeroDailyUpdatedWorkCount, getHomeHeroMakerCount } from "@/lib/getHomeHeroStats";
import { normalizeAffiliateUrlsForSite } from "@/lib/dmm/siteAffiliateUrl";
import { getHomeActressSaleWorks } from "@/lib/getHomeActressSaleWorks";
import { ACTRESS_DIRECTORY_ROWS } from "@/lib/catalog/actressNameDirectory";

export const metadata: Metadata = pageMetadata({
  title: "FANZA作品の買い時・過去最安値・価格比較 | 発掘LAB",
  description: "FANZA作品の現在価格、過去最安値、レビュー、セール終了時期を確認して、今買うべきか待つべきか判断できます。",
  canonical: "/",
});

export const revalidate = 1800;
// Serve a cached homepage and refresh it in the background. Optional data
// paths below fail soft when build-time or revalidation-time sources are slow.

// Keep optional TOP data within one request budget. Each data path is bounded
// so a deadline does not leave a long-running catalog scan behind the render.
const HOME_DATA_TIMEOUT_MS = 10_000;
const HOME_WORK_FETCH_LIMIT = 500;

function homeErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object") {
    const value = error as { code?: unknown; message?: unknown; details?: unknown; hint?: unknown };
    const fields = Object.fromEntries(["code", "message", "details", "hint"]
      .map((key) => [key, value[key as keyof typeof value]])
      .filter(([, item]) => item != null && item !== ""));
    return Object.keys(fields).length ? JSON.stringify(fields) : JSON.stringify(error);
  }
  return String(error ?? "unknown error");
}

async function recoverHomeData<T>(
  label: string,
  request: Promise<T>,
  fallback: T,
  deadlineAt = performance.now() + HOME_DATA_TIMEOUT_MS,
  onUnavailable?: () => void,
): Promise<T> {
  const remainingMs = Math.max(0, deadlineAt - performance.now());
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<T>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("request timed out")), remainingMs);
      }),
    ]);
  } catch (error) {
    onUnavailable?.();
    const message = homeErrorMessage(error);
    console.warn(`[home] ${label} is temporarily unavailable: ${message}`);
    return fallback;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

export default async function Home() {
  const unavailableHomeSections = new Set<string>();
  // eslint-disable-next-line react-hooks/purity -- request-local deadline for optional server data.
  const dataDeadlineAt = performance.now() + HOME_DATA_TIMEOUT_MS;
  // eslint-disable-next-line react-hooks/purity -- separate request-local deadline for the actress sale query.
  const actressSaleDeadlineAt = performance.now() + 12_000;
  const now = new Date();
  const activeCampaign = getActiveSaleValueCampaign(now);
  const [rankingResult, saleResult, actressSaleWorks, amateurCampaignResult, newResult, vrRankingResult] =
    await Promise.all([
      recoverHomeData("ranking", getHomeRanking(), [], dataDeadlineAt, () => unavailableHomeSections.add("ranking")),
      recoverHomeData("sale", (async () => supabase
        .from("works")
        .select("id,product_id,title,image_url,actress,genre,maker,series,price,sale_price,list_price,discount_rate,review_average,review_count,sale_end_at,affiliate_url")
        .eq("is_on_sale", true)
        .or(NON_VR_GENRE_OR_FILTER)
        .not("title", "ilike", "%VR%")
        .order("realtime_rank", { ascending: true, nullsFirst: false })
        .order("review_count", { ascending: false, nullsFirst: false })
        .limit(20))(), { success: true, data: [], error: null, count: 0, status: 200, statusText: "OK" }, dataDeadlineAt, () => unavailableHomeSections.add("sale")),
      recoverHomeData("actress sale", getHomeActressSaleWorks(), [], actressSaleDeadlineAt),
      recoverHomeData("amateur sections", getFanzaAmateurHomeSections(), { popular: [], campaign: [], latest: [], totalCount: 0 }, dataDeadlineAt, () => unavailableHomeSections.add("amateur")),
      recoverHomeData("new", (async () => supabase
        .from("works")
        .select("id,product_id,title,image_url,actress,genre,maker,score,price,sale_price,list_price,discount_rate,review_average,review_count,release_date,sale_end_at,affiliate_url")
        .eq("stage", "NEW")
        .or(NON_VR_GENRE_OR_FILTER)
        .not("title", "ilike", "%VR%")
        .order("release_date", { ascending: false, nullsFirst: false })
        .limit(12))(), { success: true, data: [], error: null, count: 0, status: 200, statusText: "OK" }, dataDeadlineAt, () => unavailableHomeSections.add("new")),
      recoverHomeData("vr ranking", (async () => supabase
        .from("works")
        .select("id,product_id,title,image_url,actress,genre,maker,series,price,sale_price,list_price,discount_rate,review_average,review_count,ranking,realtime_rank,previous_realtime_rank,sale_end_at,affiliate_url")
        .or("genre.ilike.%VR%,title.ilike.%VR%,genre.ilike.%ＶＲ%,title.ilike.%ＶＲ%")
        .limit(HOME_WORK_FETCH_LIMIT))(), { success: true, data: [], error: null, count: 0, status: 200, statusText: "OK" }, dataDeadlineAt, () => unavailableHomeSections.add("vr")),
    ]);

  const normalizeWork = (work: Work): Work => normalizeAffiliateUrlsForSite(work);
  const normalizeAmateurCard = <T extends { item: { affiliateURL: string } }>(card: T): T => normalizeAffiliateUrlsForSite(card);
  const rankingWorks = (rankingResult as Work[]).map(normalizeWork);
  const saleWorks = ((saleResult.data ?? []) as Work[]).filter(isNonVrWork).slice(0, 20).map(normalizeWork);
  const amateurCampaignCards = amateurCampaignResult.campaign.slice(0, 12).map(normalizeAmateurCard);
  const amateurPopularCards = amateurCampaignResult.popular.slice(0, 12).map(normalizeAmateurCard);
  const newWorks = ((newResult.data ?? []) as Work[]).filter(isNonVrWork).slice(0, 12).map(normalizeWork);
  const vrWorks = sortTrendingWorks(((vrRankingResult.data ?? []) as Work[]).filter(isVrWork)).slice(0, 12).map(normalizeWork);
  const topCardPriceInsightsRaw = await recoverHomeData(
    "catalog price histories",
    buildInsightsForWorks(
      [...new Map(
        [...rankingWorks, ...saleWorks, ...newWorks, ...vrWorks].map((work) => [work.id, work]),
      ).values()] as unknown as HomePriceInsightWork[],
      new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString(),
      { requireBuyTimingSignal: false },
    ),
    [],
    dataDeadlineAt,
    () => unavailableHomeSections.add("price-history"),
  );
  const topCardPriceInsights = normalizeAffiliateUrlsForSite(topCardPriceInsightsRaw);
  const topCardPriceInsightsById = new Map(topCardPriceInsights.map((work) => [work.id, work]));
  const [lowestUpdatesCount, dailyUpdatedWorkCount, makerCount, homeStats] = await Promise.all([
    recoverHomeData("today record-low count", getHomeHeroDailyRecordLowCount(), null, performance.now() + 15_000),
    recoverHomeData("today updated-work count", getHomeHeroDailyUpdatedWorkCount(), null, performance.now() + 15_000),
    recoverHomeData("maker union", getHomeHeroMakerCount(), null, performance.now() + 15_000),
    recoverHomeData("site statistics", (async () => {
      const { data, error } = await supabase
        .from("site_statistics")
        .select("total_works,total_makers")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    })(), null, performance.now() + 15_000),
  ]);
  // Reserve visible works from the highest-priority row first so the three
  // price-intelligence sections do not repeat the same titles on mobile.
  const buyTiming = [...topCardPriceInsights]
    .sort((a, b) => b.buyScore - a.buyScore || a.id - b.id)
    .slice(0, 3);
  const reservedWorkIds = new Set(buyTiming.map((work) => work.id));
  const priceDrops = topCardPriceInsights
    .filter((work) => work.dropAmount > 0 && !reservedWorkIds.has(work.id))
    .sort((a, b) => b.dropRate - a.dropRate || b.dropAmount - a.dropAmount)
    .slice(0, 5);
  for (const work of priceDrops) reservedWorkIds.add(work.id);
  const lowestUpdates = topCardPriceInsights
    .filter((work) => work.currentPrice <= work.low90Price && !reservedWorkIds.has(work.id))
    .sort((a, b) => b.buyScore - a.buyScore || a.id - b.id)
    .slice(0, 5);
  for (const work of lowestUpdates) reservedWorkIds.add(work.id);
  const homePriceSignals = { lowestUpdates, priceDrops, buyTiming, dailyUpdatedWorkCount };
  const homePriceInsightAmateurContentIds = getHomeAmateurPriceInsightContentIds(topCardPriceInsights, [...amateurCampaignResult.popular, ...amateurCampaignResult.campaign, ...amateurCampaignResult.latest].map(normalizeAmateurCard));
  const trackedWorksCount = homeStats?.total_works != null && amateurCampaignResult.totalCount > 0
    ? homeStats.total_works + amateurCampaignResult.totalCount
    : null;
  const featuredInsightWork = topCardPriceInsights
    .filter((work) => Boolean(work.image_url) && !reservedWorkIds.has(work.id))
    .sort((a, b) => b.buyScore - a.buyScore || a.id - b.id)[0] ?? null;
  const fallbackFeaturedWork = [...rankingWorks, ...saleWorks, ...newWorks, ...vrWorks]
    .find((work) => work.image_url && !reservedWorkIds.has(work.id)) ?? null;
  const featuredWork = featuredInsightWork ?? (fallbackFeaturedWork ? {
    id: fallbackFeaturedWork.id,
    title: fallbackFeaturedWork.title,
    image_url: fallbackFeaturedWork.image_url,
    currentPrice: fallbackFeaturedWork.sale_price > 0 && fallbackFeaturedWork.sale_price < fallbackFeaturedWork.price
      ? fallbackFeaturedWork.sale_price
      : fallbackFeaturedWork.price,
  } : null);
  const makerByWorkId = new Map(saleWorks.map((work) => [work.id, work.maker]));
  const heroSalePreviewWorks = saleWorks.filter((work) => work.price > 0 && work.sale_price > 0 && work.sale_price < work.price && !reservedWorkIds.has(work.id)).slice(0, 3);
  const homeShelfReservedIds = new Set([...reservedWorkIds, ...heroSalePreviewWorks.map((work) => work.id), ...(featuredWork ? [featuredWork.id] : [])]);
  const uniqueHomeShelf = (items: Work[]) => items.filter((work) => {
    if (homeShelfReservedIds.has(work.id)) return false;
    homeShelfReservedIds.add(work.id);
    return true;
  });
  const homeSaleWorks = uniqueHomeShelf(saleWorks);
  const homeNewWorks = uniqueHomeShelf(newWorks);
  const homeRankingWorks = uniqueHomeShelf(rankingWorks);
  const homeVrWorks = uniqueHomeShelf(vrWorks);
  const saleCycleWorks = topCardPriceInsights
    .filter((work) => makerByWorkId.has(work.id))
    .map((work) => ({ maker: makerByWorkId.get(work.id) ?? null, work }));
  return (
    <>
      <Header />
      <main className="min-h-screen bg-white text-slate-950">
        <HomeCatalogFilterProvider>        <Hero
          trackedWorksCount={trackedWorksCount}
          dailyUpdatedWorkCount={homePriceSignals.dailyUpdatedWorkCount}
          makerCount={makerCount}
          activeCampaign={activeCampaign}
          featuredWork={featuredWork}
          salePreviewWorks={heroSalePreviewWorks}
          newUserEntry={<div className="mt-4 flex flex-wrap gap-2"><Link href="/guide/first-purchase" className="inline-flex min-h-10 items-center rounded-full border border-slate-200 bg-white px-4 text-sm font-black text-slate-900 transition hover:border-pink-300 hover:text-pink-700">初めての方へ：買い方ガイド</Link><Link href="#fanza-tv-trial" className="inline-flex min-h-10 items-center rounded-full bg-pink-600 px-4 text-sm font-black text-white transition hover:bg-pink-700">FANZA TV無料お試し</Link></div>}
        />
        <nav aria-label="女優名の五十音索引" className="mx-auto mt-4 flex max-w-[1200px] flex-wrap items-center gap-2 px-4 sm:px-6 lg:px-8">
          <Link href="/actress-index" className="mr-1 text-sm font-black text-slate-700 hover:text-pink-600">女優名を読みから探す</Link>
          {ACTRESS_DIRECTORY_ROWS.map((row) => <Link prefetch={false} key={row.id} href={`/actress-index/${row.id}`} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-bold text-slate-700 transition hover:border-pink-300 hover:text-pink-600">{row.label}</Link>)}
        </nav>
        <div className="mx-auto max-w-[1200px] px-4 py-3 sm:px-6 lg:px-8"><HomeWorkTabs /></div>
        <PriceInsightSections activeCampaign={activeCampaign} regularCandidates={topCardPriceInsights} regularRows={{ lowestUpdates, priceDrops, buyTiming }} amateurCards={[...amateurCampaignResult.popular, ...amateurCampaignResult.campaign, ...amateurCampaignResult.latest].map(normalizeAmateurCard)} />
        <TabConditionalSection hideOnAmateur><ManufacturerSaleCycleSection works={saleCycleWorks} /></TabConditionalSection>
        <HomeActressSaleSection works={actressSaleWorks} />
        <FanzaTvTrialAffiliateCta />
        <HomeWorkCatalog
          saleWorks={homeSaleWorks}
          amateurCampaignCards={amateurCampaignCards}
          newWorks={homeNewWorks}
          amateurLatestCards={amateurCampaignResult.latest.slice(0, 12).map(normalizeAmateurCard)}
          rankingWorks={homeRankingWorks}
          amateurPopularCards={amateurPopularCards}
          vrWorks={homeVrWorks}
          priceInsights={topCardPriceInsights}
          reservedAmateurContentIds={homePriceInsightAmateurContentIds}
        />
        <p className="mx-auto max-w-[1200px] px-4 pb-6 text-[13px] leading-5 text-slate-500">いまの価格と過去の最安値、値動きを見比べて、買うタイミングを決められます。</p>
        </HomeCatalogFilterProvider>
      </main>
    </>
  );
}
