import Link from "next/link";
import FanzaStyleWorkCard from "@/components/catalog/FanzaStyleWorkCard";
import FanzaAmateurTopCard from "@/components/catalog/FanzaAmateurTopCard";
import { buildFanzaAmateurAffiliateUrl } from "@/lib/dmm/fanzaAmateurAffiliate";
import { normalizeFanzaAmateurCatalogItem } from "@/lib/dmm/fanzaAmateurCatalogNormalize";
import { projectFanzaAmateurActressWorkRow } from "@/lib/dmm/fanzaAmateurActressWorkProjection";
import type { IntegratedActressWorkRow } from "@/lib/catalog/integratedActresses";
import type { Work } from "@/types/work";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import { sortReleasedActressWorksFirst } from "@/lib/catalog/actressReleaseStatus";

const PAGE_SIZE = 60;

export default function IntegratedActressWorksSection({ actressName, currentPage, rows, totalCount, recordedLowsByWorkId, insightsByWorkId }: {
  actressName: string;
  currentPage: number;
  rows: IntegratedActressWorkRow[];
  totalCount: number;
  recordedLowsByWorkId: Map<number, { price: number; date: string }>;
  insightsByWorkId?: ReadonlyMap<number, HomePriceInsightWork>;
}) {
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const pageHref = (page: number) => page > 1
    ? `/actress/${encodeURIComponent(actressName)}/page/${page}`
    : `/actress/${encodeURIComponent(actressName)}`;
  const now = new Date().toISOString();
  // eslint-disable-next-line react-hooks/purity -- server-rendered comparison window anchored at request render.
  const start = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  const orderedRows = sortReleasedActressWorksFirst(rows, (row) => {
    if (row.source_type === "regular" && row.regular_work) {
      const work = row.regular_work as unknown as Work;
      return work.release_date ?? work.product_release_date;
    }
    const item = row.amateur_item as { date?: string | null } | null;
    return item?.date;
  }, () => 0);

  return <section className="mt-10" aria-labelledby="integrated-actress-works">
    <div className="mb-4 flex items-center gap-3"><span className="h-7 w-1 rounded bg-pink-500" /><h2 id="integrated-actress-works" className="text-xl font-black">出演作品一覧</h2><span className="text-xs font-bold text-zinc-500">({totalCount.toLocaleString("ja-JP")}件)</span></div>
    <div className="grid max-w-[1500px] grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      {orderedRows.map((row) => {
        if (row.source_type === "regular" && row.regular_work) {
          const work = row.regular_work as unknown as Work;
          return <div key={`regular-${work.id}`} className="min-w-0"><span className="mb-1 inline-flex rounded bg-sky-100 px-2 py-1 text-[10px] font-black text-sky-800">FANZA通常</span><FanzaStyleWorkCard work={work} sourcePage="actress" showChart={false} insight={insightsByWorkId?.get(work.id)} recordedLow={recordedLowsByWorkId.get(work.id)} showScheduledRelease /></div>;
        }

        const projected = projectFanzaAmateurActressWorkRow({
          raw_item: row.amateur_item,
          fetched_at: row.amateur_fetched_at ?? now,
          image_url: row.amateur_image_url,
          sample_image_url: row.amateur_sample_image_url,
          confirmed_performers: [actressName],
          total_count: row.total_count,
        }, (rawItem) => normalizeFanzaAmateurCatalogItem(rawItem, buildFanzaAmateurAffiliateUrl));
        if (!projected) return null;
        const card = { item: projected.item, priceHistory: [], priceWindowStartAt: start, priceWindowEndAt: now, lowestObservedPrice: null };
        return <div key={`amateur-${projected.item.content_id}`} className="min-w-0"><span className="mb-1 inline-flex rounded bg-pink-100 px-2 py-1 text-[10px] font-black text-pink-800">FANZA素人</span><FanzaAmateurTopCard card={card} showChart={false} showRank={false} sourcePage="amateur_detail" showScheduledRelease /></div>;
      })}
    </div>
    {totalPages > 1 && <nav aria-label={`${actressName}の出演作品一覧のページ送り`} className="mt-8 flex items-center justify-center gap-3">
      {currentPage > 1 && <Link href={pageHref(currentPage - 1)} className="rounded border border-slate-200 bg-white px-5 py-3 text-sm font-black">← 前へ</Link>}
      <span className="text-xs font-bold text-slate-400">{currentPage} / {totalPages}</span>
      {currentPage < totalPages && <Link href={pageHref(currentPage + 1)} className="rounded bg-slate-950 px-5 py-3 text-sm font-black text-white hover:bg-pink-600">次のページ →</Link>}
    </nav>}
  </section>;
}
