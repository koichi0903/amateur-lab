import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { AmateurActressDetailPage, amateurActressMetadata } from "@/components/catalog/AmateurActressDetailPage";
import { getCanonicalFanzaAmateurActressName } from "@/lib/dmm/fanzaAmateurCatalog";
import { getIntegratedActressSummary, getAmateurActressProfileHref } from "@/lib/catalog/integratedActresses";

export const revalidate = false;

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  const name = getCanonicalFanzaAmateurActressName(decodeURIComponent((await params).name));
  if (await getIntegratedActressSummary(name).catch(() => null)) return { robots: { index: false, follow: true } };
  return amateurActressMetadata(name);
}

export default async function AmateurActressPage({ params }: { params: Promise<{ name: string }> }) {
  const requestedName = decodeURIComponent((await params).name);
  const name = getCanonicalFanzaAmateurActressName(requestedName);
  const href = await getAmateurActressProfileHref(name);
  if (href !== `/actress/amateur/${encodeURIComponent(name)}`) permanentRedirect(href);
  if (requestedName !== name) permanentRedirect(`/actress/amateur/${encodeURIComponent(name)}`);
  return <AmateurActressDetailPage actressName={name} currentPage={1} />;
}
