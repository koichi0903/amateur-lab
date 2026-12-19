import { supabase } from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import type { Work } from "@/types/work";
import { unstable_cache } from "next/cache";
import { normalizeDisplayName } from "@/lib/createChartData";
import { parseDatabaseDate } from "@/lib/dateTime";
import { getAiDiscoveries } from "@/lib/getAiDiscoveries";
import { sortByRevenuePotential } from "@/lib/revenueWeightedWorks";
import { NON_VR_GENRE_OR_FILTER, isNonVrWork } from "@/lib/vr";

const HOME_PRICE_REVALIDATE_SECONDS = 1800;
const HOME_PRICE_HISTORY_LIMIT = 2000;
const HOME_PRICE_WORK_PAGE_SIZE = 250;
const HOME_PRICE_HISTORY_BATCH_SIZE = 25;
const HOME_PRICE_HISTORY_PAGE_SIZE = 1000;
const HOME_PRICE_HISTORY_MAX_ROWS = 5_000;
const HOME_RECORD_LOW_SCAN_MAX_ROWS = 5_000;
const HOME_BUY_TIMING_LIMIT = 60;
const HOME_PRICE_DROP_CANDIDATE_LIMIT = 25;
const HOME_LOWEST_UPDATE_LIMIT = 5;

const HOME_PRICE_WORK_COLUMNS =
  "id,product_id,title,image_url,genre,price,sale_price,list_price,discount_rate,lowest_price,is_bottom_price,sale_end_at,ranking,realtime_rank,review_average,review_count,score,affiliate_url";

export type PriceHistoryRow = {
  product_id: string;
  changed_at: string;
  display_name: string;
  period: string | null;
  price_kind: "regular" | "sale" | null;
  normal_price: number | null;
  sale_price: number | null;
};

export type HomePriceInsightWork = Pick<
  Work,
  | "id"
  | "product_id"
  | "title"
  | "image_url"
  | "price"
  | "sale_price"
  | "list_price"
  | "discount_rate"
  | "lowest_price"
  | "is_bottom_price"
  | "sale_end_at"
  | "ranking"
  | "realtime_rank"
  | "review_average"
  | "review_count"
  | "score"
  | "affiliate_url"
> & {
  currentPrice: number;
  previousPrice: number | null;
  dropAmount: number;
  dropRate: number;
  low90Price: number;
  peak90Price: number;
  buyScore: number;
  badge: "急落" | "過去最安" | "90日安値" | "買い時" | "価格上昇";
  priceHistory: HomePricePoint[];
  priceWindowStartAt: string;
  priceWindowEndAt: string;
  seriesDisplayName?: string;
  seriesPeriod?: string | null;
};

export type HomePricePoint = {
  price: number;
  changedAt: string;
  priceKind: "regular" | "sale" | null;
  isCurrent?: boolean;
};

const effectivePrice = (row: PriceHistoryRow) =>
  row.sale_price && row.sale_price > 0
    ? row.sale_price
    : row.normal_price && row.normal_price > 0
      ? row.normal_price
      : null;

const currentWorkPrice = (work: Pick<Work, "price" | "sale_price" | "sale_end_at">) =>
  work.sale_price && work.sale_price > 0 && work.sale_end_at && (parseDatabaseDate(work.sale_end_at)?.getTime() ?? 0) > Date.now()
    ? work.sale_price
    : work.price;

const databaseDateTime = (value: string) => parseDatabaseDate(value)?.getTime() ?? Number.NaN;

type PriceObservation = {
  value: number;
  changed_at: string;
};

// Eligibility uses one displayed price per history timestamp. Whether that
// displayed price came from a sale or a regular price is irrelevant.
const allPriceObservations = (rows: PriceHistoryRow[]): PriceObservation[] =>
  rows.flatMap((row) => {
    const value = effectivePrice(row);
    return value && value > 0 ? [{ value, changed_at: row.changed_at }] : [];
  });

