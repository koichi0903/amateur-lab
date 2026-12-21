import { supabase } from "../../../lib/supabase";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import WorkDetailHero from "../../components/WorkDetailHero";
import { WorkDetailPurchaseCta, WorkDetailPurchaseProvider } from "../../components/WorkDetailPurchase";
import RelatedWorks from "../../components/RelatedWorks";
import Breadcrumb from "@/app/components/Breadcrumb";
import BreadcrumbJsonLd from "@/app/components/BreadcrumbJsonLd";
import ProductJsonLd from "@/app/components/ProductJsonLd";
import WorkPageViewTracker from "@/app/components/WorkPageViewTracker";
import IntegratedActressLinks from "@/components/catalog/IntegratedActressLinks";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { isOfficialSampleMovieUrl } from "@/lib/officialSampleMovie";
import { HAKKUTSU_SITE_DMM_AFFILIATE_ID, normalizeAffiliateUrlsForSite } from "@/lib/dmm/siteAffiliateUrl";
import {
  getSeoPilotDefaultPriceSeries,
  isWorkIndexable,
  WORK_INDEX_MIN_PRICE,
} from "@/lib/seoQuality";
import { buildWorkMetaDescription } from "@/lib/workMetadata";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { Work } from "@/types/work";
import Header from "@/components/layout/Header";
import MobilePurchaseBar from "@/app/components/MobilePurchaseBar";
import FanzaStyleWorkCard from "@/components/catalog/FanzaStyleWorkCard";
import { parseDatabaseDate } from "@/lib/dateTime";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { buildInsightsForWorks, type HomePriceInsightWork } from "@/lib/getHomePriceInsights";


function currentTimeMs() {
  return Date.now();
}

type WorkDetail = Work & {
  sample_movie_url: string | null;
  long_hit_rank: number | null;
};

const WORK_DETAIL_REVALIDATE_SECONDS = 15 * 60;
const RELATED_WORKS_LOG_INTERVAL_MS = 5 * 60 * 1000;
let lastRelatedWorksFailureLogAt = 0;
let suppressedRelatedWorksFailureCount = 0;

function logRelatedWorksFailure(workId: number, error: unknown) {
  const now = Date.now();
  if (now - lastRelatedWorksFailureLogAt < RELATED_WORKS_LOG_INTERVAL_MS) {
    suppressedRelatedWorksFailureCount += 1;
    return;
  }
  const suppressedCount = suppressedRelatedWorksFailureCount;
  lastRelatedWorksFailureLogAt = now;
  suppressedRelatedWorksFailureCount = 0;
  const row = error && typeof error === "object" ? error as { code?: unknown; message?: unknown } : {};
  console.warn("[work-detail] related works query failed; optional section omitted", {
    workId,
    code: typeof row.code === "string" ? row.code : "unknown",
    message: typeof row.message === "string" ? row.message : "unknown error",
    suppressedCount,
  });
}

const workDetailCacheTag = (workId: string | number) => `work-detail:${String(workId)}`;
const workDetailProductCacheTag = (productId: string) => `work-detail-product:${productId}`;

function getOfficialSampleEmbedUrl(work: WorkDetail): string | null {
  if (!work.product_id || !isOfficialSampleMovieUrl(work.sample_movie_url)) return null;

  const base = `https://www.dmm.co.jp/service/digitalapi/-/html5_player/=/cid=${encodeURIComponent(work.product_id)}/mtype=AhRVShI_/service=litevideo/mode=part/width=260/height=167`;
  return `${base}/affi_id=${encodeURIComponent(HAKKUTSU_SITE_DMM_AFFILIATE_ID)}/`;
}

