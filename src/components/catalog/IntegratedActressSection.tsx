"server-only";

import { getIntegratedActressSummary } from "@/lib/catalog/integratedActresses";

function number(value: number | string | null | undefined) {
  return Number(value ?? 0).toLocaleString("ja-JP");
}

export default async function IntegratedActressSection({ actressName }: { actressName: string }) {
  let summary;
  try {
    summary = await getIntegratedActressSummary(actressName);
  } catch (error) {
    console.error("[integrated-actress] summary load failed", {
      actressName,
      message: error instanceof Error ? error.message : "unknown",
    });
    return <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">統合プロフィールの集計を読み込めませんでした。</p>;
  }
  if (!summary) return null;

  const totalWorks = Number(summary.regular_work_count) + Number(summary.amateur_work_count);
  return <section aria-label="通常・素人の統合集計" className="mt-6 rounded-xl border border-pink-200 bg-white p-4 shadow-sm sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-black uppercase tracking-wide text-pink-700">通常・素人 統合プロフィール</p><p className="mt-1 text-sm text-slate-600">確定リンクのある作品を、発売日の新しい順に1つの一覧へ掲載しています。</p></div>
      <p className="text-xs font-bold text-slate-500">通常 {number(summary.regular_work_count)}件 · 素人 {number(summary.amateur_work_count)}件</p>
    </div>
    <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs font-bold text-slate-500">全作品数</dt><dd className="mt-1 text-xl font-black">{number(totalWorks)}本</dd></div>
      <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs font-bold text-slate-500">セール中</dt><dd className="mt-1 text-xl font-black">{number(summary.sale_work_count)}本</dd></div>
      <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs font-bold text-slate-500">最安値タイ・更新</dt><dd className="mt-1 text-xl font-black">{number(summary.lowest_tie_or_update_count)}本</dd></div>
      <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs font-bold text-slate-500">最大割引</dt><dd className="mt-1 text-xl font-black">{number(summary.max_discount_rate)}%OFF</dd></div>
    </dl>
    <p className="mt-3 text-xs text-slate-500">集計は通常 {number(summary.regular_work_count)}件＋素人 {number(summary.amateur_work_count)}件＝計 {number(totalWorks)}件。価格履歴の観測件数はチャンネルごとに定義が異なるため、ここでは合算していません。</p>
  </section>;
}
