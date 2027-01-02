import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { Search, Sparkles } from "lucide-react";
import Header from "@/components/layout/Header";
import { supabase } from "@/lib/supabase";
import type { Work } from "@/types/work";
import FanzaStyleWorkCard from "@/components/catalog/FanzaStyleWorkCard";
import { buildInsightsForWorks, type HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getFanzaAmateurActressIndex } from "@/lib/dmm/fanzaAmateurCatalog";
import { getEntityIndexSummaries, isEntityIndexable } from "@/lib/catalog/entityIndexSummaries";
import { getAmateurActressProfileHrefs } from "@/lib/catalog/integratedActresses";
import { readSearchPage } from "@/lib/catalog/searchRange";

export const metadata: Metadata = pageMetadata({ title: "作品検索 | 発掘LAB", description: "作品名、品番、女優、メーカー、シリーズ、ジャンルからFANZA作品を検索できます。", canonical: "/search", robots: { index: false, follow: true } });

const SEARCH_COLUMNS = ["title", "product_id", "actress", "maker", "series", "genre"] as const;
const MAX_QUERY_LENGTH = 100;
const PAGE_SIZE = 24;

function normalizeQuery(value: string | undefined) {
  return (value ?? "").trim().slice(0, MAX_QUERY_LENGTH);
}

