import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { AmateurActressDetailPage, amateurActressMetadata } from "@/components/catalog/AmateurActressDetailPage";
import { getCanonicalFanzaAmateurActressName } from "@/lib/dmm/fanzaAmateurCatalog";
import { getIntegratedActressSummary, getAmateurActressProfileHref } from "@/lib/catalog/integratedActresses";

export const revalidate = false;

export async function generateMetadata({ params }: { params: Promise<{ name: string; page: string }> }): Promise<Metadata> {
  const { name, page } = await params;
  const canonicalName = getCanonicalFanzaAmateurActressName(decodeURIComponent(name));
  if (await getIntegratedActressSummary(canonicalName).catch(() => null)) return { robots: { index: false, follow: true } };
  return amateurActressMetadata(canonicalName, Math.max(1, Number.parseInt(page, 10) || 1));
}

export default async function AmateurActressPaginatedPage({ params }: { params: Promise<{ name: string; page: string }> }) {
  const { name: requestedName, page } = await params;
  const decodedName = decodeURIComponent(requestedName);
  const name = getCanonicalFanzaAmateurActressName(decodedName);
  const pageNumber = Math.max(1, Number.parseInt(page, 10) || 1);
  const href = await getAmateurActressProfileHref(name);
  if (href !== `/actress/amateur/${encodeURIComponent(name)}`) permanentRedirect(`${href}${pageNumber > 1 ? `/page/${pageNumber}` : ""}`);
  if (name !== decodedName || pageNumber === 1) permanentRedirect(`/actress/amateur/${encodeURIComponent(name)}${pageNumber > 1 ? `/page/${pageNumber}` : ""}`);
  return <AmateurActressDetailPage actressName={name} currentPage={pageNumber} />;
}
