"use client";

import Link from "next/link";
import type { Work } from "@/types/work";
import type { FanzaAmateurHomeCard } from "@/lib/dmm/fanzaAmateurCatalog";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import FanzaStyleWorkCard from "@/components/catalog/FanzaStyleWorkCard";
import FanzaAmateurTopCard from "@/components/catalog/FanzaAmateurTopCard";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";
import { useHomeCatalogFilter, type HomeCatalogFilter } from "@/components/home/HomeCatalogFilter";

function MoreCard({ href, spanFullRow = false }: { href: string; spanFullRow?: boolean }) {
  return (
    <Link href={href} className={`group flex h-full min-h-[220px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-pink-200 bg-white p-4 text-center text-pink-700 shadow-sm transition hover:border-pink-400 hover:bg-pink-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 ${spanFullRow ? "col-span-2" : ""} md:hidden`}>
      <span className="text-base font-black">もっと見る</span>
      <span aria-hidden="true" className="text-2xl leading-none transition-transform group-hover:translate-x-1">→</span>
    </Link>
  );
}

type Entry =
  | { channel: "fanza"; item: Work; position: number }
  | { channel: "amateur"; item: FanzaAmateurHomeCard; position: number };

function mergeRanked(normal: Work[], amateur: FanzaAmateurHomeCard[]): Entry[] {
  return [
    ...normal.map((item, position) => ({ channel: "fanza" as const, item, position })),
    ...amateur.map((item, position) => ({ channel: "amateur" as const, item, position })),
  ].sort((a, b) => a.position - b.position || (a.channel === b.channel ? 0 : a.channel === "fanza" ? -1 : 1));
}

function mergeNewest(normal: Work[], amateur: FanzaAmateurHomeCard[]): Entry[] {
  return [
    ...normal.map((item, position) => ({ channel: "fanza" as const, item, position })),
    ...amateur.map((item, position) => ({ channel: "amateur" as const, item, position })),
  ].sort((a, b) => {
    const aDate = a.channel === "fanza" ? (a.item.release_date ?? a.item.product_release_date ?? "") : (a.item.item.date ?? "");
    const bDate = b.channel === "fanza" ? (b.item.release_date ?? b.item.product_release_date ?? "") : (b.item.item.date ?? "");
    return bDate.localeCompare(aDate) || (a.channel === b.channel ? a.position - b.position : a.channel === "fanza" ? -1 : 1);
  });
}

function CatalogSection({
  title,
  eyebrow,
  href,
  entries,
  filter,
  priceInsightsByWorkId,
  itemListName,
  hideChart = false,
  showRecordedLow = false,
  tone = "slate",
}: {
  title: string;
  eyebrow: string;
  href: string;
  entries: Entry[];
  filter: HomeCatalogFilter;
  priceInsightsByWorkId: ReadonlyMap<number, HomePriceInsightWork>;
  itemListName: string;
  hideChart?: boolean;
  showRecordedLow?: boolean;
  tone?: "white" | "slate";
}) {
  const visibleEntries = entries.slice(0, 5);
  return (
    <section className={tone === "slate" ? "bg-slate-50 py-16" : "bg-white py-16"}>
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow={eyebrow} title={title} href={href} hideMoreOnMobile />
        {visibleEntries.length ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {visibleEntries.map((entry, index) => (
              <div key={entry.channel === "fanza" ? `fanza-${entry.item.id}` : `amateur-${entry.item.item.content_id}`} className={index === 4 ? "md:max-xl:hidden" : "min-w-0"}>
                {entry.channel === "fanza" ? (
                  <FanzaStyleWorkCard
                    work={entry.item}
                    sourcePage="home"
                    itemListName={itemListName}
                    rank={filter === "all" && itemListName !== "home-new" ? entry.position + 1 : index + 1}
                    insight={priceInsightsByWorkId.get(entry.item.id)}
                    showChart={!hideChart}
                    homeLayout
                    compactMobile
                    sourceLabel={filter === "all" ? "通常" : undefined}
                  />
                ) : (
                  <FanzaAmateurTopCard
                    card={entry.item}
                    showChart={!hideChart}
                    showRank={filter === "all" && itemListName !== "home-new"}
                    rankOverride={entry.position + 1}
                    showRecordedLow={showRecordedLow}
                    sourcePage="amateur"
                    homeLayout
                    compactMobile
                    sourceLabel={filter === "all" ? "素人" : undefined}
                  />
                )}
              </div>
            ))}
            <MoreCard href={href} spanFullRow={visibleEntries.length % 2 === 0} />
          </div>
        ) : <p className="text-base text-slate-600">作品を取得中です。</p>}
      </div>
    </section>
  );
}

export default function HomeWorkCatalog({
  saleWorks,
  amateurCampaignCards,
  newWorks,
  amateurLatestCards,
  rankingWorks,
  amateurPopularCards,
  vrWorks,
  priceInsights,
}: {
  saleWorks: Work[];
  amateurCampaignCards: FanzaAmateurHomeCard[];
  newWorks: Work[];
  amateurLatestCards: FanzaAmateurHomeCard[];
  rankingWorks: Work[];
  amateurPopularCards: FanzaAmateurHomeCard[];
  vrWorks: Work[];
  priceInsights: HomePriceInsightWork[];
}) {
  const { filter } = useHomeCatalogFilter();
  const priceInsightsByWorkId = new Map(priceInsights.map((work) => [work.id, work]));
  const normalOnly = filter === "fanza";
  const amateurOnly = filter === "amateur";
  const saleEntries = normalOnly
    ? mergeRanked(saleWorks, [])
    : amateurOnly
      ? mergeRanked([], amateurCampaignCards)
      : mergeRanked(saleWorks, amateurCampaignCards);
  const newestEntries = normalOnly
    ? mergeNewest(newWorks, [])
    : amateurOnly
      ? mergeNewest([], amateurLatestCards)
      : mergeNewest(newWorks, amateurLatestCards);
  const rankingEntries = normalOnly
    ? mergeRanked(rankingWorks, [])
    : amateurOnly
      ? mergeRanked([], amateurPopularCards)
      : mergeRanked(rankingWorks, amateurPopularCards);

  return (
    <>
      <CatalogSection title="セールの人気順" eyebrow="SALE RANKING" href={amateurOnly ? "/amateur/sale" : "/sale"} entries={saleEntries} filter={filter} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-sale" showRecordedLow />
      <CatalogSection title="新着作品" eyebrow="NEW RELEASES" href={amateurOnly ? "/amateur/search" : "/new"} entries={newestEntries} filter={filter} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-new" hideChart tone="white" />
      <CatalogSection title="注目ランキング" eyebrow="RANKING" href={amateurOnly ? "/amateur/search?sort=rank" : "/ranking"} entries={rankingEntries} filter={filter} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-ranking" tone="white" />
      {filter !== "amateur" && (
        <CatalogSection
          title="VR人気ランキング"
          eyebrow="VR × 人気 × レビュー"
          href="/vr"
          entries={mergeRanked(vrWorks, [])}
          filter={filter}
          priceInsightsByWorkId={priceInsightsByWorkId}
          itemListName="home-vr-ranking"
          tone="slate"
        />
      )}
    </>
  );
}
