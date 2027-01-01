import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/layout/Header";
import { ACTRESS_DIRECTORY_ROWS, getActressDirectoryRow, getActressNameDirectory } from "@/lib/catalog/actressNameDirectory";
import { pageMetadata } from "@/lib/seo";

export const revalidate = false;
export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return ACTRESS_DIRECTORY_ROWS.map(({ id }) => ({ row: id }));
}

export async function generateMetadata({ params }: { params: Promise<{ row: string }> }): Promise<Metadata> {
  const { row: rowId } = await params;
  const definition = ACTRESS_DIRECTORY_ROWS.find((row) => row.id === rowId);
  if (!definition) return {};
  return pageMetadata({
    title: `${definition.label}から女優名を探す | 発掘LAB`,
    description: `${definition.label}の読みで始まる女優・出演者のプロフィール一覧です。`,
    canonical: `/actress-index/${definition.id}`,
  });
}

export default async function ActressIndexRowPage({ params }: { params: Promise<{ row: string }> }) {
  const { row: rowId } = await params;
  const rows = await getActressNameDirectory();
  const row = getActressDirectoryRow(rows, rowId);
  if (!row) notFound();
  const rowPosition = rows.findIndex((item) => item.id === row.id);
  const prev = rows[rowPosition - 1];
  const next = rows[rowPosition + 1];
  return <><Header /><main className="min-h-screen bg-[#f8fafc] text-slate-950">
    <section className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 sm:py-10">
        <Link href="/actress-index" className="text-xs font-bold text-slate-500 hover:text-pink-600">女優名索引 / 五十音</Link>
        <h1 className="mt-3 text-3xl font-black sm:text-4xl">{row.label}の女優・出演者</h1>
        <p className="mt-2 text-sm text-slate-600">{row.entries.length.toLocaleString("ja-JP")} 名。読みの順に表示しています。</p>
      </div>
    </section>
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:py-12">
      <nav aria-label="五十音の行" className="mb-6 flex flex-wrap gap-2">
        {rows.map((item) => <Link prefetch={false} key={item.id} href={`/actress-index/${item.id}`} aria-current={item.id === row.id ? "page" : undefined} className={`rounded-full border px-3 py-1.5 text-sm font-bold ${item.id === row.id ? "border-pink-600 bg-pink-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-pink-300 hover:text-pink-600"}`}>{item.label}</Link>)}
      </nav>
      {row.entries.length ? <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {row.entries.map((entry) => <li key={entry.href} className="min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <Link href={entry.href} className="font-bold text-pink-700 hover:underline">{entry.name}</Link>
          {entry.ruby && <span className="ml-2 text-sm text-slate-500">{entry.ruby}</span>}
        </li>)}
      </ul> : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">この行に該当する名前はありません。</p>}
      <nav aria-label="前後の行" className="mt-10 flex items-center justify-between gap-4 border-t border-slate-200 pt-5">
        {prev ? <Link prefetch={false} href={`/actress-index/${prev.id}`} className="font-bold text-pink-700 hover:underline">← {prev.label}</Link> : <span />}
        <Link href="/actress-index" className="text-sm font-bold text-slate-600 hover:text-pink-600">五十音索引へ</Link>
        {next ? <Link prefetch={false} href={`/actress-index/${next.id}`} className="font-bold text-pink-700 hover:underline">{next.label} →</Link> : <span />}
      </nav>
    </div>
  </main></>;
}
