"server-only";

import Link from "next/link";
import FanzaAmateurTopCard from "@/components/catalog/FanzaAmateurTopCard";
import { getFanzaAmateurActressWorks } from "@/lib/dmm/fanzaAmateurCatalog";
import { getIntegratedActressSummary } from "@/lib/catalog/integratedActresses";
import MiniPriceHistoryChart from "@/components/home/MiniPriceHistoryChart";

function number(value: number | string | null | undefined) {
  return Number(value ?? 0).toLocaleString("ja-JP");
}

function date(value: string | null) {
  return value ? value.slice(0, 10) : "未取得";
}

export default async function IntegratedActressSection({
  actressName,
}: {
  actressName: string;
}) {
  let summary;
  try {
    summary = await getIntegratedActressSummary(actressName);
  } catch (error) {
    console.error("[integrated-actress] summary load failed", {
      actressName,
      message: error instanceof Error ? error.message : "unknown",
    });
    return <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">素人側の統合データを読み込めませんでした。</p>;
  }
  if (!summary) return null;

  const amateurPage = await getFanzaAmateurActressWorks({
    name: actressName,
    page: 1,
    pageSize: 24,
    sort: "newest",
  }).catch((error) => {
    console.error("[integrated-actress] amateur works load failed", {
      actressName,
      message: error instanceof Error ? error.message : "unknown",
    });
    return null;
  });

  const totalWorks = Number(summary.regular_work_count) + Number(summary.amateur_work_count);
  const amateurPageHref = `/amateur/actress/${encodeURIComponent(actressName)}`;

  return (
    <section className="mt-6 rounded-xl border border-pink-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-wide text-pink-700">通常・素人 統合プロフィール</p>
          <p className="mt-1 text-sm text-slate-600">確定済みの素人出演照合を通常側プロフィールに結び付けています。</p>
        </div>
        <Link href={`/amateur/actress/${encodeURIComponent(actressName)}`} className="text-sm font-bold text-pink-700 hover:underline">素人側プロフィール</Link>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs font-bold text-slate-500">全作品数</dt><dd className="mt-1 text-xl font-black">{number(totalWorks)}本</dd></div>
        <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs font-bold text-slate-500">セール中</dt><dd className="mt-1 text-xl font-black">{number(summary.sale_work_count)}本</dd></div>
        <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs font-bold text-slate-500">最安値タイ・更新</dt><dd className="mt-1 text-xl font-black">{number(summary.lowest_tie_or_update_count)}本</dd></div>
        <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs font-bold text-slate-500">最大割引</dt><dd className="mt-1 text-xl font-black">{number(summary.max_discount_rate)}%OFF</dd></div>
      </dl>

      <div className="mt-4 rounded-lg bg-pink-50 p-3 text-xs leading-5 text-slate-700">
        <p className="font-black">価格の観測サマリー</p>
        <p className="mt-1">通常側：{number(summary.regular_history_work_count)}作品・{number(summary.regular_history_row_count)}件（{date(summary.regular_history_first_at)}〜{date(summary.regular_history_last_at)}）。素人側：{number(summary.amateur_history_work_count)}作品・{number(summary.amateur_history_row_count)}件（{date(summary.amateur_history_first_at)}〜{date(summary.amateur_history_last_at)}）。</p>
        <p className="mt-1 text-slate-500">最安値判定と価格観測は各作品側の保存履歴を使用します。両チャンネルの履歴定義が異なるため、観測件数は分けて表示しています。</p>
      </div>

      {amateurPage?.cards.some((card) => card.item.currentPrice != null && card.priceHistory.some((point) => !point.isCurrent)) && (
        <div className="mt-4 rounded-lg border border-slate-200 p-3 sm:p-4">
          <h3 className="text-sm font-black text-slate-900">素人作品の代表価格推移（直近90日）</h3>
          <p className="mt-1 text-xs leading-5 text-slate-500">確定照合された作品の先頭24件を対象に、API保存の代表価格を表示します。プラン別履歴が揃わないため、プランを分けたセール周期の推定には使いません。</p>
          <div className="mt-3 grid gap-3 lg:grid-cols-3">
            {amateurPage.cards
              .filter((card) => card.item.currentPrice != null && card.priceHistory.some((point) => !point.isCurrent))
              .slice(0, 3)
              .map((card) => {
                const current = card.item.currentPrice as number;
                const low = card.lowestObservedPrice ?? current;
                const gap = Math.max(0, current - low);
                return <article key={card.item.content_id} className="rounded-lg bg-slate-50 p-3">
                  <h4 className="line-clamp-2 min-h-10 text-xs font-black">{card.item.title}</h4>
                  <p className="mt-1 text-xs font-bold">現在 ¥{current.toLocaleString("ja-JP")} · 観測最安 ¥{low.toLocaleString("ja-JP")}{gap ? ` · 差 ¥${gap.toLocaleString("ja-JP")}` : " · 最安値タイ"}</p>
                  <div className="mt-2 rounded-md border border-slate-200 bg-white p-2"><MiniPriceHistoryChart points={card.priceHistory} windowStartAt={card.priceWindowStartAt} windowEndAt={card.priceWindowEndAt} lowPrice={low} currentPrice={current} variant="compact" /></div>
                  <p className="mt-1 text-[11px] text-slate-500">価格観測 {card.priceHistory.filter((point) => !point.isCurrent).length}件 · 代表価格</p>
                </article>;
              })}
          </div>
        </div>
      )}

      <div className="mt-6 flex items-center gap-2"><span className="h-6 w-1 rounded bg-pink-500" /><h2 className="text-lg font-black">FANZA素人の統合作品一覧</h2><span className="text-xs font-bold text-slate-500">({number(summary.amateur_work_count)}件)</span></div>
      {amateurPage?.cards.length ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {amateurPage.cards.map((card) => (
            <div key={card.item.content_id} className="min-w-0">
              <span className="mb-1 inline-flex rounded bg-pink-100 px-2 py-1 text-[10px] font-black text-pink-800">FANZA素人</span>
              <FanzaAmateurTopCard card={card} sourcePage="amateur_detail" showRecordedLow />
            </div>
          ))}
        </div>
      ) : <p className="mt-3 rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">このページ範囲の素人作品を表示できませんでした。</p>}

      {Number(summary.amateur_work_count) > 24 && <div className="mt-5 text-center"><Link href={amateurPageHref} className="inline-flex rounded bg-slate-950 px-5 py-3 text-sm font-black text-white">素人側の全作品を見る →</Link></div>}

      <p className="mt-4 text-xs text-slate-500">統合件数は、通常作品の作品IDと、出演者照合が確定した素人作品のcontent_idを別々に数えた合計です。</p>
    </section>
  );
}