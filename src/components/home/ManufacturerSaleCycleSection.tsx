import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";

type CycleWork = {
  maker: string | null;
  work: HomePriceInsightWork;
};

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
    return [{ maker, workCount: makerWorks.size, episodeCount: days.length, interval, nextAt: days.at(-1)! + interval * 86_400_000 }];
  }).sort((a, b) => a.interval - b.interval || b.episodeCount - a.episodeCount).slice(0, 4);

  return (
    <section className="mx-auto mt-12 max-w-[1500px] px-4 sm:px-6 lg:px-8" aria-labelledby="maker-cycle-heading">
      <div className="rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 to-white p-5 sm:p-7">
        <p className="text-xs font-black tracking-[.14em] text-violet-700">MAKER SALE RHYTHM · 90日観測</p>
        <h2 id="maker-cycle-heading" className="mt-1 text-xl font-black sm:text-2xl">メーカーセール周期の観測</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">トップのセール作品から、同じメーカーの複数作品で繰り返し観測された値下げ開始日を集約しています。観測間隔からの目安であり、開催予定の確定情報ではありません。</p>
        {qualified.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{qualified.map((item) => <article key={item.maker} className="rounded-xl border border-violet-100 bg-white p-4"><h3 className="font-black">{item.maker}</h3><p className="mt-2 text-sm text-slate-700">観測間隔の中央値 <strong>{item.interval}日</strong></p><p className="mt-1 text-xs text-slate-500">次回目安 {new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" }).format(item.nextAt)}前後</p><p className="mt-2 text-[11px] text-slate-500">{item.workCount}作品・値下げ開始{item.episodeCount}回の観測</p></article>)}</div> : <p className="mt-4 rounded-xl border border-dashed border-violet-200 bg-white/80 p-4 text-sm font-bold text-slate-600">現在の対象作品では周期推定に必要な反復記録が不足しています。根拠が揃うメーカーのみ表示します。</p>}
      </div>
    </section>
  );
}