function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function quoteFilterValue(value: string) {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

type SearchParams = { q?: string; genres?: string; sort?: string; releaseFrom?: string; releaseTo?: string; dateStart?: string; dateEnd?: string; minPrice?: string; maxPrice?: string; sale?: string; sample?: string; page?: string };

async function searchWorks(query: string, params: SearchParams) {
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const buildQuery = (exact: boolean) => {
    let worksQuery = supabase
      .from("works")
      .select("id,product_id,title,image_url,score,price,sale_price,list_price,discount_rate,actress,maker,series,genre,sample_movie_url,review_average,review_count,sale_end_at,affiliate_url", exact ? { count: "exact" } : {});

    if (query) {
      const productIdQuery = query.replace(/[-－\s]/g, "");
      const filter = SEARCH_COLUMNS
        .filter((column) => column !== "product_id" || productIdQuery.length > 0)
        .map((column) => {
          const value = column === "product_id" ? productIdQuery : query;
          const pattern = `%${escapeLikePattern(value)}%`;
          return `${column}.ilike.${quoteFilterValue(pattern)}`;
        })
        .join(",");
      worksQuery = worksQuery.or(filter);
    }

    const genres = (params.genres ?? "").split(",").map((genre) => genre.trim()).filter(Boolean).slice(0, 20);
    if (genres.length) worksQuery = worksQuery.or(genres.map((genre) => `genre.ilike.${quoteFilterValue(`%${escapeLikePattern(genre)}%`)}`).join(","));
    const releaseFrom = params.releaseFrom ?? params.dateStart;
    const releaseTo = params.releaseTo ?? params.dateEnd;
    if (releaseFrom) worksQuery = worksQuery.gte("release_date", releaseFrom);
    if (releaseTo) worksQuery = worksQuery.lte("release_date", releaseTo);
    const minPrice = Number(params.minPrice) >= 0 && params.minPrice !== "" ? Number(params.minPrice) : null;
    const maxPrice = Number(params.maxPrice) > 0 ? Number(params.maxPrice) : null;
    if (minPrice !== null || maxPrice) {
      const salePrice = ["sale_price.gt.0", minPrice !== null ? `sale_price.gte.${minPrice}` : null, maxPrice ? `sale_price.lte.${maxPrice}` : null].filter(Boolean).join(",");
      const regularPrice = ["sale_price.eq.0", minPrice !== null ? `price.gte.${minPrice}` : null, maxPrice ? `price.lte.${maxPrice}` : null].filter(Boolean).join(",");
      worksQuery = worksQuery.or(`and(${salePrice}),and(${regularPrice})`);
    }
    if (params.sale === "1") worksQuery = worksQuery.gt("sale_price", 0);
    if (params.sample === "1") worksQuery = worksQuery.not("sample_movie_url", "is", null).neq("sample_movie_url", "");
    const sort = params.sort === "date_desc" ? "release-desc" : params.sort === "date_asc" ? "release-asc" : params.sort;
    if (sort === "price") worksQuery = worksQuery.order("sale_price", { ascending: true, nullsFirst: false }).order("price", { ascending: true });
    else if (sort === "review") worksQuery = worksQuery.order("review_average", { ascending: false }).order("review_count", { ascending: false });
    else if (sort === "release-asc") worksQuery = worksQuery.order("release_date", { ascending: true, nullsFirst: false });
    else if (sort === "release-desc") worksQuery = worksQuery.order("release_date", { ascending: false, nullsFirst: false });
    else worksQuery = worksQuery.order("score", { ascending: false, nullsFirst: false });

    return worksQuery;
  };
  const offset = (page - 1) * PAGE_SIZE;
  const read = async (exact: boolean) => {
    const started = Date.now();
    const response = await buildQuery(exact).range(offset, offset + PAGE_SIZE - (exact ? 1 : 0));
    if (response.error) console.warn("[search] works query failed", {
      phase: exact ? "exact" : "rows-only", page, code: response.error.code, status: response.status, elapsedMs: Date.now() - started,
    });
    return response;
  };
  const result = await readSearchPage(() => read(true), () => read(false), offset, PAGE_SIZE);
  return { works: result.rows as unknown as Work[], totalCount: result.total, hasNext: result.hasNext, page, error: result.error };
}

async function getDiscoveryWorks() {
  const response = await supabase
    .from("works")
    .select("id,product_id,title,image_url,score,price,sale_price,list_price,discount_rate,actress,maker,series,genre,sample_movie_url,review_average,review_count,sale_end_at,affiliate_url")
    .order("score", { ascending: false, nullsFirst: false })
    .limit(8);

  return (response.data ?? []) as unknown as Work[];
}

async function getSearchPriceInsights(works: Work[]) {
  if (!works.length) return [] as HomePriceInsightWork[];
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  try {
    return await Promise.race([
      buildInsightsForWorks(works as unknown as HomePriceInsightWork[], since, { requireBuyTimingSignal: false }),
      new Promise<HomePriceInsightWork[]>((resolve) => setTimeout(() => resolve([]), 10_000)),
    ]);
  } catch {
    return [] as HomePriceInsightWork[];
  }
}

async function searchAmateurWorks(query: string) {
  const safeQuery = query.trim().slice(0, MAX_QUERY_LENGTH);
  if (!safeQuery) return [];
  const productIdQuery = safeQuery.replace(/[-－\s]/g, "");
  const safeFilterValue = (value: string) => value.replace(/[\\%_]/g, "").replace(/[(),]/g, " ");
  const titlePattern = safeFilterValue(safeQuery);
  const productPattern = safeFilterValue(productIdQuery);
  const rawProductPattern = safeFilterValue(safeQuery);
  const terms = [`title.ilike.%${titlePattern}%`, ...(productPattern ? [`product_id.ilike.%${productPattern}%`] : []), ...(rawProductPattern !== productPattern ? [`product_id.ilike.%${rawProductPattern}%`] : [])];
  const { data, error } = await supabaseAdmin
    .from("fanza_amateur_works")
    .select("content_id,product_id,title")
    .or(terms.join(","))
    .order("api_date", { ascending: false, nullsFirst: false })
    .limit(8);
  if (error) throw error;
  return data ?? [];
}

function normalizeActressText(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase("ja")
    .replace(/[ァ-ヶ]/g, (character) => String.fromCharCode(character.charCodeAt(0) - 0x60))
    .replace(/\s+/g, "");
}

async function searchRegularActresses(query: string) {
  const safeQuery = query.trim().slice(0, MAX_QUERY_LENGTH);
  if (!safeQuery) return [];
  const kana = normalizeActressText(safeQuery).replace(/[ぁ-ゖ]/g, (character) => String.fromCharCode(character.charCodeAt(0) + 0x60));
  const safeFilterValue = (value: string) => value.replace(/[\\%_]/g, "").replace(/[(),]/g, " ");
  const pattern = `%${safeFilterValue(safeQuery)}%`;
  const kanaPattern = `%${safeFilterValue(kana)}%`;
  const { data, error } = await supabase
    .from("actress_profiles")
    .select("dmm_actress_id,name,ruby")
    .or(`name.ilike.${pattern},ruby.ilike.${pattern},ruby.ilike.${kanaPattern}`)
    .limit(40);
  if (error) throw error;
  const summaries = await getEntityIndexSummaries("actress");
  const indexableNames = new Set(summaries.filter((summary) => isEntityIndexable("actress", summary)).map((summary) => summary.name));
  const seen = new Set<string>();
  return (data ?? []).filter((profile) => {
    if (!indexableNames.has(profile.name) || seen.has(profile.name)) return false;
    seen.add(profile.name);
    return true;
  }).slice(0, 8);
}

async function searchAmateurActresses(query: string) {
  if (!query.trim()) return [];
  const result = await getFanzaAmateurActressIndex({ query: query.trim().slice(0, MAX_QUERY_LENGTH), sort: "count-desc", page: 1 });
  return result.items.slice(0, 8);
}
async function captureSearchResult<T>(search: () => Promise<T[]>) {
  try {
    return { items: await search(), failed: false };
  } catch {
    return { items: [] as T[], failed: true };
  }
}

function splitValues(value: string | null) {
  return value?.split(" / ").map((item) => item.trim()).filter(Boolean) ?? [];
}

function buildSearchHref(params: SearchParams, page: number) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key !== "page" && value) query.set(key, value);
  }
  query.set("page", String(page));
  return `/search?${query.toString()}`;
}

