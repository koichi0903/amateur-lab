import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { amateurActressMetadata } from "@/components/catalog/AmateurActressDetailPage";
import { getCanonicalFanzaAmateurActressName } from "@/lib/dmm/fanzaAmateurCatalog";
import { getAmateurActressProfileHref } from "@/lib/catalog/integratedActresses";

export const revalidate = false;

export async function generateMetadata({ params }: { params: Promise<{ name: string; page: string }> }): Promise<Metadata> {
  const { name, page } = await params;
  return amateurActressMetadata(getCanonicalFanzaAmateurActressName(decodeURIComponent(name)), Math.max(1, Number.parseInt(page, 10) || 1));
}

export default async function AmateurActressPaginatedPage({ params }: { params: Promise<{ name: string; page: string }> }) {
  const { name, page } = await params;
  const pageNumber = Number.parseInt(page, 10);
  if (!Number.isInteger(pageNumber) || pageNumber < 1) notFound();
  const decodedName = decodeURIComponent(name);
  const canonicalName = getCanonicalFanzaAmateurActressName(decodedName);
  const href = await getAmateurActressProfileHref(canonicalName);
  permanentRedirect(`${href}${pageNumber > 1 ? `/page/${pageNumber}` : ""}`);
}

