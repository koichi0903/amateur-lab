import { fetchPriceHistory, type PriceHistoryRow } from "@/lib/getHomePriceInsights";
import { compareSaleValue, SALE_VALUE_WINDOW_MS, type SaleValueOffer } from "@/lib/saleValuePriceSeries";
import { supabase } from "@/lib/supabase";

type OfferRow = SaleValueOffer & { product_id: string };
const PRODUCT_BATCH = 25;

async function fetchOffers(ids: string[]) {
  const offers: OfferRow[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("work_prices")
      .select("product_id,display_name,period,normal_price,sale_price")
      .in("product_id", ids)
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    offers.push(...(data ?? []));
    if (!data || data.length < pageSize) return offers;
  }
}

function appendByProduct<T extends { product_id: string }>(index: Map<string, T[]>, row: T) {
  const list = index.get(row.product_id);
  if (list) list.push(row);
  else index.set(row.product_id, [row]);
}

export async function getSaleValueComparisons(
  works: Array<{ id: number; product_id: string; price: number; sale_price: number | null; sale_end_at: string | null }>,
  now: number,
) {
  const ids = [...new Set(works.map((work) => work.product_id).filter(Boolean))];
  const offers = new Map<string, OfferRow[]>();
  const history = new Map<string, PriceHistoryRow[]>();
  const since = new Date(now - SALE_VALUE_WINDOW_MS).toISOString();
  const groupSize = PRODUCT_BATCH * 4;
  for (let start = 0; start < ids.length; start += groupSize) {
    const jobs = [];
    for (let i = start; i < Math.min(start + groupSize, ids.length); i += PRODUCT_BATCH) {
      const batch = ids.slice(i, i + PRODUCT_BATCH);
      jobs.push(Promise.all([fetchOffers(batch), fetchPriceHistory(batch, since)]));
    }
    for (const [offerRows, historyRows] of await Promise.all(jobs)) {
      for (const row of offerRows) appendByProduct(offers, row);
      for (const row of historyRows) appendByProduct(history, row);
    }
  }
  return new Map(works.map((work) => [
    work.id,
    compareSaleValue(work, offers.get(work.product_id) ?? [], history.get(work.product_id) ?? [], now),
  ]));
}
