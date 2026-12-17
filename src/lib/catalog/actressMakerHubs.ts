import "server-only";

import { unstable_cache } from "next/cache";
import { getActressWorksPage } from "@/lib/catalog/entityWorks";
import { getEntityIndexSummary } from "@/lib/catalog/entityIndexSummaries";
import {
  getIntegratedActressSummary,
  getIntegratedActressWorksPage,
  type IntegratedActressWorkRow,
} from "@/lib/catalog/integratedActresses";
import { normalizeFanzaAmateurCatalogItem } from "@/lib/dmm/fanzaAmateurCatalogNormalize";
import { buildFanzaAmateurAffiliateUrl } from "@/lib/dmm/fanzaAmateurAffiliate";
import type { Work } from "@/types/work";

export const ACTRESS_MAKER_WORKS_GATE = 5;
const REGULAR_PAGE_SIZE = 60;
const INTEGRATED_PAGE_SIZE = 120;

export type ActressMakerHubWork =
  | { kind: "regular"; key: string; work: Work }
  | { kind: "amateur"; key: string; item: NonNullable<ReturnType<typeof normalizeFanzaAmateurCatalogItem>> };

export type ActressMakerHub = { maker: string; count: number; href: string };

async function inBatches<T>(count: number, batchSize: number, load: (index: number) => Promise<T>) {
  const results: T[] = [];
  for (let start = 0; start < count; start += batchSize) {
    results.push(...await Promise.all(Array.from({ length: Math.min(batchSize, count - start) }, (_, index) => load(start + index))));
  }
  return results;
}

async function loadActressMakerHubWorks(actressName: string): Promise<ActressMakerHubWork[]> {
  const summary = await getEntityIndexSummary("actress", actressName).catch(() => null);
  const regularCount = summary?.count ?? 0;
  const regularPages = Math.ceil(regularCount / REGULAR_PAGE_SIZE);
  const regularResults = await inBatches(regularPages, 8, (index) => getActressWorksPage(actressName, index + 1));
  const regularWorks = regularResults.flatMap((result) => result.error ? [] : result.works as Work[]);

  const integratedSummary = await getIntegratedActressSummary(actressName).catch(() => null);
  let integratedRows: IntegratedActressWorkRow[] = [];
  if (integratedSummary) {
    const count = Number(integratedSummary.regular_work_count) + Number(integratedSummary.amateur_work_count);
    const pageCount = Math.ceil(count / INTEGRATED_PAGE_SIZE);
    try {
      const pages = await inBatches(pageCount, 8, (index) => getIntegratedActressWorksPage(actressName, index + 1, INTEGRATED_PAGE_SIZE));
      integratedRows = pages.flatMap(({ rows }) => rows);
    } catch {
      integratedRows = [];
    }
  }

  const works: ActressMakerHubWork[] = [];
  const seen = new Set<string>();
  const add = (entry: ActressMakerHubWork) => {
    if (seen.has(entry.key)) return;
    seen.add(entry.key);
    works.push(entry);
  };
  for (const work of regularWorks) add({ kind: "regular", key: `regular:${work.id}`, work });
  for (const row of integratedRows) {
    if (row.source_type === "regular" && row.regular_work) {
      const work = row.regular_work as unknown as Work;
      if (!seen.has(`regular:${work.id}`)) add({ kind: "regular", key: `regular:${work.id}`, work });
      continue;
    }
    const item = normalizeFanzaAmateurCatalogItem(row.amateur_item, buildFanzaAmateurAffiliateUrl);
    if (!item) continue;
    item.confirmedPerformers = [actressName];
    add({ kind: "amateur", key: `amateur:${item.content_id}`, item });
  }

  // Integrated rows provide confirmed amateur-to-standard-actress mappings.
  // The regular actress index keeps hubs available for profiles without such a mapping.
  return works;
}

const getCachedActressMakerHubWorks = unstable_cache(loadActressMakerHubWorks, ["actress-maker-hub-works-v1"], {
  revalidate: 3_600,
  tags: ["actress-maker-hubs", "actress-works", "integrated-actress"],
});

export const getActressMakerHubWorks = getCachedActressMakerHubWorks;

export async function getActressMakerHubs(actressName: string): Promise<ActressMakerHub[]> {
  const works = await getActressMakerHubWorks(actressName);
  const counts = new Map<string, number>();
  for (const entry of works) {
    const makers = entry.kind === "regular"
      ? [entry.work.maker?.trim() ?? ""]
      : (entry.item.iteminfo?.maker ?? []).map(({ name }) => name.trim());
    for (const maker of new Set(makers.filter(Boolean))) counts.set(maker, (counts.get(maker) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, count]) => count >= ACTRESS_MAKER_WORKS_GATE)
    .map(([maker, count]) => ({ maker, count, href: `/actress/${encodeURIComponent(actressName)}/maker/${encodeURIComponent(maker)}` }))
    .sort((a, b) => b.count - a.count || a.maker.localeCompare(b.maker, "ja"));
}

export async function getActressMakerHubPage(actressName: string, makerName: string) {
  const [hubs, works] = await Promise.all([
    getActressMakerHubs(actressName),
    getActressMakerHubWorks(actressName),
  ]);
  const hub = hubs.find((item) => item.maker === makerName);
  if (!hub) return null;
  const makerWorks = works.filter((entry) => entry.kind === "regular"
    ? entry.work.maker?.trim() === makerName
    : entry.item.iteminfo?.maker?.some(({ name }) => name.trim() === makerName));
  return makerWorks.length >= ACTRESS_MAKER_WORKS_GATE ? { hub, hubs, works: makerWorks } : null;
}

const getCachedActressMakerHubPaths = unstable_cache(async () => {
  const { getIntegratedActressStandardNames } = await import("@/lib/catalog/integratedActresses");
  const { getEntityIndexSummaries } = await import("@/lib/catalog/entityIndexSummaries");
  const [regularActresses, integratedNames] = await Promise.all([
    getEntityIndexSummaries("actress").catch(() => []),
    getIntegratedActressStandardNames().catch(() => []),
  ]);
  const names = [...new Set([...regularActresses.map(({ name }) => name), ...integratedNames])];
  const summaries = await inBatches(names.length, 4, (index) => {
    const name = names[index];
    return getActressMakerHubs(name).then((hubs) => ({ name, hubs }));
  });
  return summaries.flatMap(({ name, hubs }) => hubs.map(({ href }) => ({ href, name })));
}, ["actress-maker-hub-sitemap-paths-v1"], { revalidate: 3_600, tags: ["actress-maker-hubs"] });

export function getActressMakerHubSitemapEntries() {
  return getCachedActressMakerHubPaths();
}