function WorkCard({ work }: { work: Work }) {
  return <FanzaStyleWorkCard work={work} sourcePage="search" />;
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const query = normalizeQuery(params.q);
  const releaseFrom = params.releaseFrom ?? params.dateStart;
  const releaseTo = params.releaseTo ?? params.dateEnd;
  const hasSearchConditions = Boolean(query || params.genres || releaseFrom || releaseTo || params.minPrice || params.maxPrice || params.sale === "1" || params.sample === "1" || params.sort);
  const { works, totalCount, hasNext, page, error } = await searchWorks(query, params);
  const totalPages = totalCount === null ? null : Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const countLabel = totalCount === null ? "総件数未取得" : `${totalCount}件`;
  let amateurWorks: Awaited<ReturnType<typeof searchAmateurWorks>> = [];
  let regularActresses: Awaited<ReturnType<typeof searchRegularActresses>> = [];
  let amateurActresses: Awaited<ReturnType<typeof searchAmateurActresses>> = [];
  let crossSearchFailed = false;
  if (query) {
    const [amateurWorksResult, regularActressesResult, amateurActressesResult] = await Promise.all([
      captureSearchResult(() => searchAmateurWorks(query)),
      captureSearchResult(() => searchRegularActresses(query)),
      captureSearchResult(() => searchAmateurActresses(query)),
    ]);
    amateurWorks = amateurWorksResult.items;
    regularActresses = regularActressesResult.items;
    amateurActresses = amateurActressesResult.items;
    const amateurProfileHrefs = await getAmateurActressProfileHrefs(amateurActresses.map((actress: { name: string }) => actress.name)).catch(() => Object.fromEntries(amateurActresses.map((actress: { name: string }) => [actress.name, `/actress/amateur/${encodeURIComponent(actress.name)}`])));
    const linkedStandardNames = [...new Set(amateurActresses.flatMap((actress: { name: string }) => {
      const href = amateurProfileHrefs[actress.name];
      return href && href.startsWith("/actress/") && !href.startsWith("/actress/amateur/")
        ? [decodeURIComponent(href.slice("/actress/".length))]
        : [];
    }))];
    const regularNameSet = new Set(regularActresses.map((profile: { name: string }) => profile.name));
    regularActresses = [
      ...regularActresses,
      ...linkedStandardNames.filter((name) => !regularNameSet.has(name)).map((name) => ({ dmm_actress_id: `linked:${name}`, name, ruby: null })),
    ];
    amateurActresses = amateurActresses.filter((actress: { name: string }) => amateurProfileHrefs[actress.name]?.startsWith("/actress/amateur/"));
    crossSearchFailed = amateurWorksResult.failed || regularActressesResult.failed || amateurActressesResult.failed;
  }
  const hasCrossSearchResults = amateurWorks.length > 0 || regularActresses.length > 0 || amateurActresses.length > 0;
  const searchInsights = await getSearchPriceInsights(works);
  const searchInsightsById = new Map(searchInsights.map((work) => [work.id, work]));
  const discoveryWorks = !hasSearchConditions || (!error && works.length === 0 && !hasCrossSearchResults) ? await getDiscoveryWorks() : [];
  const suggestions = Array.from(
    new Set(
      discoveryWorks.flatMap((work) => [
        ...splitValues(work.actress).slice(0, 1),
        ...splitValues(work.genre).slice(0, 1),
        work.maker,
      ]).filter((value): value is string => Boolean(value)),
    ),
  ).slice(0, 8);

  return (
    <>
      <Header />
      <main className="min-h-screen overflow-x-hidden bg-[#f8fafc] text-slate-950">
        {hasSearchConditions ? (
          <section className="border-b border-slate-200 bg-white">
            <div className="mx-auto flex max-w-[1500px] flex-col gap-4 px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
              <div>
                <h1 className="mt-2 flex items-baseline gap-3 text-2xl font-black tracking-tight sm:text-3xl">検索結果 <span className="text-sm font-bold text-slate-500 sm:text-base">通常作品 {countLabel}</span></h1>
              </div>
              <form action="/search" className="flex items-center gap-3">
                <input type="hidden" name="q" value={query} />
                {params.genres && <input type="hidden" name="genres" value={params.genres} />}
                {releaseFrom && <input type="hidden" name="releaseFrom" value={releaseFrom} />}
                {releaseTo && <input type="hidden" name="releaseTo" value={releaseTo} />}
                {params.minPrice && <input type="hidden" name="minPrice" value={params.minPrice} />}
                {params.maxPrice && <input type="hidden" name="maxPrice" value={params.maxPrice} />}
                {params.sale === "1" && <input type="hidden" name="sale" value="1" />}
                {params.sample === "1" && <input type="hidden" name="sample" value="1" />}
                <label className="flex items-center gap-2 text-sm font-bold text-slate-600">並び順<select name="sort" defaultValue={params.sort ?? "score"} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800"><option value="score">人気順</option><option value="release-desc">発売日が新しい順</option><option value="release-asc">発売日が古い順</option><option value="price">価格が安い順</option><option value="review">レビュー評価順</option></select></label>
                <button type="submit" className="h-10 rounded-lg bg-slate-950 px-5 text-sm font-black text-white transition hover:bg-pink-600">適用</button>
              </form>
            </div>
          </section>
        ) : (
          <section className="border-b border-slate-200 bg-white">
            <div className="mx-auto max-w-[1500px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
              <Link href="/" className="text-xs font-bold text-slate-500 transition hover:text-pink-600">TOP <span className="mx-1">/</span> 検索</Link>
              <div className="mt-5 flex max-w-3xl items-start gap-4">
                <span className="shrink-0 rounded-2xl bg-pink-50 p-3 text-pink-600"><Search size={28} /></span>
                <div className="min-w-0"><p className="text-xs font-black tracking-[0.18em] text-pink-600">SEARCH</p><h1 className="mt-2 text-3xl font-black tracking-tight sm:text-5xl">作品を検索</h1><p className="mt-4 text-sm leading-7 text-slate-600 sm:text-base">作品名・品番を中心に、女優・メーカー・シリーズ・ジャンルから発掘できます。</p></div>
              </div>
              <form action="/search" className="mt-8 flex max-w-3xl flex-col gap-3 sm:flex-row">
                <label className="flex min-w-0 flex-1 items-center rounded-2xl border border-slate-300 bg-white px-4 shadow-sm focus-within:border-pink-400 focus-within:ring-4 focus-within:ring-pink-50"><Search size={19} className="shrink-0 text-slate-400" /><input type="search" name="q" maxLength={MAX_QUERY_LENGTH} aria-label="検索語" autoComplete="off" placeholder="作品名・品番・女優・メーカーなど" className="h-14 min-w-0 flex-1 bg-transparent pl-3 text-base outline-none placeholder:text-slate-400" /></label>
                <button type="submit" className="h-14 shrink-0 rounded-2xl bg-slate-950 px-8 text-sm font-black text-white shadow-sm transition hover:bg-pink-600">検索する</button>
              </form>
              {suggestions.length > 0 && <div className="mt-4 flex max-w-4xl flex-wrap items-center gap-2"><span className="text-xs font-black text-slate-500">人気の候補</span>{suggestions.map((suggestion) => <Link key={suggestion} href={`/search?q=${encodeURIComponent(suggestion)}`} className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-pink-300 hover:text-pink-600">{suggestion}</Link>)}</div>}
            </div>
          </section>
        )}

        <div className={`mx-auto max-w-[1500px] px-4 sm:px-6 lg:px-8 ${hasSearchConditions ? "py-6 lg:py-8" : "py-10 lg:py-14"}`}>
          {!hasSearchConditions ? (
            <><div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center sm:p-10"><Search className="mx-auto text-slate-300" size={40} /><p className="mt-4 font-black">検索語を入力してください</p><p className="mt-2 text-sm leading-6 text-slate-500">候補をクリックするか、特集・お得ページから条件を絞れます。</p><div className="mt-5 flex flex-wrap justify-center gap-2"><Link href="/features" className="rounded-full bg-indigo-50 px-4 py-2 text-sm font-black text-indigo-700">特集から探す</Link><Link href="/deals" className="rounded-full bg-pink-50 px-4 py-2 text-sm font-black text-pink-700">お得条件から探す</Link></div></div><section className="mt-10"><p className="text-xs font-black tracking-widest text-pink-600">DISCOVERY</p><h2 className="mt-1 text-2xl font-black">発掘LABのおすすめ順</h2><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{discoveryWorks.map((work) => <WorkCard key={work.id} work={work} />)}</div></section></>
          ) : error ? (
            <div className="rounded-3xl border border-rose-200 bg-white p-10 text-center"><p className="font-black">検索結果を読み込めませんでした</p><p className="mt-2 text-sm text-slate-500">時間をおいて、もう一度お試しください。</p></div>
          ) : works.length === 0 ? (
            <section aria-labelledby="regular-work-results">
              <h2 id="regular-work-results" className="text-xl font-black">通常作品 <span className="text-sm text-slate-500">{countLabel}</span></h2>
                {page > 1 && <Link href={buildSearchHref(params, page - 1)} className="mt-4 inline-block rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-black text-slate-700">前のページへ</Link>}
              {!hasCrossSearchResults && !crossSearchFailed && <div className="mt-4 rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center sm:p-14"><Sparkles className="mx-auto text-slate-300" size={40} /><p className="mt-4 break-all font-black">「{query}」に一致する検索結果はありませんでした</p><p className="mt-2 text-sm leading-6 text-slate-500">検索語を短くするか、上の候補をお試しください。</p></div>}
              {discoveryWorks.length > 0 && !hasCrossSearchResults && <div className="mt-10"><h3 className="text-2xl font-black">代わりに人気作品を見る</h3><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{discoveryWorks.map((work) => <WorkCard key={work.id} work={work} />)}</div></div>}
            </section>
          ) : (
            <>
              <h2 id="regular-work-results" className="mb-4 text-xl font-black">通常作品 <span className="text-sm text-slate-500">{countLabel}</span></h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{works.map((work) => <FanzaStyleWorkCard key={work.id} work={work} sourcePage="search" insight={searchInsightsById.get(work.id)} />)}</div>
              {(page > 1 || hasNext) && <nav aria-label="検索結果のページ" className="mt-10 flex items-center justify-center gap-3">
                {page > 1 ? <Link href={buildSearchHref(params, page - 1)} className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-black text-slate-700 transition hover:border-pink-300 hover:text-pink-600">前へ</Link> : <span className="rounded-xl border border-slate-200 bg-slate-100 px-5 py-3 text-sm font-black text-slate-400">前へ</span>}
                <span className="text-sm font-bold text-slate-500">{totalPages === null ? `${page}ページ` : `${page} / ${totalPages}`}</span>
                {hasNext ? <Link href={buildSearchHref(params, page + 1)} className="rounded-xl bg-slate-950 px-5 py-3 text-sm font-black text-white transition hover:bg-pink-600">次へ</Link> : <span className="rounded-xl bg-slate-200 px-5 py-3 text-sm font-black text-slate-400">次へ</span>}
              </nav>}
            </>
          )}
          {query && (
            <div className="mt-10 space-y-10">
              <section aria-labelledby="amateur-work-results">
                <h2 id="amateur-work-results" className="border-b border-slate-200 pb-3 text-xl font-black">素人作品 <span className="text-sm text-slate-500">{amateurWorks.length}件</span></h2>
                {amateurWorks.length ? <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{amateurWorks.map((item: { content_id: string; product_id: string | null; title: string }) => <li key={item.content_id} className="rounded-2xl border border-slate-200 bg-white p-4"><Link prefetch={false} href={`/amateur/${encodeURIComponent(item.content_id)}`} className="font-bold text-slate-900 hover:text-pink-600">{item.title}</Link>{item.product_id && <p className="mt-1 text-xs text-slate-500">{item.product_id}</p>}</li>)}</ul> : <p className="mt-4 text-sm text-slate-500">一致する素人作品はありません。</p>}
              </section>
              <section aria-labelledby="actress-results">
                <h2 id="actress-results" className="border-b border-slate-200 pb-3 text-xl font-black">女優</h2>
                <div className="mt-5 grid gap-8 md:grid-cols-2">
                  <div>
                    <h3 className="font-black text-slate-800">通常作品の女優 <span className="text-xs font-bold text-slate-500">{regularActresses.length}件</span></h3>
                    {regularActresses.length ? <ul className="mt-3 space-y-2">{regularActresses.map((profile: { dmm_actress_id: string; name: string; ruby: string | null }) => <li key={profile.dmm_actress_id}><Link href={`/actress/${encodeURIComponent(profile.name)}`} className="font-bold text-pink-700 hover:underline">{profile.name}</Link>{profile.ruby && <span className="ml-2 text-sm text-slate-500">{profile.ruby}</span>}</li>)}</ul> : <p className="mt-3 text-sm text-slate-500">一致する通常側女優プロフィールはありません。</p>}
                  </div>
                  <div>
                    <h3 className="font-black text-slate-800">素人作品の女優 <span className="text-xs font-bold text-slate-500">{amateurActresses.length}件</span></h3>
                    {amateurActresses.length ? <ul className="mt-3 space-y-2">{amateurActresses.map((actress: { name: string }) => <li key={actress.name}><Link href={`/actress/amateur/${encodeURIComponent(actress.name)}`} className="font-bold text-pink-700 hover:underline">{actress.name}</Link></li>)}</ul> : <p className="mt-3 text-sm text-slate-500">一致する素人側女優プロフィールはありません。</p>}
                  </div>
                </div>
              </section>
              {crossSearchFailed && <p role="status" className="text-xs text-amber-700">一部の検索区分を読み込めませんでした。通常作品の結果は表示しています。</p>}
            </div>
          )}
        </div>
      </main>
    </>
  );
}
