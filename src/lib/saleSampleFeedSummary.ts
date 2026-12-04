export type SaleSampleFeedPrice = {
  sale_price: number;
  discount_rate: number;
  lowest_price: number | null;
  is_lowest_price: boolean | null;
};

export function hasRecordedLow(work: SaleSampleFeedPrice) {
  return work.is_lowest_price === true ||
    (work.lowest_price != null && work.lowest_price > 0 && work.sale_price <= work.lowest_price);
}

/** Summarize the full eligible cohort, not a single feed page. */
export function summarizeSaleSampleFeedWorks(works: readonly SaleSampleFeedPrice[]) {
  let maxDiscountRate: number | null = null;
  let recordedLowCount = 0;
  for (const work of works) {
    if (Number.isFinite(work.discount_rate) && (maxDiscountRate == null || work.discount_rate > maxDiscountRate)) {
      maxDiscountRate = work.discount_rate;
    }
    if (hasRecordedLow(work)) recordedLowCount += 1;
  }
  return { total: works.length, maxDiscountRate, recordedLowCount };
}
