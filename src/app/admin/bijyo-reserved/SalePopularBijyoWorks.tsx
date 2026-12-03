'use client';

import { useState } from "react";
import type { BijyoSalePopularWork } from "@/lib/bijyoReservedWorkflow";
import { BijyoReservedWorkCard } from "./BijyoReservedWorkCard";
import { UPCOMING_RELEASE_INITIAL_LIMIT, UPCOMING_RELEASE_PAGE_SIZE, visibleUpcomingReleaseCount } from "./ui";

export function SalePopularBijyoWorks({ works }: { works: BijyoSalePopularWork[] }) {
  const [visibleCount, setVisibleCount] = useState(UPCOMING_RELEASE_INITIAL_LIMIT);
  const visibleWorks = works.slice(0, visibleUpcomingReleaseCount(works.length, visibleCount));
  const hasMore = visibleWorks.length < works.length;

  return <section id="sale-popular" className="mt-8 scroll-mt-6 rounded-2xl border border-amber-800 bg-zinc-900 p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-black">セール品 人気TOP100</h2><p className="mt-1 text-sm text-zinc-400">現在セール中の作品を、公開中のセール一覧と同じ人気順で最大100件表示します。Bijyoアカウントで追加済み・投稿済み・スキップ済み・除外済みの作品は除いています。</p><p className="mt-1 text-xs text-zinc-500">公式サンプル動画があり、終了日時を確認できる作品が対象です。手動追加すると、作品タイトルの下にセール終了日時を入れた本文を作成します。</p></div><span className="rounded-full border border-amber-700 px-3 py-1 text-xs font-black text-amber-200">{works.length}件</span></div>
    <div className="mt-4 grid gap-3">{visibleWorks.map((work) => <BijyoReservedWorkCard key={work.id} work={work} />)}</div>
    {!works.length && <p className="p-6 text-sm text-zinc-500">対象作品はありません。</p>}
    {hasMore && <div className="mt-5 flex justify-center"><button type="button" onClick={() => setVisibleCount((current) => current + UPCOMING_RELEASE_PAGE_SIZE)} className="rounded-lg border border-amber-700 px-4 py-2 text-sm font-black text-amber-200 hover:bg-amber-950/50">もっと見る（残り{works.length - visibleWorks.length}件）</button></div>}
  </section>;
}