function buildPriceHistory(
  rows: Array<PriceHistoryRow & { value: number }>,
  currentPrice: number,
  windowStartAt: string,
  windowEndAt: string,
): HomePricePoint[] {
  const start = Date.parse(windowStartAt);
  const end = Date.parse(windowEndAt);
  const points: HomePricePoint[] = rows
    .filter((row) => {
      const changedAt = databaseDateTime(row.changed_at);
      return Number.isFinite(changedAt) && changedAt >= start && changedAt <= end;
    })
    .sort((a, b) => databaseDateTime(a.changed_at) - databaseDateTime(b.changed_at))
    .map((row) => ({
      price: row.value,
      changedAt: row.changed_at,
      priceKind: row.price_kind,
    }));

  points.push({
    price: currentPrice,
    changedAt: windowEndAt,
    priceKind: null,
    isCurrent: true,
  });

  return points;
}

function scoreBuyTiming(input: {
  currentPrice: number;
  previousPrice: number | null;
  low90Price: number;
  dropRate: number;
  discountRate: number;
  isBottomPrice: boolean;
}) {
  let score = 50;

  if (input.previousPrice && input.previousPrice > input.currentPrice) {
    score += Math.min(24, Math.round(input.dropRate * 0.6));
  }

  if (input.low90Price > 0) {
    const nearLow = input.currentPrice <= input.low90Price ? 18 : Math.max(0, 14 - Math.round(((input.currentPrice - input.low90Price) / input.low90Price) * 100));
    score += nearLow;
  }

  score += Math.min(14, Math.round(input.discountRate / 5));
  if (input.isBottomPrice) score += 12;

  return Math.max(0, Math.min(100, score));
}

function buildHeroInsight(
  work: HomePriceInsightWork,
  rows: PriceHistoryRow[],
  windowStartAt: string,
  windowEndAt: string,
): HomePriceInsightWork | null {
  const sorted = rows
    .map((row) => ({ ...row, value: effectivePrice(row) }))
    .filter((row): row is PriceHistoryRow & { value: number } => row.value !== null)
    .sort((a, b) => databaseDateTime(b.changed_at) - databaseDateTime(a.changed_at));

  if (!sorted.length) return null;

  const currentPrice = currentWorkPrice(work);
  if (!currentPrice || currentPrice <= 0) return null;

  // A snapshot can contain several sales formats at nearly the same time.
  // Start from a row matching the live displayed price, then validate that
  // the newest row in that exact format and period still has that price.
  const currentRow = sorted.find((row) => row.value === currentPrice);
  if (!currentRow) return null;
  const currentFormat = normalizeDisplayName(currentRow.display_name);
  const currentPeriod = currentRow.period ?? null;
  const chartRows = sorted.filter(
    (row) =>
      normalizeDisplayName(row.display_name) === currentFormat &&
      (row.period ?? null) === currentPeriod,
  );
  if (!chartRows.length || chartRows[0].value !== currentPrice) return null;
  // Compare only with the immediately preceding price of the same format.
  // Looking farther back would incorrectly turn 1,480 -> 250 -> 500 into a
  // current 66% discount, even though the latest movement was an increase.
  const chartHistory = chartRows.length >= 1 ? chartRows : sorted;
  const previous = chartHistory.find(
    (row) =>
      row.value !== currentPrice &&
      databaseDateTime(row.changed_at) < databaseDateTime(chartRows[0].changed_at),
  );
  const historicalPrices = chartHistory.map((row) => row.value);
  const low90Price = Math.min(...historicalPrices, currentPrice);
  const peak90Price = Math.max(...historicalPrices, currentPrice);
  const previousPrice = previous?.value ?? null;
  const dropAmount = previousPrice && previousPrice > currentPrice ? previousPrice - currentPrice : 0;
  const dropRate = previousPrice && previousPrice > currentPrice ? Math.round((dropAmount / previousPrice) * 100) : 0;
  const discountRate = work.discount_rate > 0 ? work.discount_rate : work.list_price && work.list_price > currentPrice ? Math.round((1 - currentPrice / work.list_price) * 100) : 0;
  // Do not trust the denormalized flag after a sale ends; compare with the
  // price history so a price increase cannot still be labeled as a bargain.
  const isBottomPrice = currentPrice <= low90Price * 1.05;
  const buyScore = scoreBuyTiming({
    currentPrice,
    previousPrice,
    low90Price,
    dropRate,
    discountRate,
    isBottomPrice,
  });
  const badge = dropRate >= 25 ? "急落" : isBottomPrice ? "過去最安" : currentPrice <= low90Price * 1.05 ? "90日安値" : currentPrice > low90Price ? "価格上昇" : "買い時";
  const priceHistory = buildPriceHistory(
    chartRows,
    currentPrice,
    windowStartAt,
    windowEndAt,
  );

  if (!previousPrice || previousPrice <= currentPrice || dropAmount <= 0) return null;

  return {
    ...work,
    currentPrice,
    previousPrice,
    dropAmount,
    dropRate,
    low90Price,
    peak90Price,
    buyScore,
    badge,
    priceHistory,
    priceWindowStartAt: windowStartAt,
    priceWindowEndAt: windowEndAt,
    seriesDisplayName: currentRow.display_name,
    seriesPeriod: currentPeriod,
  };
}

