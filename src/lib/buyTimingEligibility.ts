export const BUY_TIMING_MIN_RECORDS = 10;
export const BUY_TIMING_MIN_PERIOD_DAYS = 30;
export const BUY_TIMING_NEAR_LOW_RATIO = 0.05;

export function isBuyTimingEligible({
  recordCount,
  firstAt,
  lastAt,
  currentPrice,
  lowestPrice,
}: {
  recordCount: number;
  firstAt: Date | string;
  lastAt: Date | string;
  currentPrice: number | null | undefined;
  lowestPrice: number | null | undefined;
}) {
  const first = firstAt instanceof Date ? firstAt.getTime() : Date.parse(firstAt);
  const last = lastAt instanceof Date ? lastAt.getTime() : Date.parse(lastAt);
  if (!Number.isFinite(first) || !Number.isFinite(last) || last < first) return false;
  if (recordCount < BUY_TIMING_MIN_RECORDS || currentPrice == null || currentPrice <= 0 || lowestPrice == null || lowestPrice <= 0) return false;
  const periodDays = (last - first) / 86_400_000;
  return periodDays >= BUY_TIMING_MIN_PERIOD_DAYS && (currentPrice - lowestPrice) / lowestPrice <= BUY_TIMING_NEAR_LOW_RATIO;
}
