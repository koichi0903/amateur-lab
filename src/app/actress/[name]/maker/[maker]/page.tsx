import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/layout/Header";
import FanzaStyleWorkCard from "@/components/catalog/FanzaStyleWorkCard";
import FanzaAmateurTopCard from "@/components/catalog/FanzaAmateurTopCard";
import { getActressMakerHubPage } from "@/lib/catalog/actressMakerHubs";
import { pageMetadata } from "@/lib/seo";

type PageParams = { params: Promise<{ name: string; maker: string }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const { name, maker } = await params;
  const actressName = decodeURIComponent(name);
  const makerName = decodeURIComponent(maker);
  const page = await getActressMakerHubPage(actressName, makerName);
  if (!page) return pageMetadata({ title: `${actressName} ${makerName}の出演作品`, description: "", canonical: `/actress/${encodeURIComponent(actressName)}/maker/${encodeURIComponent(makerName)}`, robots: { index: false, follow: true } });
  return pageMetadata({
    title: `${actressName} × ${makerName}の作品一覧（${page.works.length}作品） | 発掘ラボ`,
    description: `${actressName}が出演する${makerName}の作品${page.works.length}件を、通常作品と素人作品から掲載。`,
    canonical: `/actress/${encodeURIComponent(actressName)}/maker/${encodeURIComponent(makerName)}`,
  });
}

export default async function ActressMakerHubPage({ params }: PageParams) {
  const { name, maker } = await params;
  const actressName = decodeURIComponent(name);
  const makerName = decodeURIComponent(maker);
  const result = await getActressMakerHubPage(actressName, makerName);
  if (!result) notFound();

  const now = new Date().toISOString();
  const start = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  const otherHubs = result.hubs.filter(({ maker: otherMaker }) => otherMaker !== makerName);
  return <><Header /><main className="min-h-screen bg-[#f8fafc] text-slate-950"><div className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
    <nav aria-label="パンくずリスト" className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-500"><Link href={`/actress/${encodeURIComponent(actressName)}`} className="hover:text-pink-700">{actressName}の女優ページ</Link><span aria-hidden="true">/</span><span className="text-slate-800">{makerName}</span></nav>
    <header className="mt-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><p className="text-sm font-bold text-pink-700">女優 × メーカー</p><h1 className="mt-2 text-2xl font-black sm:text-4xl">{actressName} × {makerName}の作品</h1><p className="mt-3 text-sm text-slate-600">{result.works.length.toLocaleString("ja-JP")}作品</p></header>
    {otherHubs.length > 0 && <nav aria-label={`${actressName}の他のメーカー別作品`} className="mt-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="font-black">他のメーカー</h2><ul className="mt-3 flex flex-wrap gap-2">{otherHubs.map(({ maker: otherMaker, count, href }) => <li key={otherMaker}><Link prefetch={/^\/actress\/[^/?#]+\/maker\/[^/?#]+$/.test(href) ? false : undefined} href={href} className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:border-pink-300 hover:text-pink-700">{otherMaker}<span className="text-xs text-slate-500">{count}作品</span></Link></li>)}</ul></nav>}
    <section aria-label={`${actressName}の${makerName}作品`} className="mt-6 grid max-w-[1500px] grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{result.works.map((entry) => entry.kind === "regular"
      ? <div key={entry.key} className="min-w-0"><span className="mb-1 inline-flex rounded bg-sky-100 px-2 py-1 text-[10px] font-black text-sky-800">FANZA通常</span><FanzaStyleWorkCard work={entry.work} sourcePage="actress" showChart={false} showScheduledRelease /></div>
      : <div key={entry.key} className="min-w-0"><span className="mb-1 inline-flex rounded bg-pink-100 px-2 py-1 text-[10px] font-black text-pink-800">FANZA素人</span><FanzaAmateurTopCard card={{ item: entry.item, priceHistory: [], priceWindowStartAt: start, priceWindowEndAt: now, lowestObservedPrice: null }} showChart={false} showRank={false} sourcePage="amateur_detail" showScheduledRelease /></div>)}</section>
  </div></main></>;
}