export function buildPriceInsightFromRows(
  work: HomePriceInsightWork,
  rows: PriceHistoryRow[],
  windowStartAt: string,
  windowEndAt: string,
  options: { requireBuyTimingSignal?: boolean } = {},
): HomePriceInsightWork | null {
  const requireBuyTimingSignal = options.requireBuyTimingSignal ?? true;
  const currentPrice = currentWorkPrice(work);
  const displayedRows = rows
    .map((row) => ({ ...row, value: effectivePrice(row) }))
    .filter((row): row is PriceHistoryRow & { value: number } => Boolean(row.value && row.value > 0))
    .sort((a, b) => databaseDateTime(b.changed_at) - databaseDateTime(a.changed_at));
  if (!displayedRows.length || !currentPrice || currentPrice <= 0) return null;

  const seriesLatest = displayedRows.find((row) => row.value === currentPrice) ?? displayedRows[0];
  const priceRows = displayedRows.filter(
    (row) =>
      normalizeDisplayName(row.display_name) === normalizeDisplayName(seriesLatest.display_name) &&
      (row.period ?? null) === (seriesLatest.period ?? null),
  );
  const observations = allPriceObservations(priceRows).sort(
    (a, b) => databaseDateTime(b.changed_at) - databaseDateTime(a.changed_at),
  );
  if (requireBuyTimingSignal && !observations.some((row) => row.value === currentPrice)) return null;

  // Candidate selection is independent from sale/list status:
  // 1) a higher price existed in the last 90 days, and
  // 2) the live price is no higher than every recorded price.
  const hadHigherPrice = observations.some((row) => row.value > currentPrice);
  const isCurrentLowest = observations.every((row) => row.value >= currentPrice);
  if (requireBuyTimingSignal && (!hadHigherPrice || !isCurrentLowest)) return null;

  const chartRows = priceRows;
  const previous = observations.find((row) => row.value !== currentPrice);
  const historicalPrices = observations.map((row) => row.value);
  const low90Price = Math.min(...historicalPrices, currentPrice);
  const peak90Price = Math.max(...historicalPrices, currentPrice);
  const previousPrice = previous?.value ?? null;
  const dropAmount = previousPrice && previousPrice > currentPrice ? previousPrice - currentPrice : 0;
  const dropRate = previousPrice && previousPrice > currentPrice ? Math.round((dropAmount / previousPrice) * 100) : 0;
  const discountRate = work.discount_rate > 0 ? work.discount_rate : work.list_price && work.list_price > currentPrice ? Math.round((1 - currentPrice / work.list_price) * 100) : 0;
  const isBottomPrice = currentPrice <= low90Price;
  const buyScore = scoreBuyTiming({ currentPrice, previousPrice, low90Price, dropRate, discountRate, isBottomPrice });
  const badge = dropRate >= 25 ? "急落" : isBottomPrice ? "過去最安" : currentPrice <= low90Price * 1.05 ? "90日安値" : "買い時";
  const priceHistory = buildPriceHistory(
    chartRows,
    currentPrice,
    windowStartAt,
    windowEndAt,
  );
  return {
    ...work,
    currentPrice,
    previousPrice,
    dropAmount,
    dropRate,
    low90Price,
    peak90Price,
    buyScore,
    badge,
    priceHistory,
    priceWindowStartAt: windowStartAt,
    priceWindowEndAt: windowEndAt,
    seriesDisplayName: seriesLatest.display_name,
    seriesPeriod: seriesLatest.period ?? null,
  };
}

