import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/layout/Header";
import { ACTRESS_DIRECTORY_ROWS, getActressNameDirectory } from "@/lib/catalog/actressNameDirectory";
import { pageMetadata } from "@/lib/seo";

export const revalidate = false;
export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "女優名を読みから探す | 発掘LAB",
  description: "五十音からFANZA女優・出演者のプロフィールを探せる一覧です。",
  canonical: "/actress-index",
});

export default async function ActressIndexHubPage() {
  const rows = await getActressNameDirectory();
  const total = rows.reduce((sum, row) => sum + row.entries.length, 0);
  return <><Header /><main className="min-h-screen bg-[#f8fafc] text-slate-950">
    <section className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 sm:py-14">
        <p className="text-xs font-black tracking-[0.18em] text-pink-600">ACTRESS INDEX</p>
        <h1 className="mt-2 text-3xl font-black sm:text-5xl">女優名を読みから探す</h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-600">五十音の行を選ぶと、その読みで始まる女優・出演者の一覧が開きます。名前の読みが登録されている場合は、名前とあわせて表示します。</p>
        <p className="mt-2 text-xs text-slate-500">掲載 {total.toLocaleString("ja-JP")} 名</p>
      </div>
    </section>
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:py-12">
      <nav aria-label="五十音の行" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {ACTRESS_DIRECTORY_ROWS.map((definition) => {
          const row = rows.find((item) => item.id === definition.id)!;
          return <Link prefetch={false} key={row.id} href={`/actress-index/${row.id}`} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-pink-300 hover:shadow-md">
            <span className="text-xl font-black">{row.label}</span>
            <span className="mt-1 block text-sm text-slate-500">{row.entries.length.toLocaleString("ja-JP")} 名</span>
          </Link>;
        })}
      </nav>
    </div>
  </main></>;
}
