import type { Metadata } from "next";
import GenreDetailPage from "@/components/catalog/GenreDetailPage";
import { catalogMetadata, decodeCatalogName } from "@/components/catalog/CatalogMetadata";

export const revalidate = 86400;
export const dynamic = "force-dynamic";

type PageParams = { name: string; page: string };
type PageProps = { params: Promise<PageParams>; searchParams: Promise<{ sort?: string }> };

function parseSort(value?: string) {
  return ["popular", "release-desc", "release-asc", "price-asc", "price-desc"].includes(value ?? "")
    ? value as "popular" | "release-desc" | "release-asc" | "price-asc" | "price-desc"
    : "popular";
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const [{ name, page }, query] = await Promise.all([params, searchParams]);
  return catalogMetadata("series", decodeCatalogName(name), Math.max(1, Number.parseInt(page, 10) || 1), query.sort);
}

export default async function SeriesPaginatedPage({ params, searchParams }: PageProps) {
  const [{ name, page }, query] = await Promise.all([params, searchParams]);
  return <GenreDetailPage kind="series" genreName={decodeCatalogName(name)} currentPage={Math.max(1, Number.parseInt(page, 10) || 1)} sort={parseSort(query.sort)} />;
}