export async function getPriceInsightForWork(work: HomePriceInsightWork) {
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  const windowEndAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("price_history")
    .select("product_id,changed_at,display_name,period,price_kind,normal_price,sale_price")
    .eq("product_id", work.product_id)
    .gte("changed_at", since)
    .order("changed_at", { ascending: false })
    .limit(HOME_PRICE_HISTORY_LIMIT);
  if (error || !data?.length) return null;
  return buildPriceInsightFromRows(work, data as PriceHistoryRow[], since, windowEndAt);
}

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export const getHeroPriceDrop = unstable_cache(async () => {
  const discoveries = await getAiDiscoveries();
  const works = discoveries.slice(0, 80) as unknown as HomePriceInsightWork[];
  if (!works.length) return null;

  const productIds = works.map((work) => work.product_id).filter(Boolean);
  const windowEndAt = new Date().toISOString();
  const since = new Date(Date.parse(windowEndAt) - 90 * 24 * 60 * 60 * 1000).toISOString();
  const history = await fetchPriceHistory(productIds, since);
  const rowsByProduct = new Map<string, PriceHistoryRow[]>();
  for (const row of history) {
    rowsByProduct.set(row.product_id, [...(rowsByProduct.get(row.product_id) ?? []), row]);
  }
  const eligible = works
    .map((work) =>
      buildHeroInsight(
        work,
        rowsByProduct.get(work.product_id) ?? [],
        since,
        windowEndAt,
      ),
    )
    .filter((work): work is HomePriceInsightWork => work !== null && work.dropAmount > 0)
    .sort((a, b) => b.score - a.score || b.dropRate - a.dropRate)
    .slice(0, 20);
  if (!eligible.length) return null;

  const newestHistoryAt = history.reduce(
    (latest, row) => row.changed_at > latest ? row.changed_at : latest,
    "",
  );
  const seed = `${newestHistoryAt}:${eligible.map((work) => work.product_id).join(",")}`;
  return eligible[stableHash(seed) % eligible.length] ?? null;
}, ["hero-ai-price-drop-v2"], { revalidate: 86400, tags: ["hero-price-drop", "home-daily-discovery"] });

export async function fetchPriceHistory(productIds: string[], since: string) {
  const history: PriceHistoryRow[] = [];

  for (let start = 0; start < productIds.length; start += HOME_PRICE_HISTORY_BATCH_SIZE) {
    const ids = productIds.slice(start, start + HOME_PRICE_HISTORY_BATCH_SIZE);
    for (let offset = 0; offset < HOME_PRICE_HISTORY_MAX_ROWS; offset += HOME_PRICE_HISTORY_PAGE_SIZE) {
      const { data, error } = await supabase
        .from("price_history")
        .select("product_id,changed_at,display_name,period,price_kind,normal_price,sale_price")
        .in("product_id", ids)
        .gte("changed_at", since)
        .order("product_id", { ascending: true })
        .order("display_name", { ascending: true })
        .order("period", { ascending: true, nullsFirst: true })
        .order("changed_at", { ascending: false })
        .order("id", { ascending: true })
        .range(offset, Math.min(offset + HOME_PRICE_HISTORY_PAGE_SIZE, HOME_PRICE_HISTORY_MAX_ROWS) - 1);
      if (error) throw error;
      history.push(...((data ?? []) as PriceHistoryRow[]));
      if (!data?.length || data.length < HOME_PRICE_HISTORY_PAGE_SIZE) break;
    }
  }

  return history;
}