const WORK_DETAIL_COLUMNS = [
  "id", "product_id", "title", "actress", "genre", "maker", "series",
  "score", "actress_score", "genre_score", "maker_score", "series_score",
  "actress_point", "genre_point", "maker_point", "series_point",
  "review_score", "review_count_score", "discount_score", "ranking_score",
  "new_release_score", "long_hit_point", "ranking", "price", "sale_price",
  "list_price", "discount_rate", "review_count", "review_average",
  "daily_rank", "weekly_rank", "monthly_rank",
  "release_date", "image_url", "affiliate_url", "stage", "is_on_sale", "sale_end_at",
  "duration", "lowest_price", "is_lowest_price", "is_bottom_price", "previous_realtime_rank", "realtime_rank",
  "sample_movie_url", "long_hit_rank", "url",
].join(",");

export const revalidate = false;

function isValidWorkId(id: string): boolean {
  return /^\d{1,10}$/.test(id);
}

export async function generateStaticParams() {
  return [];
}

// generateMetadata and the page render both need the same row. React cache
// deduplicates that lookup within a single server render.
const getWork = cache(
  async (id: string) =>
    unstable_cache(
      async () => {
        const { data, error } = await supabase
          .from("works")
          .select(WORK_DETAIL_COLUMNS)
          .eq("id", id)
          .neq("stage", "DISCONTINUED")
          .gte("price", WORK_INDEX_MIN_PRICE)
          .not("image_url", "is", null)
          .neq("image_url", "")
          .not("affiliate_url", "is", null)
          .neq("affiliate_url", "")
          .maybeSingle();

        if (error) {
          console.error("[work-detail] failed to load work", { id, error });
        }

        return data as WorkDetail | null;
      },
      ["work-detail-row-v4-duration-text-purchase-signals", id],
      { revalidate: WORK_DETAIL_REVALIDATE_SECONDS, tags: [workDetailCacheTag(id)] },
    )(),
);

const getWorkDetailData = cache(
  async (
    productId: string,
    defaultPriceSeries?: { displayName: string; period: string | null } | null,
  ) =>
    unstable_cache(
      async () => {
    const [sampleImages, priceHistory, workPrices] = await Promise.all([
      supabase
        .from("work_sample_images")
        .select("image_url, sort_order")
        .eq("product_id", productId)
        .order("sort_order"),
      supabase
        .from("price_history")
        .select("id,changed_at,display_name,type,period,price_kind,normal_price,sale_price")
        .eq("product_id", productId)
        .order("changed_at", { ascending: false })
        .limit(100),
      supabase
        .from("work_prices")
        .select("display_name,type,period,price_kind,normal_price,sale_price")
        .eq("product_id", productId)
        .order("display_name"),
    ]);

    let combinedPriceHistory = priceHistory.data ?? [];
    if (
      defaultPriceSeries &&
      !combinedPriceHistory.some(
        (item) =>
          item.display_name.replace(/\s+/g, "").trim() === defaultPriceSeries.displayName &&
          (item.period ?? null) === defaultPriceSeries.period,
      )
    ) {
      let selectedSeriesQuery = supabase
        .from("price_history")
        .select("id,changed_at,display_name,type,period,price_kind,normal_price,sale_price")
        .eq("product_id", productId)
        .eq("display_name", defaultPriceSeries.displayName)
        .order("changed_at", { ascending: false })
        .limit(100);
      selectedSeriesQuery = defaultPriceSeries.period == null
        ? selectedSeriesQuery.is("period", null)
        : selectedSeriesQuery.eq("period", defaultPriceSeries.period);
      const selectedSeries = await selectedSeriesQuery;
      if (selectedSeries.error) {
        console.error("[work-detail] failed to load pinned price series", {
          productId,
          error: selectedSeries.error,
        });
      } else {
        const rowsById = new Map(
          [...combinedPriceHistory, ...(selectedSeries.data ?? [])].map((item) => [item.id, item]),
        );
        combinedPriceHistory = [...rowsById.values()].sort(
          (a, b) => Date.parse(b.changed_at) - Date.parse(a.changed_at),
        );
      }
    }

    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const recentHistoryRows: typeof combinedPriceHistory = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await supabase
        .from("price_history")
        .select("id,changed_at,display_name,type,period,price_kind,normal_price,sale_price")
        .eq("product_id", productId)
        .gte("changed_at", ninetyDaysAgo)
        .order("changed_at", { ascending: false })
        .range(offset, offset + 999);
      if (page.error) {
        console.error("[work-detail] failed to load recent price history", { productId, error: page.error });
        break;
      }
      recentHistoryRows.push(...(page.data ?? []));
      if ((page.data ?? []).length < 1000) break;
    }
    combinedPriceHistory = [...new Map([...combinedPriceHistory, ...recentHistoryRows].map((item) => [item.id, item])).values()];

    return {
      sampleImages: sampleImages.data ?? [],
      priceHistory: combinedPriceHistory,
      workPrices: workPrices.data ?? [],
    };
      },
      ["work-detail-data-v7-recent-90-day-series", productId, defaultPriceSeries?.displayName ?? "", defaultPriceSeries?.period ?? "__null"],
      { revalidate: WORK_DETAIL_REVALIDATE_SECONDS, tags: [workDetailProductCacheTag(productId)] },
    )(),
);

