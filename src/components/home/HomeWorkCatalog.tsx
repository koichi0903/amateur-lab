"use client";

import { useState } from "react";
import type { Work } from "@/types/work";
import type { FanzaAmateurHomeCard } from "@/lib/dmm/fanzaAmateurCatalog";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import FanzaStyleWorkCard from "@/components/catalog/FanzaStyleWorkCard";
import FanzaAmateurTopCard from "@/components/catalog/FanzaAmateurTopCard";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";

type Filter = "all" | "fanza" | "amateur";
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
  tone = "slate",
}: {
  title: string;
  eyebrow: string;
  href: string;
  entries: Entry[];
  filter: Filter;
  priceInsightsByWorkId: ReadonlyMap<number, HomePriceInsightWork>;
  itemListName: string;
  hideChart?: boolean;
  tone?: "white" | "slate";
}) {
  const visibleEntries = entries.slice(0, 5);
  return (
    <section className={tone === "slate" ? "bg-slate-50 py-16" : "bg-white py-16"}>
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow={eyebrow} title={title} href={href} />
        {visibleEntries.length ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
            {visibleEntries.map((entry, index) => (
              <div key={entry.channel === "fanza" ? `fanza-${entry.item.id}` : `amateur-${entry.item.item.content_id}`} className={index === 4 ? "md:max-xl:hidden" : "min-w-0"}>
                {entry.channel === "fanza" ? (
                  <FanzaStyleWorkCard
                    work={entry.item}
                    sourcePage="home"
                    itemListName={itemListName}
                    rank={index + 1}
                    insight={priceInsightsByWorkId.get(entry.item.id)}
                    showChart={!hideChart}
                    homeLayout
                    sourceLabel={filter === "all" ? "通常" : undefined}
                  />
                ) : (
                  <FanzaAmateurTopCard
                    card={entry.item}
                    showChart={!hideChart}
                    showRank={false}
                    showRecordedLow={false}
                    sourcePage="amateur"
                    homeLayout
                    sourceLabel={filter === "all" ? "素人" : undefined}
                  />
                )}
              </div>
            ))}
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
  const [filter, setFilter] = useState<Filter>("all");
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

  const tabs: Array<{ id: Filter; label: string }> = [
    { id: "all", label: "すべて" },
    { id: "fanza", label: "FANZA作品" },
    { id: "amateur", label: "素人作品" },
  ];
  return (
    <>
      <div className="bg-white pt-8">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div role="tablist" aria-label="作品表示" className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-4 py-2 text-sm font-black transition ${filter === tab.id ? "bg-white text-pink-700 shadow-sm" : "text-slate-500 hover:text-slate-900"}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <CatalogSection title="セールの人気順" eyebrow="SALE RANKING" href={amateurOnly ? "/amateur/sale" : "/sale"} entries={saleEntries} filter={filter} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-sale" />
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
