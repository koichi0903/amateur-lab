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
/** Stored sale_end_at is a UTC timestamp without time zone. The official
 * campaign end is expressed to the minute, and collectors can store :00 or
 * :59 within that minute. Keep the next minute strictly excluded. */
export function getStoredSaleEndMinuteRange(stored: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00$/.test(stored)) {
    throw new Error("Invalid stored campaign end minute");
  }
  const ms = Date.parse(stored + "Z");
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 19) !== stored) {
    throw new Error("Invalid stored campaign end minute");
  }
  return { start: stored, end: new Date(ms + MINUTE_MS).toISOString().slice(0, 19) };
}