export async function fetchRecordedLowDates(
  works: Array<Pick<Work, "product_id" | "lowest_price">>,
) {
  const lowsByProduct = new Map(
    works
      .filter((work) => work.product_id && work.lowest_price != null && work.lowest_price > 0)
      .map((work) => [work.product_id, work.lowest_price as number]),
  );
  const datesByProduct = new Map<string, string>();
  const products = [...lowsByProduct.keys()];

  for (let start = 0; start < products.length; start += HOME_PRICE_HISTORY_BATCH_SIZE) {
    const batch = products.slice(start, start + HOME_PRICE_HISTORY_BATCH_SIZE);
    const matchingConditions = batch.flatMap((productId) => {
      const low = lowsByProduct.get(productId);
      if (low == null) return [];
      return [
        `and(product_id.eq.${productId},normal_price.eq.${low})`,
        `and(product_id.eq.${productId},sale_price.eq.${low})`,
      ];
    });

    for (let offset = 0; ; offset += HOME_PRICE_HISTORY_PAGE_SIZE) {
      const { data, error } = await supabase
        .from("price_history")
        .select("product_id,changed_at,normal_price,sale_price")
        .or(matchingConditions.join(","))
        .order("product_id", { ascending: true })
        .order("changed_at", { ascending: true })
        .range(offset, offset + HOME_PRICE_HISTORY_PAGE_SIZE - 1);
      if (error) throw error;

      for (const row of data ?? []) {
        const low = lowsByProduct.get(row.product_id);
        const recordedPrice = row.sale_price && row.sale_price > 0 ? row.sale_price : row.normal_price;
        if (low == null || recordedPrice !== low || !row.changed_at) continue;
        const previous = datesByProduct.get(row.product_id);
        if (!previous || row.changed_at < previous) datesByProduct.set(row.product_id, row.changed_at);
      }
      if (!data?.length || data.length < HOME_PRICE_HISTORY_PAGE_SIZE) break;
    }
  }

  return datesByProduct;
}

export async function buildInsightsForWorksMeasured(
  works: HomePriceInsightWork[],
  since: string,
  options: { requireBuyTimingSignal?: boolean } = {},
) {
  const startedAt = performance.now();
  const productIds = [...new Set(works.map((work) => work.product_id).filter(Boolean))];
  if (!productIds.length) return { insights: [] as HomePriceInsightWork[], historyRowCount: 0, elapsedMs: performance.now() - startedAt };

  const history = await fetchPriceHistory(productIds, since);
  const rowsByProduct = new Map<string, PriceHistoryRow[]>();
  for (const row of history) {
    const rows = rowsByProduct.get(row.product_id);
    if (rows) rows.push(row);
    else rowsByProduct.set(row.product_id, [row]);
  }

  const windowEndAt = new Date().toISOString();
  const insights = works
    .map((work) =>
      buildPriceInsightFromRows(
        work,
        rowsByProduct.get(work.product_id) ?? [],
        since,
        windowEndAt,
        options,
      ),
    )
    .filter((work): work is HomePriceInsightWork => work !== null);
  return { insights, historyRowCount: history.length, elapsedMs: performance.now() - startedAt };
}

export async function buildInsightsForWorks(
  works: HomePriceInsightWork[],
  since: string,
  options: { requireBuyTimingSignal?: boolean } = {},
) {
  const result = await buildInsightsForWorksMeasured(works, since, options);
  return result.insights;
}

export async function buildInsightsForWorkIds(
  works: Work[],
  since: string,
  options: { requireBuyTimingSignal?: boolean } = {},
) {
  const workIds = [...new Set(works.map((work) => work.id).filter((id) => Number.isSafeInteger(id) && id > 0))];
  if (!workIds.length) return [];

  const { data, error } = await supabase
    .from("works")
    .select(HOME_PRICE_WORK_COLUMNS)
    .in("id", workIds);
  if (error) throw error;

  const worksById = new Map(
    ((data ?? []) as unknown as HomePriceInsightWork[]).map((work) => [work.id, work]),
  );
  const enrichedWorks: HomePriceInsightWork[] = works.flatMap((work) => {
      const priceWork = worksById.get(work.id);
      return priceWork?.product_id ? [{ ...work, ...priceWork } as HomePriceInsightWork] : [];
    });

  return buildInsightsForWorks(enrichedWorks, since, options);
}

const isBuyTimingWork = (work: HomePriceInsightWork) =>
  work.peak90Price > work.currentPrice && work.currentPrice <= work.low90Price;