const getRelatedWorks = cache(
  async (
    workId: number,
    mainActress: string,
    mainSeries: string,
    mainGenre: string,
    mainMaker: string,
  ) =>
    unstable_cache(
      async () => {
    if (!mainSeries && !mainActress && !mainGenre && !mainMaker) return [];

    const { data, error } = await supabaseAdmin.rpc("get_work_related_candidates", {
      p_work_id: workId,
      p_actress: mainActress || null,
      p_series: mainSeries || null,
      p_genre: mainGenre || null,
      p_maker: mainMaker || null,
    });
    if (error) {
      logRelatedWorksFailure(workId, error);
      return [];
    }

    const results = (data ?? []) as Array<{ work: Work; weight: number }>;
    const candidates = new Map<number, { work: Work; relevance: number }>();
    for (const result of results) {
      const current = candidates.get(result.work.id);
      const relevance =
        (current?.relevance ?? 0) +
        result.weight +
        Math.max(0, result.work.score ?? 0) * 0.35 +
        Math.max(0, result.work.review_average ?? 0) * 2 +
        (result.work.sale_price > 0 ? 6 : 0);
      candidates.set(result.work.id, { work: result.work, relevance });
    }

    return [...candidates.values()]
      .sort((a, b) => b.relevance - a.relevance)
      .slice(0, 12)
      .map((candidate) => candidate.work) as unknown as Work[];
      },
      ["work-detail-related-works", String(workId), mainActress, mainSeries, mainGenre, mainMaker],
      { revalidate: WORK_DETAIL_REVALIDATE_SECONDS, tags: [workDetailCacheTag(workId)] },
    )(),
);

