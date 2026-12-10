import type { Work } from "@/types/work";
import type { HomePriceInsightWork } from "@/lib/getHomePriceInsights";
import FanzaStyleWorkCard from "@/components/catalog/FanzaStyleWorkCard";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";

export default function RankingSection({
  works,
  priceInsightsByWorkId,
  title = "注目ランキング",
  moreHref = "/ranking",
  eyebrow = "RANKING",
  tone = "white",
}: {
  works: Work[];
  priceInsightsByWorkId?: ReadonlyMap<number, HomePriceInsightWork>;
  title?: string;
  moreHref?: string;
  eyebrow?: string;
  tone?: "white" | "slate";
}) {
  const visibleWorks = works.slice(0, 5);
  return (
    <section className={tone === "slate" ? "bg-slate-50 py-16" : "bg-white py-16"}>
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow={eyebrow} title={title} href={moreHref} />
        <p className="mb-6 text-base leading-7 text-slate-700">FANZA順位・前回観測からの上昇幅・レビュー数で選定しています。</p>
        {visibleWorks.length ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
            {visibleWorks.map((work, index) => <div key={work.id} className={index === 4 ? "md:max-xl:hidden" : "min-w-0"}><FanzaStyleWorkCard key={work.id} work={work} sourcePage="home" itemListName={title === "注目ランキング" ? "home-ranking" : title === "VR人気ランキング" ? "home-vr-ranking" : "home-ranking"} rank={index + 1} insight={priceInsightsByWorkId?.get(work.id)} homeLayout /></div>)}
          </div>
        ) : (
          <p className="text-base text-slate-600">作品を取得中です。</p>
        )}
      </div>
    </section>
  );
}
