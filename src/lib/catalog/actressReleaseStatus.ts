/** Returns today's calendar date in Japan Standard Time. */
export function getTodayInJapan(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function isUnreleasedActressWork(releaseDate: string | null | undefined, today = getTodayInJapan()): boolean {
  const date = releaseDate?.slice(0, 10);
  return Boolean(date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date > today);
}

/** Keep the existing ordering as the tie breaker when partitioning a list. */
export function sortReleasedActressWorksFirst<T>(
  works: T[],
  releaseDateOf: (work: T) => string | null | undefined,
  compareExistingOrder: (a: T, b: T) => number,
  today = getTodayInJapan(),
): T[] {
  return [...works].sort((a, b) => {
    const aScheduled = isUnreleasedActressWork(releaseDateOf(a), today);
    const bScheduled = isUnreleasedActressWork(releaseDateOf(b), today);
    return Number(aScheduled) - Number(bScheduled) || compareExistingOrder(a, b);
  });
}

export function formatActressReleaseDate(value: string): string {
  const match = value.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[1]}年${Number(match[2])}月${Number(match[3])}日` : value;
}
