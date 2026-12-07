"server-only";

import Link from "next/link";
import { getIntegratedActressNames } from "@/lib/catalog/integratedActresses";

export default async function IntegratedActressLinks({ actressNames }: { actressNames: string[] }) {
  const names = await getIntegratedActressNames(actressNames).catch((error) => {
    console.error("[integrated-actress] work-page links load failed", error instanceof Error ? error.message : "unknown");
    return [];
  });
  if (!names.length) return null;

  return (
    <aside className="mx-auto mt-4 max-w-[1500px] rounded-lg border border-pink-200 bg-pink-50 px-4 py-3 sm:px-6">
      <p className="text-xs font-black text-pink-800">通常・素人作品を横断して見る</p>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
        {names.map((name) => <Link key={name} href={`/actress/${encodeURIComponent(name)}`} className="text-sm font-bold text-pink-700 hover:underline">{name}の統合プロフィール</Link>)}
      </div>
    </aside>
  );
}
