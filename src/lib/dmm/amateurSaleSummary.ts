import { getActiveFanzaAmateurCampaign } from "@/lib/dmm/fanzaAmateurCatalogBrowseRules";
import { asText, normalizeFanzaAmateurCatalogItem, priceNumber } from "@/lib/dmm/fanzaAmateurCatalogNormalize";
import { summarizeSaleSampleFeedWorks } from "@/lib/saleSampleFeedSummary";

export type AmateurSaleCandidate = {
  content_id: string;
  title: string;
  affiliate_url: string | null;
  sample_movie_url: unknown;
  mp4_url: string | null;
  campaign: unknown;
  current_price: string | null;
  list_price: string | null;
  fetched_at: string;
};

export type AmateurActiveSale = {
  contentId: string;
  price: number;
  discountRate: number;
  observedAt: number;
  campaignTitle: string;
  campaignDateEnd: string;
};

type AmateurHistoryObservation = { content_id: string; observed_at: string; price: string | null };

export function selectAmateurActiveSale(row: AmateurSaleCandidate, now: number): AmateurActiveSale | null {
  const affiliateURL = asText(row.affiliate_url);
  if (!affiliateURL) return null;
  const item = normalizeFanzaAmateurCatalogItem({
    content_id: row.content_id,
    title: row.title,
    URL: affiliateURL,
    affiliateURL,
    sampleMovieURL: row.sample_movie_url,
    campaign: row.campaign,
    prices: { price: row.current_price, list_price: row.list_price },
  }, () => affiliateURL);
  if (!item) return null;
  const campaign = getActiveFanzaAmateurCampaign(item, now);
  if (!campaign) return null;
  if (!asText(row.mp4_url) && !Object.values(item.sampleMovieURL ?? {}).some(Boolean)) return null;

  const price = priceNumber(row.current_price);
  const regular = priceNumber(row.list_price);
  const observedAt = Date.parse(row.fetched_at);
  if (price == null || regular == null || price >= regular || !Number.isFinite(observedAt) || observedAt > now) return null;
  const discountRate = Math.round((regular - price) / regular * 100);
  return discountRate > 0
    ? { contentId: row.content_id, price, discountRate, observedAt, campaignTitle: campaign.title, campaignDateEnd: campaign.dateEnd }
    : null;
}

export function recordAmateurPriceMinimum(
  minima: Map<string, number>,
  saleById: ReadonlyMap<string, AmateurActiveSale>,
  observation: AmateurHistoryObservation,
  since: number,
) {
  const sale = saleById.get(observation.content_id);
  const at = Date.parse(observation.observed_at);
  const price = priceNumber(observation.price);
  // A newly collected sale must not count as evidence of its own prior record.
  if (!sale || price == null || !Number.isFinite(at) || at < since || at >= sale.observedAt) return;
  minima.set(sale.contentId, Math.min(minima.get(sale.contentId) ?? Number.POSITIVE_INFINITY, price));
}

export function summarizeAmateurSales(sales: readonly AmateurActiveSale[], minima: ReadonlyMap<string, number>) {
  return summarizeSaleSampleFeedWorks(sales.map(sale => ({
    sale_price: sale.price,
    discount_rate: sale.discountRate,
    lowest_price: minima.get(sale.contentId) ?? null,
    is_lowest_price: null,
  })));
}
