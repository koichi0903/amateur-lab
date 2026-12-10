import Link from "next/link";
import WorkImage from "@/components/home/WorkImage";
import { INTEGRATED_ACTRESS_PILOT_NAMES, getIntegratedActressSummary } from "@/lib/catalog/integratedActresses";
import { getActressProfiles } from "@/lib/catalog/actressProfiles";

export default async function HomeActressSaleSection() {
  const [summaries, profiles] = await Promise.all([
    Promise.all(INTEGRATED_ACTRESS_PILOT_NAMES.map(async (name) => ({ name, summary: await getIntegratedActressSummary(name).catch(() => null) }))),
    getActressProfiles([...INTEGRATED_ACTRESS_PILOT_NAMES]).catch(() => []),
  ]);
  const images = new Map(profiles.map((item) => [item.name, item.image_url_large ?? item.image_url_small]));
  const ranked = summaries
    .filter((item): item is typeof item & { summary: NonNullable<typeof item.summary> } => item.summary != null)
    .sort((a, b) => Number(b.summary.sale_work_count) + Number(b.summary.lowest_tie_or_update_count) - Number(a.summary.sale_work_count) - Number(a.summary.lowest_tie_or_update_count))
    .slice(0, 5);

  if (!ranked.length) return null;
  return <section className="mx-auto mt-12 max-w-[1500px] px-4 sm:px-6 lg:px-8">
    <div className="mb-5 flex items-end justify-between gap-3"><div><p className="text-xs font-black tracking-[.14em] text-pink-700">ACTRESS × PRICE HISTORY</p><h2 className="mt-1 text-xl font-black sm:text-2xl">今、セール・最安値記録が動いている女優</h2><p className="mt-1 text-xs text-slate-500">統合パイロット5名から、作品数を表示。全女優ランキングではありません。</p></div><Link href="/actress" className="shrink-0 text-xs font-black text-pink-700">女優一覧 →</Link></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {ranked.map(({ name, summary }, index) => <Link key={name} href={`/actress/${encodeURIComponent(name)}`} className="grid grid-cols-[96px_1fr] gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-pink-300 hover:shadow-md">
        <div className="relative h-28 overflow-hidden rounded-lg bg-slate-100"><WorkImage src={images.get(name) ?? null} alt={`${name}のプロフィール画像`} sizes="96px" className="object-cover" /><span className="absolute left-1 top-1 rounded bg-white/95 px-1.5 py-0.5 text-[10px] font-black">{index + 1}位</span></div>
        <div className="min-w-0"><h3 className="text-base font-black">{name}</h3><p className="mt-2 text-xs leading-5 text-slate-600">統合作品 { (Number(summary.regular_work_count) + Number(summary.amateur_work_count)).toLocaleString("ja-JP")}本</p><p className="text-xs leading-5 text-slate-600">セール中 {Number(summary.sale_work_count).toLocaleString("ja-JP")}本</p><p className="text-xs font-black leading-5 text-pink-700">最安値タイ・更新 {Number(summary.lowest_tie_or_update_count).toLocaleString("ja-JP")}本</p></div>
      </Link>)}
    </div>
  </section>;
}
