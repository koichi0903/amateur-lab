"use client";

import Link from "next/link";
import type { Work } from "@/types/work";
import type { FanzaAmateurHomeCard } from "@/lib/dmm/fanzaAmateurCatalog";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import FanzaStyleWorkCard from "@/components/catalog/FanzaStyleWorkCard";
import FanzaAmateurTopCard from "@/components/catalog/FanzaAmateurTopCard";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";

function MoreCard({ href, spanFullRow = false }: { href: string; spanFullRow?: boolean }) {
  return (
    <Link href={href} className={`group flex h-full min-h-[220px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-pink-200 bg-white p-4 text-center text-pink-700 shadow-sm transition hover:border-pink-400 hover:bg-pink-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 ${spanFullRow ? "col-span-2" : ""} md:hidden`}>
      <span className="text-base font-black">もっと見る</span>
      <span aria-hidden="true" className="text-2xl leading-none transition-transform group-hover:translate-x-1">→</span>
    </Link>
  );
}

function ChannelHeading({ children, amateur = false }: { children: string; amateur?: boolean }) {
  return (
    <div className={amateur ? "bg-pink-700 py-3" : "bg-slate-900 py-3"}>
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <p className="text-base font-black tracking-wide text-white">{children}</p>
      </div>
    </div>
  );
}

function CatalogSection({
  title, eyebrow, href, works, amateurCards, priceInsightsByWorkId, itemListName,
  hideChart = false, showRecordedLow = false, tone = "slate",
}: {
  title: string;
  eyebrow: string;
  href: string;
  works?: Work[];
  amateurCards?: FanzaAmateurHomeCard[];
  priceInsightsByWorkId: ReadonlyMap<number, HomePriceInsightWork>;
  itemListName: string;
  hideChart?: boolean;
  showRecordedLow?: boolean;
  tone?: "white" | "slate";
}) {
  const visibleWorks = works?.slice(0, 5) ?? [];
  const visibleAmateurCards = amateurCards?.slice(0, 5) ?? [];
  const visibleCount = works ? visibleWorks.length : visibleAmateurCards.length;
  return (
    <section className={tone === "slate" ? "bg-slate-50 py-16" : "bg-white py-16"}>
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow={eyebrow} title={title} href={href} hideMoreOnMobile />
        {visibleCount ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {works ? visibleWorks.map((work, index) => (
              <div key={work.id} className={index === 4 ? "md:max-xl:hidden" : "min-w-0"}>
                <FanzaStyleWorkCard
                  work={work}
                  sourcePage="home"
                  itemListName={itemListName}
                  rank={itemListName === "home-new" ? undefined : index + 1}
                  insight={priceInsightsByWorkId.get(work.id)}
                  showChart={!hideChart}
                  homeLayout
                  compactMobile
                />
              </div>
            )) : visibleAmateurCards.map((card, index) => (
              <div key={card.item.content_id} className={index === 4 ? "md:max-xl:hidden" : "min-w-0"}>
                <FanzaAmateurTopCard
                  card={card}
                  showChart={!hideChart}
                  showRank
                  rankOverride={index + 1}
                  showRecordedLow={showRecordedLow}
                  sourcePage="amateur"
                  homeLayout
                  compactMobile
                />
              </div>
            ))}
            <MoreCard href={href} spanFullRow={visibleCount % 2 === 0} />
          </div>
        ) : <p className="text-base text-slate-600">作品を取得中です。</p>}
      </div>
    </section>
  );
}

export default function HomeWorkCatalog({
  saleWorks, amateurCampaignCards, newWorks, rankingWorks, amateurPopularCards, vrWorks, priceInsights,
}: {
  saleWorks: Work[];
  amateurCampaignCards: FanzaAmateurHomeCard[];
  newWorks: Work[];
  rankingWorks: Work[];
  amateurPopularCards: FanzaAmateurHomeCard[];
  vrWorks: Work[];
  priceInsights: HomePriceInsightWork[];
}) {
  const priceInsightsByWorkId = new Map(priceInsights.map((work) => [work.id, work]));
  return (
    <>
      <ChannelHeading>FANZA作品</ChannelHeading>
      <CatalogSection title="セールの人気順" eyebrow="SALE RANKING" href="/sale?sort=popular" works={saleWorks} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-sale" showRecordedLow />
      <CatalogSection title="新着作品" eyebrow="NEW RELEASES" href="/new" works={newWorks} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-new" hideChart tone="white" />
      <CatalogSection title="注目ランキング" eyebrow="RANKING" href="/ranking" works={rankingWorks} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-ranking" tone="white" />
      <CatalogSection title="VR人気ランキング" eyebrow="VR × 人気 × レビュー" href="/ranking/vr" works={vrWorks} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-vr-ranking" tone="slate" />

      <ChannelHeading amateur>FANZA素人</ChannelHeading>
      <CatalogSection title="セールの人気順" eyebrow="SALE RANKING" href="/amateur/sale" amateurCards={amateurCampaignCards} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-amateur-sale" showRecordedLow tone="white" />
      <CatalogSection title="人気ランキング" eyebrow="POPULAR RANKING" href="/amateur/search?sort=rank" amateurCards={amateurPopularCards} priceInsightsByWorkId={priceInsightsByWorkId} itemListName="home-amateur-ranking" tone="slate" />
    </>
  );
}
