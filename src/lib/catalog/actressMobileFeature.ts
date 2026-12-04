import { parseDatabaseDate } from "@/lib/dateTime";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import type { Work } from "@/types/work";

type FeatureKind = "sale" | "record-low" | "current";
type Feature = { work: Work; price: number; kind: FeatureKind; saleEndTime: number | null };
type HistoryEvidence = Pick<HomePriceInsightWork, "currentPrice" | "priceHistory">;

export function selectActressMobileFeature(
  works: readonly Work[],
  insights: ReadonlyMap<number, HistoryEvidence>,
  now: number,
): Feature | undefined {
  const candidates: Feature[] = [];
  for (const work of works) {
    const regularPrice = work.price;
    if (!Number.isFinite(regularPrice) || regularPrice <= 0) continue;

    const saleEndTime = parseDatabaseDate(work.sale_end_at)?.getTime() ?? null;
    const validSaleEnd = work.sale_end_at
      ? saleEndTime != null && saleEndTime > now
      : work.is_on_sale === true;
    const isSale = validSaleEnd && work.sale_price > 0 && work.sale_price < regularPrice;
    const price = isSale ? work.sale_price : regularPrice;
    const insight = insights.get(work.id);
    const observedPrices = insight?.priceHistory.filter(point => !point.isCurrent).map(point => point.price) ?? [];
    const isRecordLow = insight?.currentPrice === price
      && observedPrices.some(value => value > price)
      && observedPrices.every(value => value >= price);
    candidates.push({ work, price, kind: isSale ? "sale" : isRecordLow ? "record-low" : "current", saleEndTime: isSale ? saleEndTime : null });
  }

  const priority = { sale: 0, "record-low": 1, current: 2 };
  return candidates.sort((a, b) =>
    priority[a.kind] - priority[b.kind] || a.price - b.price ||
    (b.work.review_count ?? 0) - (a.work.review_count ?? 0) || a.work.id - b.work.id
  )[0];
}