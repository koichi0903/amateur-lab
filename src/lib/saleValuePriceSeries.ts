import { normalizeDisplayName } from "@/lib/createChartData";
import { parseDatabaseDate } from "@/lib/dateTime";
import type { HomePricePoint } from "@/lib/getHomePriceInsights";

export type SaleValueOffer = {
  display_name: string;
  period: string | null;
  normal_price: number | null;
  sale_price: number | null;
};

type SaleValueHistoryRow = SaleValueOffer & {
  changed_at: string;
  price_kind: "regular" | "sale" | null;
};

type CatalogPrice = {
  price: number;
  sale_price: number | null;
  sale_end_at: string | null;
};

export type SaleValueComparison = {
  currentPrice: number;
  isSale: boolean;
  latestPriceRecordAt: string | null;
  recordedLow: number | null;
  difference: number | null;
  seriesLabel: string | null;
  chart: { points: HomePricePoint[]; windowStartAt: string; windowEndAt: string; lowPrice: number } | null;
};

export const SALE_VALUE_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

function positive(price: number | null): price is number {
  return price != null && Number.isFinite(price) && price > 0;
}

function seriesKey(offer: SaleValueOffer) {
  return JSON.stringify([normalizeDisplayName(offer.display_name), offer.period ?? null]);
}

export function compareSaleValue(
  work: CatalogPrice,
  offers: SaleValueOffer[],
  history: SaleValueHistoryRow[],
  now: number,
): SaleValueComparison {
  const saleEnd = parseDatabaseDate(work.sale_end_at)?.getTime();
  const sale = work.sale_price;
  const activePrice = positive(sale) && sale < work.price &&
    (!work.sale_end_at || (saleEnd != null && saleEnd > now)) ? sale : null;
  const currentPrice = activePrice ?? work.price;
  const latestPriceRecordAt = history.reduce<string | null>((latest, row) => !latest || row.changed_at > latest ? row.changed_at : latest, null);
  const fallback = { currentPrice, isSale: activePrice !== null, latestPriceRecordAt, recordedLow: null, difference: null, seriesLabel: null, chart: null };
  if (!positive(currentPrice)) return fallback;

  // Catalog price represents the cheapest regular offer. Match the exact current
  // offer, not a historical row with the same amount or a different DVD/stream period.
  const matches = new Map(offers
    .filter((offer) => offer.normal_price === work.price && (activePrice === null || offer.sale_price === activePrice))
    .map((offer) => [seriesKey(offer), offer]));
  if (matches.size !== 1) return fallback;
  const [key, offer] = [...matches][0];
  const seriesLabel = [offer.display_name, offer.period].filter(Boolean).join(" / ");
  const start = now - SALE_VALUE_WINDOW_MS;
  const observations = history.flatMap((row) => {
    if (seriesKey(row) !== key) return [];
    const date = parseDatabaseDate(row.changed_at);
    const price = positive(row.sale_price) ? row.sale_price : row.normal_price;
    if (!date || date.getTime() < start || date.getTime() > now || !positive(price)) return [];
    return [{ price, changedAt: date.toISOString(), priceKind: row.price_kind }];
  }).sort((a, b) => a.changedAt.localeCompare(b.changedAt));

  if (!observations.length) return { ...fallback, seriesLabel };
  // The synthetic "now" point is not part of the recorded past minimum.
  const recordedLow = observations.reduce((low, point) => Math.min(low, point.price), Infinity);
  const windowEndAt = new Date(now).toISOString();
  return {
    ...fallback,
    recordedLow,
    difference: currentPrice - recordedLow,
    seriesLabel,
    chart: {
      points: [...observations, { price: currentPrice, changedAt: windowEndAt, priceKind: null, isCurrent: true }],
      windowStartAt: new Date(start).toISOString(),
      windowEndAt,
      lowPrice: recordedLow,
    },
  };
}

export function compareSaleValueRank(
  a: { work: { id: number }; value: SaleValueComparison },
  b: { work: { id: number }; value: SaleValueComparison },
) {
  const left = a.value;
  const right = b.value;
  if (left.recordedLow == null || right.recordedLow == null) {
    return Number(left.recordedLow == null) - Number(right.recordedLow == null) || a.work.id - b.work.id;
  }
  // Compare ratios without rounding; new lows, ties, then positive gaps.
  return left.currentPrice * right.recordedLow - right.currentPrice * left.recordedLow || a.work.id - b.work.id;
}
