import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import FanzaStyleWorkCard from "@/components/catalog/FanzaStyleWorkCard";
import Header from "@/components/layout/Header";
import { getSaleValueComparisons } from "@/lib/getSaleValueComparisons";
import { compareSaleValue, compareSaleValueRank, type SaleValueComparison } from "@/lib/saleValuePriceSeries";
import { getSaleValueCampaign, saleValueCampaigns } from "@/lib/saleValueCampaigns";
import { normalizeAffiliateUrlsForSite } from "@/lib/dmm/siteAffiliateUrl";
import { pageMetadata } from "@/lib/seo";
import { parseDatabaseDate } from "@/lib/dateTime";
import { supabase } from "@/lib/supabase";
import type { Work } from "@/types/work";
import { formatCompactSaleValuePeriod, getSaleValueTiming } from "@/lib/saleValueTiming";
import CampaignStatus from "./CampaignStatus";

export const revalidate = 900;

const PAGE_SIZE = 24;
const RANKING_EXPLANATION = "現在価格と同じ販売形式・視聴期間の過去90日間の記録最安値を比較し、乖離率（現在価格 − 記録最安値）÷ 記録最安値が小さい順に並べます。比較できる履歴がない作品は最後に表示します。価格は取得時点の記録です。";
const CAMPAIGN_COLUMNS = "id,product_id,title,image_url,actress,genre,maker,series,price,sale_price,list_price,discount_rate,score,review_average,review_count,sale_end_at,sample_movie_url,is_bottom_price,ranking,realtime_rank,affiliate_url,updated_at";

type CampaignWork = Pick<Work, "id" | "product_id" | "title" | "image_url" | "actress" | "genre" | "maker" | "series" | "price" | "sale_price" | "list_price" | "discount_rate" | "score" | "review_average" | "review_count" | "sale_end_at" | "sample_movie_url" | "is_bottom_price" | "ranking" | "realtime_rank" | "affiliate_url"> & { updated_at: string | null };

