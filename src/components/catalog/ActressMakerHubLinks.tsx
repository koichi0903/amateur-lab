import Link from "next/link";
import { getActressMakerHubs } from "@/lib/catalog/actressMakerHubs";

export default async function ActressMakerHubLinks({ actressName }: { actressName: string }) {
  const hubs = await getActressMakerHubs(actressName);
  if (!hubs.length) return null;

  return <section aria-labelledby="actress-maker-hubs" className="mt-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
    <div className="mb-3 flex items-center gap-3"><span className="h-6 w-1 rounded bg-pink-500" /><h2 id="actress-maker-hubs" className="text-lg font-black">メーカー別の出演作品</h2></div>
    <p className="mb-4 text-sm text-slate-600">5作品以上あるメーカーの作品をまとめています。</p>
    <ul className="flex flex-wrap gap-2">
      {hubs.map(({ maker, count, href }) => <li key={maker}><Link href={href} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 transition hover:border-pink-300 hover:text-pink-700"><span>{maker}</span><span className="text-xs text-slate-500">{count}作品</span></Link></li>)}
    </ul>
  </section>;
}
