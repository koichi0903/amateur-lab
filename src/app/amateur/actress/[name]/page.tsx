import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { amateurActressMetadata } from "@/components/catalog/AmateurActressDetailPage";
import { getCanonicalFanzaAmateurActressName } from "@/lib/dmm/fanzaAmateurCatalog";
import { getAmateurActressProfileHref } from "@/lib/catalog/integratedActresses";

export const revalidate = false;

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  return amateurActressMetadata(getCanonicalFanzaAmateurActressName(decodeURIComponent((await params).name)));
}

export default async function AmateurActressPage({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name);
  const canonicalName = getCanonicalFanzaAmateurActressName(name);
  const href = await getAmateurActressProfileHref(canonicalName);
  permanentRedirect(`${href}`);
}