async function fetchBuyTiming(since: string) {
  const matches: HomePriceInsightWork[] = [];

  for (let offset = 0; matches.length < HOME_BUY_TIMING_LIMIT; offset += HOME_PRICE_WORK_PAGE_SIZE) {
    const { data, error } = await supabase
      .from("works")
      .select(HOME_PRICE_WORK_COLUMNS)
      .gt("price", 0)
      .or(NON_VR_GENRE_OR_FILTER)
      .not("title", "ilike", "%VR%")
      .order("score", { ascending: false, nullsFirst: false })
      .order("id", { ascending: true })
      .range(offset, offset + HOME_PRICE_WORK_PAGE_SIZE - 1);
    if (error) throw error;
    if (!data?.length) break;

    const insights = await buildInsightsForWorks((data as unknown as HomePriceInsightWork[]).filter(isNonVrWork), since);
    matches.push(...insights.filter(isBuyTimingWork));
    if (data.length < HOME_PRICE_WORK_PAGE_SIZE) break;
  }

  return matches
    .sort((a, b) => b.score - a.score || a.id - b.id)
    .slice(0, HOME_BUY_TIMING_LIMIT);
}

async function fetchPriceDrops(since: string) {
  const matches: HomePriceInsightWork[] = [];

  for (let offset = 0; matches.length < HOME_PRICE_DROP_CANDIDATE_LIMIT; offset += HOME_PRICE_WORK_PAGE_SIZE) {
    const { data, error } = await supabase
      .from("works")
      .select(HOME_PRICE_WORK_COLUMNS)
      .eq("is_on_sale", true)
      .gt("sale_price", 0)
      .or(NON_VR_GENRE_OR_FILTER)
      .not("title", "ilike", "%VR%")
      .order("discount_rate", { ascending: false, nullsFirst: false })
      .order("id", { ascending: true })
      .range(offset, offset + HOME_PRICE_WORK_PAGE_SIZE - 1);
    if (error) throw error;
    if (!data?.length) break;

    const insights = await buildInsightsForWorks((data as unknown as HomePriceInsightWork[]).filter(isNonVrWork), since);
    matches.push(
      ...insights.filter(
        (work) =>
          work.dropAmount > 0 &&
          work.sale_price > 0 &&
          (!work.sale_end_at || (parseDatabaseDate(work.sale_end_at)?.getTime() ?? 0) > Date.now()),
      ),
    );
    if (data.length < HOME_PRICE_WORK_PAGE_SIZE) break;
  }

  const sorted = matches
    .sort((a, b) => b.dropAmount - a.dropAmount || b.dropRate - a.dropRate)
    .slice(0, 5);
  return sortByRevenuePotential(sorted, { limit: 5 });
}

async function fetchLowestUpdates(since: string) {
  const matches: HomePriceInsightWork[] = [];

  for (let offset = 0; matches.length < HOME_LOWEST_UPDATE_LIMIT; offset += HOME_PRICE_WORK_PAGE_SIZE) {
    const { data, error } = await supabase
      .from("works")
      .select(HOME_PRICE_WORK_COLUMNS)
      .eq("is_bottom_price", true)
      .gt("lowest_price", 0)
      .gt("price", 0)
      .or(NON_VR_GENRE_OR_FILTER)
      .not("title", "ilike", "%VR%")
      .order("score", { ascending: false, nullsFirst: false })
      .order("id", { ascending: true })
      .range(offset, offset + HOME_PRICE_WORK_PAGE_SIZE - 1);
    if (error) throw error;
    if (!data?.length) break;

    const insights = await buildInsightsForWorks((data as unknown as HomePriceInsightWork[]).filter(isNonVrWork), since);
    matches.push(
      ...insights.filter(
        (work) =>
          work.lowest_price != null &&
          work.lowest_price > 0 &&
          work.currentPrice <= work.lowest_price,
      ),
    );
    if (data.length < HOME_PRICE_WORK_PAGE_SIZE) break;
  }

  const sorted = matches
    .sort((a, b) => b.score - a.score || a.id - b.id)
    .slice(0, HOME_LOWEST_UPDATE_LIMIT);
  return sortByRevenuePotential(sorted, { limit: HOME_LOWEST_UPDATE_LIMIT });
}

function jstTodayDbRange() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const day = `${values.year}-${values.month}-${values.day}`;
  const start = new Date(`${day}T00:00:00+09:00`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  // The database timestamp columns are stored without a zone; compare with their UTC wall-clock values.
  return {
    start: start.toISOString().replace("Z", ""),
    end: end.toISOString().replace("Z", ""),
  };
}

