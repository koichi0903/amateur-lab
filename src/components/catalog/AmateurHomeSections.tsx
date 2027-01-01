import Link from "next/link";
import FanzaAmateurTopCard from "@/components/catalog/FanzaAmateurTopCard";
import type { FanzaAmateurHomeCard } from "@/lib/dmm/fanzaAmateurCatalog";
import { Heart, Sparkles } from "lucide-react";

function priceFromText(value?: string | null) {
  const digits = value?.match(/[0-9]+/)?.[0];
  return digits ? Number(digits) : null;
}

function WorkShelf({
  eyebrow,
  title,
  href,
  cards,
  emptyText,
}: {
  eyebrow: string;
  title: string;
  href: string;
  cards: FanzaAmateurHomeCard[];
  emptyText: string;
}) {
  return (
    <section className="mx-auto mt-12 max-w-[1500px] px-4 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-black text-pink-700">{eyebrow}</p>
          <h2 className="mt-2 text-2xl font-black sm:text-3xl">{title}</h2>
        </div>
        <Link prefetch={href === "/amateur/search" || href.startsWith("/amateur/search?") ? false : undefined} href={href} className="shrink-0 text-sm font-black text-pink-700 hover:underline">
          もっと見る →
        </Link>
      </div>
      {cards.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {cards.map((card, index) => <FanzaAmateurTopCard key={`${card.item.content_id}-${index}`} card={card} showChart={eyebrow !== "NEW RELEASES"} />)}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          {emptyText}
        </div>
      )}
    </section>
  );
}

export default function AmateurHomeSections({
  sections,
}: {
  sections: {
    popular: FanzaAmateurHomeCard[];
    latest: FanzaAmateurHomeCard[];
    campaign: FanzaAmateurHomeCard[];
    totalCount: number;
  };
}) {
  const salePrices = sections.campaign.flatMap(({ item }) => item.currentPrice != null && item.currentPrice > 0 ? [item.currentPrice] : []);
  const discounts = sections.campaign.flatMap(({ item }) => {
    const currentPrice = item.currentPrice;
    const listPrice = priceFromText(item.prices?.list_price);
    return currentPrice != null && listPrice != null && listPrice > currentPrice
      ? [Math.round((1 - currentPrice / listPrice) * 100)]
      : [];
  });
  return (
    <>
      {sections.campaign.length > 0 && <section aria-label="セール棚の集計" className="mx-auto mt-3 max-w-[1500px] px-4 sm:px-6 lg:px-8">
        <dl className="grid grid-cols-2 gap-2 rounded-xl border border-rose-200 bg-white p-3 sm:grid-cols-3">
          <div className="rounded-lg bg-rose-50 p-3"><dt className="text-xs font-bold text-rose-700">セール棚掲載</dt><dd className="mt-1 text-lg font-black">{sections.campaign.length}本</dd></div>
          {discounts.length > 0 && <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs font-bold text-slate-500">最大割引</dt><dd className="mt-1 text-lg font-black">{Math.max(...discounts)}%OFF</dd></div>}
          {salePrices.length > 0 && <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs font-bold text-slate-500">最安</dt><dd className="mt-1 text-lg font-black">¥{Math.min(...salePrices).toLocaleString("ja-JP")}</dd></div>}
        </dl>
      </section>}
      <WorkShelf eyebrow="POPULAR RANKING" title="人気順" href="/amateur/search?sort=rank" cards={sections.popular} emptyText="人気作品を取得できませんでした。" />
      <WorkShelf eyebrow="SALE RANKING" title="セールの人気順" href="/amateur/sale" cards={sections.campaign} emptyText="現在、APIで確認できるセール作品はありません。" />
      <WorkShelf eyebrow="NEW RELEASES" title="新着作品" href="/amateur/search" cards={sections.latest} emptyText="現在表示できる新着作品はありません。" />
      <section className="mx-auto mt-12 max-w-[1500px] px-4 pb-16 text-center sm:px-6 lg:px-8">
        <p className="text-sm text-slate-600">素人作品 {sections.totalCount.toLocaleString("ja-JP")}{sections.totalCount >= 50_000 ? "+" : ""} 件を保存しています</p>
        <Link prefetch={false} href="/amateur/search" className="mt-4 inline-flex min-h-12 items-center justify-center rounded-full bg-slate-950 px-8 text-sm font-black text-white transition hover:bg-pink-600">
          素人作品をすべて検索する
        </Link>
      </section>
      <section className="mx-auto mt-2 max-w-[1500px] px-4 pb-12 sm:px-6 lg:px-8">
        <details className="rounded-xl border border-slate-200 bg-white px-4 text-base text-slate-900">
          <summary className="min-h-11 cursor-pointer py-3 font-black">使い方ガイド</summary>
          <div className="mt-2 grid gap-5 pb-4 lg:grid-cols-2 lg:gap-10">
            <div className="flex items-center gap-3 text-base font-bold text-slate-700"><Heart size={19} className="shrink-0 text-pink-600" />気になった作品のハートをタップしてお気に入りに保存できます</div>
            <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3 text-base font-bold text-slate-700"><Sparkles size={19} className="shrink-0 text-violet-600" /><span><strong>好み発掘</strong>がお気に入りを分析して、あなたの好みの作品をおすすめします</span></div><Link href="/amateur/personal-pick" className="shrink-0 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-black text-white transition hover:bg-violet-700">✦ 好みを発掘する</Link></div>
          </div>
        </details>
      </section>
    </>
  );
}
