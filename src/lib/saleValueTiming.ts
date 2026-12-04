const MINUTE_MS = 60_000;

export type SaleValueTiming =
  | { status: "upcoming" }
  | { status: "active"; remainingLabel: string }
  | { status: "ended" };

export function getSaleValueTiming(startsAt: string, endsAt: string, now: number): SaleValueTiming {
  if (now < Date.parse(startsAt)) return { status: "upcoming" };
  const remaining = Date.parse(endsAt) - now;
  if (remaining <= 0) return { status: "ended" };

  const totalMinutes = Math.ceil(remaining / MINUTE_MS);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const remainingLabel = [days > 0 ? `${days}日` : "", days || hours ? `${hours}時間` : "", `${minutes}分`].join("");
  return { status: "active", remainingLabel };
}

const compactDate = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" });
const year = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric" });

export function formatCompactSaleValuePeriod(startsAt: string, endsAt: string) {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const crossesYear = year.format(start) !== year.format(end);
  const format = (date: Date) => `${crossesYear ? year.format(date) : ""}${compactDate.format(date)}`;
  return `${format(start)}〜${format(end)}`;
}
