import type { Metadata } from "next";
import GenreIndexPage from "@/components/catalog/GenreIndexPage";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 86400;

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }): Promise<Metadata> {
  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  return pageMetadata({
    title: `${query ? `「${query}」のFANZAシリーズ検索結果` : "FANZAシリーズ検索｜登録作品数順に一覧"}${page > 1 ? ` ${page}ページ目` : ""} | 発掘LAB`,
    description: "FANZAシリーズを登録作品数の多い順・少ない順で一覧。気になるシリーズから作品を探せます。",
    canonical: query ? "/series" : `/series${page > 1 ? `?page=${page}` : ""}`,
    robots: query ? { index: false, follow: true } : undefined,
  });
}

export default function SeriesPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; sort?: string }> }) {
  return <GenreIndexPage kind="series" searchParams={searchParams} />;
}