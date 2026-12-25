import Link from "next/link";
import WorkImage from "@/components/home/WorkImage";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";
import type { HomeActressSaleWork } from "@/lib/getHomeActressSaleWorks";

const MAX_ACTRESSES = 5;

function rankActresses(works: HomeActressSaleWork[]) {
  const byName = new Map<string, { name: string; count: number; imageUrl: string | null }>();
  for (const work of works.slice(0, 20)) {
    const names = [...new Set((work.actress ?? "").split(" / ").map((name) => name.trim()).filter(Boolean))];
    for (const name of names) {
      const current = byName.get(name);
      if (current) current.count += 1;
      else byName.set(name, { name, count: 1, imageUrl: work.actress_image_urls[name] ?? null });
    }
  }
  return [...byName.values()].filter((item) => item.count >= 3)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ja"))
    .slice(0, MAX_ACTRESSES);
}

export default function HomeActressSaleSection({ works }: { works: HomeActressSaleWork[] }) {
  const ranked = rankActresses(works);

  if (ranked.length < 3) return null;

  return (
    <section className="bg-slate-50 py-16">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <HomeSectionHeader eyebrow="ACTRESS × PRICE HISTORY" title="今、セール作品が多い女優" href="/actress" />
        <p className="mb-6 text-base leading-7 text-slate-700">セール中の作品を女優ごとにご覧いただけます。</p>
        {ranked.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">現在表示できるセール作品はありません。</p>
        ) : <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {ranked.map(({ name, count, imageUrl }, index) => (
            <Link key={name} href={`/actress/${encodeURIComponent(name)}`} className={`grid min-w-0 grid-cols-[38%_minmax(0,1fr)] gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-pink-300 hover:shadow-md ${ranked.length % 2 === 1 && index === ranked.length - 1 ? "md:col-span-2 xl:col-span-1" : ""}`}>
              <div className="relative min-h-32 overflow-hidden rounded-lg bg-slate-100">
                {imageUrl ? <WorkImage src={imageUrl} alt={`${name}のプロフィール写真`} sizes="(max-width: 640px) 38vw, 180px" className="object-cover" /> : <span className="flex h-full items-center justify-center p-2 text-center text-[13px] font-bold text-slate-600">画像なし</span>}
                <span className="absolute left-2 top-2 rounded bg-white/95 px-2 py-1 text-[13px] font-black">{index + 1}位</span>
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] font-black text-slate-950">{name}</h3>
                <p className="mt-3 text-[13px] leading-5 text-slate-700">セール中の出演作品</p>
                <p className="text-base font-black text-pink-700">{count}本</p>
              </div>
            </Link>
          ))}
        </div>}
      </div>
    </section>
  );
}
