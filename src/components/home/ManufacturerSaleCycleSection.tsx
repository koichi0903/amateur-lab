import HomeSectionHeader from "@/components/home/HomeSectionHeader";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";

type CycleWork = { maker: string | null; work: HomePriceInsightWork };

function jstDay(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

export default function ManufacturerSaleCycleSection({ works }: { works: CycleWork[] }) {
  const byMaker = new Map<string, Map<string, Set<number>>>();
  for (const { maker, work } of works) {
    if (!maker || !work.product_id) continue;
    const points = [...work.priceHistory].sort((a, b) => Date.parse(a.changedAt) - Date.parse(b.changedAt));
    let previousWasSale = false;
    let lastEpisodeAt = Number.NEGATIVE_INFINITY;
    const days = new Set<number>();
    for (const point of points) {
      const isSale = point.priceKind === "sale";
      const at = Date.parse(point.changedAt);
      if (isSale && !previousWasSale && Number.isFinite(at) && at - lastEpisodeAt >= 4 * 24 * 60 * 60 * 1000) {
        const day = jstDay(point.changedAt);
        if (day) {
          days.add(Date.parse(`${day}T00:00:00Z`));
          lastEpisodeAt = at;
        }
      }
      previousWasSale = isSale;
    }
    if (!days.size) continue;
    const makerWorks = byMaker.get(maker) ?? new Map<string, Set<number>>();
    makerWorks.set(work.product_id, days);
    byMaker.set(maker, makerWorks);
  }

  const qualified = [...byMaker.entries()].flatMap(([maker, makerWorks]) => {
    if (makerWorks.size < 2) return [];
    const days = [...new Set([...makerWorks.values()].flatMap((values) => [...values]))].sort((a, b) => a - b);
    if (days.length < 3) return [];
    const intervals = days.slice(1).map((day, index) => Math.round((day - days[index]) / 86_400_000));
    const interval = median(intervals);
    if (interval == null || interval < 4 || interval > 60) return [];
    return {
      maker,
      workCount: makerWorks.size,
      episodeCount: days.length,
      interval,
      latestStart: new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric" }).format(days.at(-1)!),
    };
  }).sort((a, b) => a.interval - b.interval || b.episodeCount - a.episodeCount).slice(0, 6);

  if (!qualified.length) return null;
  return (
    <section className="bg-white py-16" aria-label="メーカーセール周期の観測">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow="MAKER SALE RHYTHM" title="メーカーセール周期の観測" href="/makers" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {qualified.map((item) => (
            <article key={item.maker} className="rounded-2xl border border-violet-200 bg-violet-50 p-5">
              <h3 className="text-xl font-black text-slate-950">{item.maker}</h3>
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-base">
                <div><dt className="text-slate-600">観測回数</dt><dd className="mt-1 font-black">{item.episodeCount}回</dd></div>
                <div><dt className="text-slate-600">直近の開始日</dt><dd className="mt-1 font-black">{item.latestStart}</dd></div>
                <div><dt className="text-slate-600">観測間隔の中央値</dt><dd className="mt-1 font-black">{item.interval}日</dd></div>
                <div><dt className="text-slate-600">対象作品数</dt><dd className="mt-1 font-black">{item.workCount}作品</dd></div>
              </dl>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
