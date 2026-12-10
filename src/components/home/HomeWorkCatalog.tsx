"use client";

import Link from "next/link";
import type { Work } from "@/types/work";
import type { FanzaAmateurHomeCard } from "@/lib/dmm/fanzaAmateurCatalog";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import FanzaStyleWorkCard from "@/components/catalog/FanzaStyleWorkCard";
import FanzaAmateurTopCard from "@/components/catalog/FanzaAmateurTopCard";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";
import { useHomeCatalogFilter, type HomeCatalogFilter } from "@/components/home/HomeCatalogFilter";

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

type MoreLink = { href: string; label: string };

function MoreCard({ links, spanFullRow = false }: { links: MoreLink[]; spanFullRow?: boolean }) {
  return (
    <div className={`flex h-full min-h-[220px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-pink-200 bg-white p-4 text-center text-pink-700 shadow-sm ${spanFullRow ? "col-span-2" : ""} md:hidden`}>
      {links.map((link) => (
        <Link key={link.href} href={link.href} className="flex min-h-11 w-full items-center justify-center gap-1 rounded-lg bg-pink-50 px-2 text-base font-black transition hover:bg-pink-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500">
          {link.label}<span aria-hidden="true" className="text-xl leading-none">→</span>
        </Link>
      ))}
    </div>
  );
}

function CatalogSection({
  title, eyebrow, links, entryGroups, filter, priceInsightsByWorkId, itemListName,
  hideChart = false, showRecordedLow = false, tone = "slate",
}: {
  title: string;
  eyebrow: string;
  links: MoreLink[];
  entryGroups: Entry[][];
  filter: HomeCatalogFilter;
  priceInsightsByWorkId: ReadonlyMap<number, HomePriceInsightWork>;
  itemListName: string;
  hideChart?: boolean;
  showRecordedLow?: boolean;
  tone?: "white" | "slate";
}) {
  const entries = entryGroups.flat().slice(0, 5);
  const desktopLinks = links.map((link) => ({
    ...link,
    label: filter === "all" ? link.label : "もっと見る",
  }));
  const showRank = itemListName !== "home-new";
  return (
    <section className={tone === "slate" ? "bg-slate-50 py-16" : "bg-white py-16"}>
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow={eyebrow} title={title} actions={desktopLinks} hideMoreOnMobile />
        {entries.length ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {entries.map((entry, index) => (
              <div key={entry.channel === "fanza" ? `fanza-${entry.item.id}` : `amateur-${entry.item.item.content_id}`} className={index === 4 ? "md:max-xl:hidden" : "min-w-0"}>
                {entry.channel === "fanza" ? (
                  <FanzaStyleWorkCard
                    work={entry.item}
                    sourcePage="home"
                    itemListName={itemListName}
                    rank={filter !== "all" && showRank ? index + 1 : undefined}
                    insight={priceInsightsByWorkId.get(entry.item.id)}
                    showChart={!hideChart}
                    homeLayout
                    compactMobile
                    sourceLabel={filter === "all" ? "FANZA作品" : undefined}
                  />
                ) : (
                  <FanzaAmateurTopCard
                    card={entry.item}
                    showChart={!hideChart}
                    showRank={filter !== "all" && showRank}
                    rankOverride={index + 1}
                    showRecordedLow={showRecordedLow}
                    sourcePage="amateur"
                    homeLayout
                    compactMobile
                    sourceLabel={filter === "all" ? "FANZA素人" : undefined}
                  />
                )}
              </div>
            ))}
            <MoreCard links={links} spanFullRow={entries.length % 2 === 0} />
          </div>
        ) : <p className="text-base text-slate-600">作品を取得中です。</p>}
      </div>
    </section>
  );
}

export default function HomeWorkCatalog({
  saleWorks, amateurCampaignCards, newWorks, amateurLatestCards, rankingWorks, amateurPopularCards, vrWorks, priceInsights,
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
  const showFanza = filter !== "amateur";
  const showAmateur = filter !== "fanza";
  const saleGroups = [
    ...(showFanza ? [saleWorks.map((item, position) => ({ channel: "fanza" as const, item, position }))] : []),
    ...(showAmateur ? [amateurCampaignCards.map((item, position) => ({ channel: "amateur" as const, item, position }))] : []),
  ];
  const newestGroups = [
    ...(showFanza ? [newWorks.map((item, position) => ({ channel: "fanza" as const, item, position }))] : []),
    ...(showAmateur ? [amateurLatestCards.map((item, position) => ({ channel: "amateur" as const, item, position }))] : []),
  ];
  const rankingGroups = [
    ...(showFanza ? [rankingWorks.map((item, position) => ({ channel: "fanza" as const, item, position }))] : []),
    ...(showAmateur ? [amateurPopularCards.map((item, position) => ({ channel: "amateur" as const, item, position }))] : []),
  ];
  const vrGroups = [vrWorks.map((item, position) => ({ channel: "fanza" as const, item, position }))];
  const allLinks = (normal: string, amateur: string): MoreLink[] => filter === "all"
    ? [{ href: normal, label: "FANZA作品で見る" }, { href: amateur, label: "素人作品で見る" }]
    : [{ href: filter === "amateur" ? amateur : normal, label: "もっと見る" }];

  return (
    <>
      <div className="bg-slate-900 py-3">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8"><p className="text-base font-black tracking-wide text-white">{filter === "all" ? "すべての作品" : filter === "fanza" ? "FANZA作品" : "素人作品"}</p></div>
      </div>
      <CatalogSection title="セールの人気順" eyebrow="SALE RANKING" links={allLinks("/sale?sort=popular", "/amateur/sale")} entryGroups={saleGroups} filter={filter} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-sale" showRecordedLow />
      <CatalogSection title="新着作品" eyebrow="NEW RELEASES" links={allLinks("/new", "/amateur/search")} entryGroups={newestGroups} filter={filter} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-new" hideChart tone="white" />
      <CatalogSection title="注目ランキング" eyebrow="RANKING" links={allLinks("/ranking", "/amateur/search?sort=rank")} entryGroups={rankingGroups} filter={filter} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-ranking" tone="white" />
      {showFanza && (
        <CatalogSection
          title="VR人気ランキング"
          eyebrow="VR × 人気 × レビュー"
          links={[{ href: "/ranking/vr", label: "もっと見る" }]}
          entryGroups={vrGroups}
          filter={filter}
          priceInsightsByWorkId={priceInsightsByWorkId}
          itemListName="home-vr-ranking"
          tone="slate"
        />
      )}
    </>
  );
}