export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> }
): Promise<Metadata> {

  const { id } = await params;

  if (!isValidWorkId(id)) {
    return pageMetadata({
      title: "作品情報 | 発掘LAB",
      description: "指定された作品は見つかりませんでした。",
      canonical: `/works/${encodeURIComponent(id)}`,
      robots: { index: false, follow: false },
    });
  }

  const cachedWork = await getWork(id);
  const work = cachedWork ? normalizeAffiliateUrlsForSite(cachedWork) : null;

  if (!work) {
    return pageMetadata({
      title: "作品情報 | 発掘LAB",
      description: "指定された作品は見つかりませんでした。",
      canonical: `/works/${encodeURIComponent(id)}`,
      robots: { index: false, follow: false },
    });
  }

  const title = `${work.title}｜FANZA価格・過去最安値・買い時 | 発掘LAB`;
  const description = buildWorkMetaDescription(work);
  const defaultPriceSeries = getSeoPilotDefaultPriceSeries(work.id);
  const workDetailData = defaultPriceSeries
    ? await getWorkDetailData(work.product_id, defaultPriceSeries)
    : null;
  const hasPilotPriceSeries = Boolean(
    defaultPriceSeries &&
    workDetailData?.priceHistory.some(
      (item) =>
        item.display_name.replace(/\s+/g, "").trim() === defaultPriceSeries.displayName &&
        (item.period ?? null) === defaultPriceSeries.period,
    ),
  );
  const encodedId = encodeURIComponent(id);
  const socialImage = work.image_url || `${SITE_URL}/ogp-20261028.png`;
  const metadata = pageMetadata({
    title,
    description,
    canonical: `/works/${encodedId}`,
    robots: isWorkIndexable(work) && (!defaultPriceSeries || hasPilotPriceSeries)
      ? undefined
      : { index: false, follow: true },
  });

  return {
    ...metadata,
    openGraph: {
      ...metadata.openGraph,
      type: "article",
      images: [
        {
          url: socialImage,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      ...metadata.twitter,
      card: "summary_large_image",
      images: [socialImage],
    },
  };
}

export default async function WorkDetailPage(
  {
    params,
  }: {
    params: Promise<{ id: string }>;
  }
) {
  const { id } = await params;

  if (!isValidWorkId(id)) notFound();

  const cachedWork = await getWork(id);
  const work = cachedWork ? normalizeAffiliateUrlsForSite(cachedWork) : null;

  if (!work) notFound();

  const defaultPriceSeries = getSeoPilotDefaultPriceSeries(work.id);
  const { sampleImages, priceHistory, workPrices } =
    await getWorkDetailData(work.product_id, defaultPriceSeries);
  const latestOffers = new Map<string, (typeof priceHistory)[number]>();
  for (const offer of priceHistory ?? []) {
    const key = `${offer.display_name ?? offer.type ?? ""}\u0000${offer.period ?? ""}`;
    if (!latestOffers.has(key)) latestOffers.set(key, offer);
  }
  // Current offers are authoritative. History can contain plans that ended,
  // so deriving the purchase list from it can resurrect stale price options.
  const currentOffers = workPrices?.length
    ? workPrices
    : [...latestOffers.values()];

  const splitEntities = (value: string | null) => value?.split(/\s*\/\s*|\s*／\s*|\s*,\s*|\s*、\s*/).filter(Boolean) ?? [];
  const actresses = splitEntities(work.actress);
  const genres = splitEntities(work.genre);
  const makers = splitEntities(work.maker);
  const series = splitEntities(work.series);
  const saleActive = !work.sale_end_at || Date.parse(work.sale_end_at) > currentTimeMs();
  const hasSaleEvidence =
    saleActive &&
    (work.is_on_sale || (work.sale_price != null && work.sale_price > 0) || (work.discount_rate != null && work.discount_rate > 0));
  const representativePrice = hasSaleEvidence && work.sale_price > 0 ? work.sale_price : work.price;
  const currentPrice = currentOffers.find((offer) =>
    (offer.sale_price ?? offer.normal_price ?? 0) === representativePrice
  ) ?? {
    display_name: "代表価格",
    type: null,
    period: null,
    normal_price: work.price,
    sale_price: hasSaleEvidence ? work.sale_price || null : null,
  };
  const mobileDisplayPrice =
    hasSaleEvidence && currentPrice.sale_price && currentPrice.sale_price > 0
      ? currentPrice.sale_price
      : currentPrice.normal_price;
  const mobileDisplayDiscountRate =
    hasSaleEvidence &&
    currentPrice.sale_price &&
    currentPrice.normal_price &&
    mobileDisplayPrice &&
    currentPrice.normal_price > mobileDisplayPrice
      ? Math.round((1 - mobileDisplayPrice / currentPrice.normal_price) * 100)
      : hasSaleEvidence ? work.discount_rate : 0;
  const mainActress = actresses[0] ?? "";
  const mainGenre = genres[0] ?? "";
  const mainMaker = makers[0] ?? "";
  const mainSeries = series[0] ?? "";
  const relatedWorksRaw = await getRelatedWorks(
    work.id,
    mainActress,
    mainSeries,
    mainGenre,
    mainMaker,
  );
  const relatedWorks = normalizeAffiliateUrlsForSite(relatedWorksRaw ?? []);
  const relatedInsights = await buildInsightsForWorks(relatedWorks as unknown as HomePriceInsightWork[], new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(), { requireBuyTimingSignal: false }).catch((error: unknown) => {
    console.warn("[work-detail] related price histories unavailable", error); return [];
  });
  const relatedInsightsByWorkId = new Map(relatedInsights.map((insight) => [insight.id, insight]));

  const purchaseAlternatives = (relatedWorks ?? []).filter((candidate) => {
    const saleEnd = parseDatabaseDate(candidate.sale_end_at)?.getTime();
    const saleExpired = candidate.sale_price > 0 &&
      Boolean(candidate.sale_end_at) &&
      (saleEnd == null || saleEnd <= currentTimeMs());
    const price = !saleExpired && candidate.sale_price > 0 && candidate.sale_price < candidate.price
      ? candidate.sale_price
      : candidate.price;
    return Boolean(
      mobileDisplayPrice &&
      price > 0 &&
      price < mobileDisplayPrice &&
      candidate.review_count >= 10 &&
      candidate.review_average > 0,
    );
  }).slice(0, 3);
  const purchaseAlternativeIds = new Set(purchaseAlternatives.map((candidate) => candidate.id));

  return (
  <>
  <Header />
  <main className="min-h-screen bg-gray-100 py-8 pb-24 md:pb-8">
    <WorkPageViewTracker
      workId={work.id}
      price={mobileDisplayPrice ?? null}
      discountRate={mobileDisplayDiscountRate ?? null}
      discoveryScore={null}
      ranking={typeof work.ranking === "number" ? work.ranking : null}
    />
    <div className="mx-auto max-w-[1500px] px-4 sm:px-6">

      <Breadcrumb
        variant="compact"
        items={[
          { label: "ホーム", href: "/" },
          ...(mainMaker ? [{ label: mainMaker, href: `/maker/${encodeURIComponent(mainMaker)}` }] : []),
          { label: work.title },
        ]}
      />

      <BreadcrumbJsonLd
        items={[
          { name: "TOP", url: "/" },
          { name: work.title, url: `/works/${work.id}` },
        ]}
      />

      <ProductJsonLd work={work} />

      {/* Hero */}
      <WorkDetailPurchaseProvider initialPrice={mobileDisplayPrice ?? null}>
      <section className="mt-0 p-0 sm:p-8">
<WorkDetailHero
  key={work.id}
  work={work}
  sampleImages={sampleImages ?? []}
  sampleMovieUrl={work.sample_movie_url}
  officialSampleEmbedUrl={getOfficialSampleEmbedUrl(work)}
  priceHistory={priceHistory ?? []}
  defaultPriceSeries={defaultPriceSeries}
  displayPrice={mobileDisplayPrice ?? null}
  regularPrice={currentPrice.normal_price ?? work.price ?? null}
  discountRate={mobileDisplayDiscountRate}
/>
      </section>
      <IntegratedActressLinks actressNames={(work.actress ?? "").split(/[,、/|・]+/).map((name) => name.trim()).filter(Boolean)} />

      {purchaseAlternatives.length > 0 && (
        <section className="mt-8" aria-labelledby="purchase-alternatives-title">
          <div className="mb-4">
            <h2 id="purchase-alternatives-title" className="text-xl font-black text-zinc-900">価格を抑えて選びたい方へ</h2>
            <p className="mt-1 text-sm text-slate-600">表示中の作品より価格が低く、レビューが10件以上ある関連作品です。</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-3">
            {purchaseAlternatives.map((candidate) => (
              <FanzaStyleWorkCard
                key={`purchase-alternative-${candidate.id}`}
                work={candidate}
                sourcePage="direct"
                showChart={false}
              />
            ))}
          </div>
        </section>
      )}

      {work.affiliate_url && <WorkDetailPurchaseCta workId={work.id} href={work.affiliate_url} />}

      <RelatedWorks works={relatedWorks.filter((candidate) => !purchaseAlternativeIds.has(candidate.id))} insightsByWorkId={relatedInsightsByWorkId} />
      </WorkDetailPurchaseProvider>

    </div>
  </main>
  <MobilePurchaseBar
    work={work}
    displayPrice={mobileDisplayPrice}
    displayDiscountRate={mobileDisplayDiscountRate}
  />
  </>
);
}