async function countDailyUpdatedWorks(start: string, end: string): Promise<number> {
  // The update batches insert price_history only when a work's observed price
  // changes. This summary has one row per product, so its latest timestamp is
  // enough to count distinct works without loading ids or rechecking works.
  const { count, error } = await supabaseAdmin
    .from("work_latest_price_history")
    .select("product_id", { count: "exact", head: true })
    .gte("latest_changed_at", start)
    .lt("latest_changed_at", end);
  if (error) throw error;
  return count ?? 0;
}

async function countRecordLowWorks(start: string, end: string): Promise<number> {
  const productIds: string[] = [];
  for (let offset = 0; offset < HOME_RECORD_LOW_SCAN_MAX_ROWS; offset += 1000) {
    const { data, error } = await supabaseAdmin
      .from("work_latest_price_history")
      .select("product_id")
      .gte("latest_changed_at", start)
      .lt("latest_changed_at", end)
      .order("product_id", { ascending: true })
      .range(offset, offset + 999);
    if (error) throw error;
    const batch = (data ?? []).map((row) => row.product_id).filter(Boolean);
    productIds.push(...batch);
    if (batch.length < 1000) break;
    if (offset + 1000 >= HOME_RECORD_LOW_SCAN_MAX_ROWS) throw new Error("Homepage record-low scan reached its row cap");
  }

  const matchingWorks = new Set<string>();
  for (let offset = 0; offset < productIds.length; offset += 100) {
    const ids = productIds.slice(offset, offset + 100);
    const { data, error } = await supabaseAdmin
      .from("works")
      .select("product_id,price,sale_price,sale_end_at,lowest_price,is_bottom_price")
      .in("product_id", ids)
      .eq("is_bottom_price", true)
      .gt("price", 0)
      .gt("lowest_price", 0);
    if (error) throw error;
    for (const work of data ?? []) {
      const saleEnd = work.sale_end_at ? parseDatabaseDate(work.sale_end_at)?.getTime() : null;
      const saleIsActive = work.sale_price > 0 && saleEnd != null && saleEnd > Date.now();
      const displayedPrice = saleIsActive ? work.sale_price : work.price;
      if (displayedPrice <= work.lowest_price) matchingWorks.add(work.product_id);
    }
  }
  return matchingWorks.size;
}

const getCachedDailyUpdatedWorkCount = unstable_cache(
  async (start: string, end: string) => countDailyUpdatedWorks(start, end),
  ["home-daily-updated-work-count-v1"],
  { revalidate: 1800, tags: ["home-price-insights"] },
);

const getCachedDailyRecordLowCount = unstable_cache(
  async (start: string, end: string) => countRecordLowWorks(start, end),
  ["home-daily-record-low-count-v1"],
  { revalidate: 1800, tags: ["home-price-insights"] },
);

export async function getHomeDailyUpdatedWorkCount(): Promise<number> {
  const { start, end } = jstTodayDbRange();
  return getCachedDailyUpdatedWorkCount(start, end);
}

export async function getHomeDailyRecordLowCount(): Promise<number> {
  const { start, end } = jstTodayDbRange();
  return getCachedDailyRecordLowCount(start, end);
}

async function fetchHomePriceInsightsSeparated() {
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  // These scans each read price history. Keep them sequential so a cache
  // revalidation does not create three large Supabase queries at once.
  const priceDrops = await fetchPriceDrops(since);
  const lowestUpdates = await fetchLowestUpdates(since);
  const dailyUpdatedWorkCount = await getHomeDailyUpdatedWorkCount().catch((error) => {
    console.warn("[home] today record-low count unavailable", error);
    return null;
  });
  const buyTiming = await sortByRevenuePotential(
    await fetchBuyTiming(since),
    { limit: HOME_BUY_TIMING_LIMIT },
  );

  if (!priceDrops.length && !lowestUpdates.length && !buyTiming.length) {
    throw new Error("Home price insight refresh returned no eligible works");
  }

  const all = [...new Map(
    [...buyTiming, ...priceDrops, ...lowestUpdates].map((work) => [work.id, work]),
  ).values()];
  return { priceDrops, lowestUpdates, buyTiming, all, dailyUpdatedWorkCount };
}

export const getHomePriceInsights = unstable_cache(
  fetchHomePriceInsightsSeparated,
  ["home-price-insights-v29-non-vr-revenue-weighted"],
  {
    revalidate: HOME_PRICE_REVALIDATE_SECONDS,
    tags: ["home-price-insights"],
  }
);
