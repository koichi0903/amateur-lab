import Link from "next/link";
import WorkImage from "@/components/home/WorkImage";
import { getIntegratedActressStandardNames, getIntegratedActressSummary } from "@/lib/catalog/integratedActresses";
import { getActressProfiles } from "@/lib/catalog/actressProfiles";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";

export default async function HomeActressSaleSection() {
  const names = await getIntegratedActressStandardNames().catch(() => []);
  const [summaries, profiles] = await Promise.all([
    Promise.all(names.map(async (name) => ({ name, summary: await getIntegratedActressSummary(name).catch(() => null) }))),
    getActressProfiles(names).catch(() => []),
  ]);
  const images = new Map(profiles.map((item) => [item.name, item.image_url_large ?? item.image_url_small]));
  const order = new Map(summaries.map((item, index) => [item.name, index]));
  const ranked = [...summaries].sort((a, b) => {
    const aScore = a.summary ? Number(a.summary.sale_work_count) + Number(a.summary.lowest_tie_or_update_count) : -1;
    const bScore = b.summary ? Number(b.summary.sale_work_count) + Number(b.summary.lowest_tie_or_update_count) : -1;
    return bScore - aScore || (order.get(a.name) ?? 0) - (order.get(b.name) ?? 0);
  }).slice(0, 5);

  return (
    <section className="bg-slate-50 py-16">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow="ACTRESS × PRICE HISTORY" title="今、セール・最安値記録が動いている女優" href="/actress" nowrapPhrase="最安値記録" />
        <p className="mb-6 text-base leading-7 text-slate-700">確定リンクのある女優から、通常・素人の価格情報を集計しています。</p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {ranked.map(({ name, summary }, index) => (
            <Link key={name} href={`/actress/${encodeURIComponent(name)}`} className={`grid min-w-0 grid-cols-[38%_minmax(0,1fr)] gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-pink-300 hover:shadow-md ${ranked.length % 2 === 1 && index === ranked.length - 1 ? "md:col-span-2 xl:col-span-1" : ""}`}>
              <div className="relative min-h-32 overflow-hidden rounded-lg bg-slate-100">
                {images.get(name) ? <WorkImage src={images.get(name) ?? null} alt={`${name}のプロフィール画像`} sizes="(max-width: 640px) 38vw, 180px" className="object-cover" /> : <span className="flex h-full items-center justify-center p-2 text-center text-[13px] font-bold text-slate-600">顔写真未取得</span>}
                <span className="absolute left-2 top-2 rounded bg-white/95 px-2 py-1 text-[13px] font-black">{index + 1}位</span>
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] font-black text-slate-950">{name}</h3>
                <p className="mt-3 text-[13px] leading-5 text-slate-700">統合作品数</p>
                <p className="text-base font-black">{summary ? (Number(summary.regular_work_count) + Number(summary.amateur_work_count)).toLocaleString("ja-JP") + "本" : "集計待ち"}</p>
                <p className="mt-2 text-[13px] leading-5 text-slate-700">セール中</p>
                <p className="text-base font-black">{summary ? Number(summary.sale_work_count).toLocaleString("ja-JP") + "本" : "集計待ち"}</p>
                <p className="mt-2 text-[13px] leading-5 text-slate-700">最安値タイ・更新</p>
                <p className="text-base font-black text-pink-700">{summary ? Number(summary.lowest_tie_or_update_count).toLocaleString("ja-JP") + "本" : "集計待ち"}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
