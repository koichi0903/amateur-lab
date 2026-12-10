import type { Work } from "@/types/work";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import FanzaStyleWorkCard from "@/components/catalog/FanzaStyleWorkCard";
import FanzaAmateurTopCard from "@/components/catalog/FanzaAmateurTopCard";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";
import type { FanzaAmateurHomeCard } from "@/lib/dmm/fanzaAmateurCatalog";

export function SaleSection({ works, priceInsightsByWorkId }: { works: Work[]; priceInsightsByWorkId?: ReadonlyMap<number, HomePriceInsightWork> }) {
  const visibleWorks = works.slice(0, 5);
  return (
    <section className="bg-slate-50 py-16">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow="SALE RANKING" title="セールの人気順" href="/sale" />
        {visibleWorks.length ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
            {visibleWorks.map((work, index) => (
              <div key={work.id} className={index === 4 ? "md:max-xl:hidden" : "min-w-0"}>
                <FanzaStyleWorkCard work={work} sourcePage="home" itemListName="home-sale" rank={index + 1} insight={priceInsightsByWorkId?.get(work.id)} homeLayout />
              </div>
            ))}
          </div>
        ) : <p className="text-base text-slate-600">セール作品を取得中です。</p>}
      </div>
    </section>
  );
}

export function NewSection({ works, priceInsightsByWorkId }: { works: Work[]; priceInsightsByWorkId?: ReadonlyMap<number, HomePriceInsightWork> }) {
  const visibleWorks = works.slice(0, 5);
  return (
    <section className="bg-slate-50 py-16">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow="NEW RELEASES" title="新着作品" href="/new" />
        {visibleWorks.length ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
            {visibleWorks.map((work, index) => (
              <div key={work.id} className={index === 4 ? "md:max-xl:hidden" : "min-w-0"}>
                <FanzaStyleWorkCard work={work} sourcePage="new" itemListName="home-new" rank={index + 1} insight={priceInsightsByWorkId?.get(work.id)} showChart={false} homeLayout />
              </div>
            ))}
          </div>
        ) : <p className="text-base text-slate-600">新着作品を取得中です。</p>}
      </div>
    </section>
  );
}

export function AmateurSaleSection({ cards }: { cards: FanzaAmateurHomeCard[] }) {
  const visibleCards = cards.slice(0, 5);
  return (
    <section className="bg-white py-16">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow="FANZA AMATEUR SALE" title="素人のセール人気順" href="/amateur" />
        {visibleCards.length ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
            {visibleCards.map((card, index) => (
              <div key={card.item.content_id} className={index === 4 ? "md:max-xl:hidden" : "min-w-0"}>
                <FanzaAmateurTopCard card={card} showRank={false} showRecordedLow sourcePage="amateur" homeLayout />
              </div>
            ))}
          </div>
        ) : <p className="text-base text-slate-600">素人のセール作品を取得中です。</p>}
      </div>
    </section>
  );
}