function parsePage(value?: string) {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

async function fetchCampaignWorks(campaign: NonNullable<ReturnType<typeof getSaleValueCampaign>>, ended: boolean, now: number) {
  const rows: CampaignWork[] = [];
  if (campaign.selectionMode === "current-active-sales") {
    const { data, error } = await supabase
      .from("works")
      .select(CAMPAIGN_COLUMNS)
      .eq("is_on_sale", true)
      .gt("sale_end_at", new Date(now).toISOString().replace(/Z$/, ""))
      .not("sale_price", "is", null)
      .gt("sale_price", 0)
      .not("image_url", "is", null)
      .neq("image_url", "")
      .not("affiliate_url", "is", null)
      .neq("affiliate_url", "")
      .order("discount_rate", { ascending: false, nullsFirst: false })
      .order("id", { ascending: true })
      .limit(300);
    if (error) throw new Error("Failed to load prelaunch sale works.");
    return ((data ?? []) as unknown as CampaignWork[]).filter((work) =>
      work.price > 0 && work.sale_price != null && work.sale_price > 0 && work.sale_price < work.price &&
      Boolean(work.image_url && work.affiliate_url),
    );
  }

  if (campaign.selectionMode === "discount-rate-wave") {
    if (campaign.endsAt == null) return rows;
    const pageSize = 500;
    let offset = 0;
    let targetCount: number | null = null;
    while (targetCount == null || offset < targetCount) {
      const { data, count, error } = await supabase
        .from("works")
        .select(CAMPAIGN_COLUMNS, { count: "exact" })
        .eq("is_on_sale", true)
        .eq("discount_rate", 50)
        .gt("sale_end_at", campaign.startsAt)
        .lte("sale_end_at", campaign.endsAt)
        .not("sale_price", "is", null)
        .gt("sale_price", 0)
        .not("image_url", "is", null)
        .neq("image_url", "")
        .not("affiliate_url", "is", null)
        .neq("affiliate_url", "")
        .order("id", { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error("Failed to load year-end 50% campaign works.");
      targetCount = count ?? rows.length;
      const batch = (data ?? []) as unknown as CampaignWork[];
      rows.push(...batch);
      if (!batch.length || batch.length < pageSize) break;
      offset += pageSize;
    }
    return rows.filter((work) =>
      work.price > 0 && work.sale_price != null && work.sale_price > 0 && work.sale_price < work.price &&
      Boolean(work.image_url && work.affiliate_url),
    );
  }

  if (campaign.salePrice == null || campaign.saleEndAtStored == null) return rows;
  const pageSize = 500;
  let offset = 0;
  let targetCount: number | null = null;
  while (targetCount == null || offset < targetCount) {
    let query = supabase
      .from("works")
      .select(CAMPAIGN_COLUMNS, { count: "exact" });
    // Archived campaigns with known membership must survive the normal price refresh.
    if (!(ended && campaign.productIds?.length)) {
      query = query.eq("is_on_sale", true)
        .eq("sale_price", campaign.salePrice)
        .eq("sale_end_at", campaign.saleEndAtStored)
        .gt("price", campaign.salePrice);
    }
    if (campaign.productIds?.length) {
      query = query.in("product_id", campaign.productIds);
    }
    const { data, count, error } = await query
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error("Failed to load sale campaign works.");
    targetCount = count ?? rows.length;
    const batch = (data ?? []) as unknown as CampaignWork[];
    rows.push(...batch);
    if (!batch.length || batch.length < pageSize) break;
    offset += pageSize;
  }
  return rows;
}

export function generateStaticParams() {
  return saleValueCampaigns.map((campaign) => ({ slug: campaign.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const campaign = getSaleValueCampaign(slug);
  if (!campaign) return {};
  const title = campaign.name.endsWith("｜記録最安値順")
    ? `${campaign.name} | 発掘LAB`
    : `${campaign.name}｜記録最安値順 | 発掘LAB`;
  return pageMetadata({ title, description: campaign.description, canonical: `/sale/value/${campaign.slug}` });
}

export default async function SaleValuePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const campaign = getSaleValueCampaign(slug);
  if (!campaign) notFound();
  const page = parsePage(query.page);
  // eslint-disable-next-line react-hooks/purity -- one server timestamp keeps active prices and the history window consistent.
  const now = Date.now();
  const status = campaign.selectionMode === "current-active-sales"
    ? "prelaunch"
    : campaign.endsAt
      ? getSaleValueTiming(campaign.startsAt, campaign.endsAt, now).status
      : "active";
  const allWorks = normalizeAffiliateUrlsForSite(await fetchCampaignWorks(campaign, status === "ended", now));
  let comparisons = new Map<number, SaleValueComparison>();
  try {
    // Compute from the whole campaign before ranking or paginating.
    comparisons = await getSaleValueComparisons(allWorks, now);
  } catch (error) {
    console.warn("[sale-value] comparable price histories are temporarily unavailable", error);
  }
  const rankedWorks = allWorks
    .map((work) => ({ work, value: comparisons.get(work.id) ?? compareSaleValue(work, [], [], now) }))
    .sort(compareSaleValueRank);
  const pageCount = Math.max(1, Math.ceil(rankedWorks.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageWorks = rankedWorks.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const lastUpdated = allWorks.reduce<string | null>((latest, work) => work.updated_at && (!latest || work.updated_at > latest) ? work.updated_at : latest, null);
  const priceDate = lastUpdated
    ? new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric" }).format(parseDatabaseDate(lastUpdated) ?? new Date(lastUpdated))
    : "取得日時不明";
  const pageHref = (target: number) => target <= 1 ? `/sale/value/${slug}` : `/sale/value/${slug}?page=${target}`;
  const periodLabel = campaign.selectionMode === "current-active-sales"
    ? `開催中セールから割引率上位 ${rankedWorks.length} 作品（${priceDate}時点）`
    : `${campaign.startsAtLabel}〜${campaign.endsAtLabel ?? "期間未確定"}`;

  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#f8fafc] text-slate-950">
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-[1500px] px-4 py-2 sm:px-6 sm:py-12 lg:px-8">
            <Link href="/sale" className="text-xs font-bold text-slate-500 hover:text-pink-600">開催中のFANZAセールを見る</Link>
            <p className="mt-5 hidden text-xs font-black tracking-widest text-pink-600 sm:block">RECORDED LOW PRICE CHECK</p>
            <h1 className="mt-1.5 text-2xl font-black sm:mt-2 sm:text-5xl">{campaign.name}</h1>
            {campaign.selectionMode === "discount-rate-wave" && (
              <p className="mt-2 text-sm font-black text-rose-700">第4弾開催中：{campaign.endsAtLabel}</p>
            )}
            {campaign.selectionMode === "current-active-sales" ? (
              <p className="mt-2 text-xs font-bold text-slate-600">開催中のセール作品を掲載しています</p>
            ) : campaign.endsAt ? (
              <CampaignStatus key={campaign.slug} startsAt={campaign.startsAt} endsAt={campaign.endsAt} initialNow={now} />
            ) : null}
            <p className="mt-3 hidden max-w-3xl text-sm leading-7 text-slate-600 sm:block">定価からの割引率だけではなく、発掘LABの記録上の最安値と比べて、現在どれだけ近い価格かを確認できます。</p>
            <dl className="mt-2 grid grid-cols-[1.2fr_.8fr_1fr] divide-x divide-slate-200 rounded-lg border border-slate-200 bg-slate-50 text-[11px] leading-tight sm:hidden">
              <div className="min-w-0 px-2 py-2">
                <dt className="font-bold text-slate-500">セール期間</dt>
                <dd className="mt-1 font-black" title={periodLabel}>{campaign.endsAtLabel ? campaign.endsAtLabel.replace(/^2026年/, "").replace("（日本時間）", "") + "まで" : campaign.endsAt ? formatCompactSaleValuePeriod(campaign.startsAt, campaign.endsAt) : "期間未確定"}</dd>
              </div>
              <div className="min-w-0 px-2 py-2">
                <dt className="font-bold text-slate-500">対象件数</dt>
                <dd className="mt-1 font-black">{rankedWorks.length.toLocaleString("ja-JP")}作品</dd>
              </div>
              <div className="min-w-0 px-2 py-2">
                <dt className="font-bold text-slate-500">価格取得日</dt>
                <dd className="mt-1 font-black">{priceDate}</dd>
              </div>
            </dl>
            <dl className="mt-6 hidden gap-3 text-sm sm:grid sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><dt className="text-xs font-bold text-slate-500">掲載内容</dt><dd className="mt-1 font-black">{periodLabel}</dd></div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><dt className="text-xs font-bold text-slate-500">対象件数</dt><dd className="mt-1 font-black">{rankedWorks.length.toLocaleString("ja-JP")}作品</dd></div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><dt className="text-xs font-bold text-slate-500">価格取得日</dt><dd className="mt-1 font-black">{priceDate}</dd></div>
            </dl>
          </div>
        </section>
        <section className="mx-auto max-w-[1500px] px-4 py-1.5 sm:px-6 sm:py-7 lg:px-8">
          <div className="mb-5 hidden rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm leading-6 text-emerald-950 sm:block">
            <p className="font-black">並び順の根拠</p>
            <p className="mt-1">{RANKING_EXPLANATION}</p>
          </div>
          {pageWorks.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {pageWorks.map(({ work, value }, index) => (
                <FanzaStyleWorkCard key={work.id} work={work as unknown as Work} sourcePage="sale" itemListName={`sale-value-${campaign.slug}`} rank={(safePage - 1) * PAGE_SIZE + index + 1} valueComparison={value} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><p className="font-black">対象作品の価格データを確認できませんでした</p><p className="mt-2 text-sm text-slate-500">セールの登録条件と価格更新状況を確認してください。</p></div>
          )}
          <details className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm leading-6 text-emerald-950 sm:hidden">
            <summary className="cursor-pointer font-black">並び順の根拠</summary>
            <p className="mt-2">{RANKING_EXPLANATION}</p>
          </details>
          {pageCount > 1 && <nav aria-label="セールのお得度順ページ送り" className="mt-8 flex items-center justify-center gap-4 text-sm font-bold">
            {safePage > 1 ? <Link href={pageHref(safePage - 1)} className="rounded-full border border-slate-200 bg-white px-4 py-2">前へ</Link> : <span />}
            <span>{safePage} / {pageCount}</span>
            {safePage < pageCount ? <Link href={pageHref(safePage + 1)} className="rounded-full border border-slate-200 bg-white px-4 py-2">次へ</Link> : <span />}
          </nav>}
        </section>
      </main>
    </>
  );
}
