import { unstable_cache } from "next/cache";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  getEntityIndexSummaries,
  isEntityIndexable,
  type EntityIndexKind,
} from "@/lib/catalog/entityIndexSummaries";
import { SITE_URL } from "@/lib/seo";
import { isWorkIndexable } from "@/lib/seoQuality";
import { supabase } from "@/lib/supabase";
import { analyzerGuideArticles } from "@/lib/analyzerGuideContent";
import { editorialGuides, reportDefinitions } from "@/lib/editorialContent";
import { saleValueCampaigns } from "@/lib/saleValueCampaigns";
import { getIntegratedActressStandardNames, getAmateurActressProfileHrefs } from "@/lib/catalog/integratedActresses";
import { getFanzaAmateurActressIndex } from "@/lib/dmm/fanzaAmateurCatalog";
import { getAmateurActressSitemapPaths as buildAmateurActressSitemapPaths } from "@/lib/amateurActressSitemap";
import { getAmateurWorkPrice, getAmateurWorkSitemapPaths as buildAmateurWorkSitemapPaths, isAmateurWorkIndexable } from "@/lib/amateurWorkIndexability";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getActressMakerHubSitemapEntries } from "@/lib/catalog/actressMakerHubs";

export type SitemapEntry = {
  url: string;
  lastModified?: string | null;
  changeFrequency?: "daily" | "weekly" | "monthly";
  priority?: number;
};

type SitemapWork = {
  id: number;
  created_at: string | null;
  updated_at: string | null;
  product_id: string | null;
  latest_price_changed_at: string | null;
  stage: string | null;
  price: number | null;
  image_url: string | null;
  affiliate_url: string | null;
};

const PAGE_SIZE = 1000;
const AMATEUR_ACTRESS_PAGE_SIZE = 1000;
const WORK_SITEMAP_ID_RANGE = 5000;
const staticEntries: SitemapEntry[] = [
  { url: SITE_URL, changeFrequency: "daily", priority: 1 },
  ...["ranking", "new", "sale", "deals", "discovery", "price-insights", "vr", "feed"].map((path) => ({
    url: `${SITE_URL}/${path}`,
    changeFrequency: "daily" as const,
    priority: 0.9,
  })),
  ...saleValueCampaigns.map((campaign) => ({
    url: `${SITE_URL}/sale/value/${campaign.slug}`,
    changeFrequency: "daily" as const,
    priority: 0.9,
  })),
  ...["actress", "genre", "maker", "features"].map((path) => ({
    url: `${SITE_URL}/${path}`,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  })),
  ...["actress-index", ...["a", "ka", "sa", "ta", "na", "ha", "ma", "ya", "ra", "wa", "other"].map((row) => `actress-index/${row}`)].map((path) => ({
    url: `${SITE_URL}/${path}`,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  })),
  { url: `${SITE_URL}/amateur`, changeFrequency: "daily", priority: 0.9 },
  { url: `${SITE_URL}/amateur/actress`, changeFrequency: "weekly", priority: 0.8 },
  { url: `${SITE_URL}/amateur/genre`, changeFrequency: "daily", priority: 0.8 },
  { url: `${SITE_URL}/amateur/maker`, changeFrequency: "daily", priority: 0.8 },
  { url: `${SITE_URL}/guides`, changeFrequency: "weekly", priority: 0.9 },
  { url: `${SITE_URL}/guide/first-purchase`, changeFrequency: "monthly", priority: 0.9 },
  { url: `${SITE_URL}/compare-guide`, changeFrequency: "monthly", priority: 0.9 },
  ...analyzerGuideArticles.map((guide) => ({
    url: `${SITE_URL}/guides/${guide.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.9,
  })),
  ...editorialGuides.map((guide) => ({
    url: `${SITE_URL}/guides/${guide.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.9,
  })),
  { url: `${SITE_URL}/reports`, changeFrequency: "daily", priority: 0.9 },
  { url: `${SITE_URL}/reports/fanza-sale-trends-2026`, changeFrequency: "monthly", priority: 0.8 },
  ...reportDefinitions.map((report) => ({
    url: `${SITE_URL}/reports/${report.slug}`,
    changeFrequency: "daily" as const,
    priority: 0.9,
  })),
  ...[
    "ending-soon",
    "lowest-price",
    "under-1000",
    "high-rated",
    "sample-available",
    "best-discount",
  ].map((category) => ({
    url: `${SITE_URL}/deals/${category}`,
    changeFrequency: "daily" as const,
    priority: 0.8,
  })),
  ...[
    "beginners",
    "under-500",
    "trusted-reviews",
    "actress-discovery",
    "hidden-gems",
  ].map((feature) => ({
    url: `${SITE_URL}/features/${feature}`,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  })),
  { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.5 },
  { url: `${SITE_URL}/editorial-policy`, changeFrequency: "monthly", priority: 0.5 },
  ...["affiliate-disclosure", "privacy", "terms"].map((path) => ({
    url: `${SITE_URL}/${path}`,
    changeFrequency: "monthly" as const,
    priority: 0.3,
  })),
];

const QUALITY_WORK_COLUMNS = [
  "id", "created_at", "updated_at", "product_id", "stage", "price", "image_url", "affiliate_url",
].join(",");

const getQualityWorkMaxId = unstable_cache(
  async (): Promise<number> => {
    const { data, error } = await supabase
      .from("works")
      .select("id")
      .or("stage.is.null,stage.neq.DISCONTINUED")
      .gte("price", 1)
      .not("image_url", "is", null)
      .neq("image_url", "")
      .not("affiliate_url", "is", null)
      .neq("affiliate_url", "")
      .order("id", { ascending: false })
      .limit(1);

    if (error) throw error;
    return typeof data?.[0]?.id === "number" ? data[0].id : 0;
  },
  ["seo-sitemap-quality-work-max-id-v3"],
  { revalidate: 3600, tags: ["seo-sitemap-rendered"] },
);

const getQualityWorkPage = unstable_cache(
  async (chunkNumber: number): Promise<SitemapWork[]> => {
    const minId = (chunkNumber - 1) * WORK_SITEMAP_ID_RANGE + 1;
    const maxId = chunkNumber * WORK_SITEMAP_ID_RANGE;
    const rows: SitemapWork[] = [];
    let lastId = minId - 1;
    while (lastId < maxId) {
      const { data, error } = await supabase
        .from("works")
        .select(QUALITY_WORK_COLUMNS)
        .gt("id", lastId)
        .lte("id", maxId)
        .or("stage.is.null,stage.neq.DISCONTINUED")
        .gte("price", 1)
        .not("image_url", "is", null)
        .neq("image_url", "")
        .not("affiliate_url", "is", null)
        .neq("affiliate_url", "")
        .order("id", { ascending: true })
        .limit(PAGE_SIZE);
      if (error) throw error;
      const batch = (data ?? []) as unknown as SitemapWork[];
      rows.push(...batch);
      if (batch.length < PAGE_SIZE) break;
      lastId = batch[batch.length - 1].id;
    }
    const works = rows.filter(isWorkIndexable);
    const productIds = [...new Set(works.map((work) => work.product_id).filter((id): id is string => Boolean(id)))];
    if (!productIds.length) return works;

    const latestByProductId = new Map<string, string>();
    for (let start = 0; start < productIds.length; start += PAGE_SIZE) {
      const batch = productIds.slice(start, start + PAGE_SIZE);
      const { data: priceSummaries, error: summaryError } = await supabaseAdmin
        .from("work_latest_price_history")
        .select("product_id,latest_changed_at")
        .in("product_id", batch);
      if (summaryError) throw summaryError;
      for (const summary of priceSummaries ?? []) {
        latestByProductId.set(summary.product_id as string, summary.latest_changed_at as string);
      }
    }

    return works.map((work) => ({
      ...work,
      latest_price_changed_at: work.product_id ? latestByProductId.get(work.product_id) ?? null : null,
    }));
  },
  ["seo-sitemap-quality-work-page-v4-id-range"],
  { revalidate: 300, tags: ["seo-sitemap-rendered"] },
);

type AmateurWorkSitemapRow = {
  content_id: string;
  is_listed: boolean;
  missing_since: string | null;
  image_url: unknown;
  affiliate_url: string | null;
  prices: unknown;
  fetched_at: string | null;
};

const getListedAmateurWorkCount = unstable_cache(
  async (): Promise<number> => {
    const { count, error } = await supabaseAdmin
      .from("fanza_amateur_works")
      .select("content_id", { count: "exact", head: true })
      .eq("is_listed", true)
      .is("missing_since", null);
    if (error) throw error;
    return count ?? 0;
  },
  ["seo-sitemap-amateur-work-listed-count-v2"],
  { revalidate: 3600, tags: ["fanza-amateur-catalog"] },
);

async function getCachedAmateurWorkSitemapShardCount(): Promise<number | null> {
  const { data, error } = await supabaseAdmin.rpc("get_amateur_work_sitemap_shard_count");
  if (error?.code === "PGRST202") return null;
  if (error) throw error;
  return typeof data === "number" ? data : Number(data ?? 0);
}

const getListedAmateurWorkContentIdAtOffset = unstable_cache(
  async (offset: number): Promise<string | null> => {
    const { data, error } = await supabaseAdmin
      .from("fanza_amateur_works")
      .select("content_id")
      .eq("is_listed", true)
      .is("missing_since", null)
      .order("content_id", { ascending: true })
      .range(offset, offset);
    if (error) throw error;
    return data?.[0]?.content_id ?? null;
  },
  ["seo-sitemap-amateur-work-content-id-offset-v1"],
  { revalidate: 3600, tags: ["fanza-amateur-catalog"] },
);

const getQualityAmateurWorkPage = unstable_cache(
  async (chunkNumber: number): Promise<Array<{ content_id: string; fetched_at: string | null }>> => {
    const from = (chunkNumber - 1) * PAGE_SIZE;
    const afterContentId = from > 0 ? await getListedAmateurWorkContentIdAtOffset(from - 1) : null;
    if (from > 0 && !afterContentId) return [];
    let query = supabaseAdmin
      .from("fanza_amateur_works")
      .select("content_id,is_listed,missing_since,image_url,affiliate_url,prices,fetched_at")
      .eq("is_listed", true)
      .is("missing_since", null);
    if (afterContentId) query = query.gt("content_id", afterContentId);
    const { data, error } = await query
      .order("content_id", { ascending: true })
      .limit(PAGE_SIZE);
    if (error) throw error;

    return ((data ?? []) as AmateurWorkSitemapRow[]).flatMap((row) => {
      const image = row.image_url && typeof row.image_url === "object" && !Array.isArray(row.image_url)
        ? row.image_url as Record<string, unknown>
        : {};
      const imageUrl = [image.large, image.small, image.list]
        .find((value): value is string => typeof value === "string" && value.trim().length > 0) ?? null;
      if (!isAmateurWorkIndexable({
        contentId: row.content_id,
        isListed: row.is_listed,
        missingSince: row.missing_since,
        imageUrl,
        affiliateUrl: row.affiliate_url,
        price: getAmateurWorkPrice(row.prices),
      })) return [];
      return [{ content_id: row.content_id, fetched_at: row.fetched_at }];
    });
  },
  ["seo-sitemap-amateur-work-page-v3-keyset"],
  { revalidate: 3600, tags: ["fanza-amateur-catalog"] },
);

async function getCachedAmateurWorkSitemapEntries(
  chunkNumber: number,
): Promise<SitemapEntry[] | null> {
  const { data, error } = await supabaseAdmin.rpc("get_amateur_work_sitemap_shard", {
    p_shard_number: chunkNumber,
  });
  if (error?.code === "PGRST202") return null;
  if (error) throw error;
  return ((data ?? []) as Array<{ content_id: string; last_modified: string | null }>).map((work) => ({
    url: `${SITE_URL}/amateur/${encodeURIComponent(work.content_id)}`,
    lastModified: work.last_modified,
    changeFrequency: "weekly",
    priority: 0.8,
  }));
}

const getSitemapIndexPaths = unstable_cache(
  async (): Promise<string[]> => {
    const [workSitemaps, amateurActressSitemaps, amateurWorkSitemaps] = await Promise.all([
      getWorkSitemapPaths(),
      getAmateurActressSitemapPaths(),
      getAmateurWorkSitemapPaths(),
    ]);
    return [
      "/sitemaps/static.xml",
      "/sitemaps/catalog.xml",
      ...amateurActressSitemaps,
      ...amateurWorkSitemaps,
      ...workSitemaps,
    ];
  },
  ["seo-sitemap-index-paths-v3-id-range"],
  { revalidate: 3600, tags: ["seo-sitemap-rendered"] },
);

export function getStaticSitemapEntries(): SitemapEntry[] {
  return staticEntries;
}

export async function getWorkSitemapPaths(): Promise<string[]> {
  const maxId = await getQualityWorkMaxId();
  return Array.from(
    { length: Math.ceil(maxId / WORK_SITEMAP_ID_RANGE) },
    (_, index) => `/sitemaps/works-${index + 1}.xml`,
  );
}

export async function getSitemapIndexEntries(): Promise<string[]> {
  return getSitemapIndexPaths();
}

function latestWorkLastModified(work: SitemapWork): string | null {
  const candidates = [work.updated_at, work.latest_price_changed_at, work.created_at]
    .filter((value): value is string => Boolean(value))
    .map((value) => ({ value, timestamp: Date.parse(value) }))
    .filter((entry) => Number.isFinite(entry.timestamp))
    .sort((a, b) => b.timestamp - a.timestamp);
  return candidates[0]?.value ?? null;
}

type CatalogLastModified = Record<EntityIndexKind, Record<string, string>> & {
  amateurGenre: Record<string, string>;
  amateurMaker: Record<string, string>;
};

function isCatalogLastModified(value: unknown): value is CatalogLastModified {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const kinds = ["actress", "genre", "maker", "series", "amateurGenre", "amateurMaker"] as const;
  return kinds.every((kind) => {
    const entries = record[kind];
    return entries !== null && typeof entries === "object" && !Array.isArray(entries)
      && Object.values(entries as Record<string, unknown>).every((date) => typeof date === "string");
  });
}

function laterTimestamp(current: string | undefined, candidate: string | null | undefined): string | undefined {
  if (!candidate || !Number.isFinite(Date.parse(candidate))) return current;
  if (!current || Date.parse(candidate) > Date.parse(current)) return candidate;
  return current;
}

function splitEntityNames(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return value.split(/\s+\/\s+/).map((name) => name.trim()).filter(Boolean);
}

async function getCatalogEntityLastModifiedByKindFallback(): Promise<CatalogLastModified> {
    const result: CatalogLastModified = {
      actress: {}, genre: {}, maker: {}, series: {}, amateurGenre: {}, amateurMaker: {},
    };
    let lastId = 0;
    while (true) {
      const { data, error } = await supabaseAdmin
        .from("works")
        .select("id,actress,genre,maker,series,created_at,updated_at")
        .gt("id", lastId)
        .order("id", { ascending: true })
        .limit(PAGE_SIZE);
      if (error) throw error;
      const rows = data ?? [];
      for (const row of rows) {
        const modified = laterTimestamp(row.created_at as string | undefined, row.updated_at as string | undefined);
        for (const kind of ["actress", "genre", "maker", "series"] as const) {
          for (const name of splitEntityNames(row[kind])) {
            result[kind][name] = laterTimestamp(result[kind][name], modified) ?? "";
          }
        }
      }
      if (rows.length < PAGE_SIZE) break;
      lastId = Number(rows[rows.length - 1].id);
    }

    let amateurOffset = 0;
    const amateurFetchedByContentId = new Map<string, string>();
    while (true) {
      const { data, error } = await supabaseAdmin
        .from("fanza_amateur_works")
        .select("content_id,iteminfo,fetched_at")
        .eq("is_listed", true)
        .is("missing_since", null)
        .order("content_id", { ascending: true })
        .range(amateurOffset, amateurOffset + PAGE_SIZE - 1);
      if (error) throw error;
      const rows = data ?? [];
      for (const row of rows) {
        if (row.content_id && row.fetched_at) amateurFetchedByContentId.set(row.content_id as string, row.fetched_at as string);
        const info = row.iteminfo && typeof row.iteminfo === "object" ? row.iteminfo as Record<string, unknown> : {};
        const modified = row.fetched_at as string | null;
        for (const [key, output] of [["genre", "amateurGenre"], ["maker", "amateurMaker"]] as const) {
          const values = info[key];
          const names = Array.isArray(values)
            ? values.flatMap((item) => item && typeof item === "object" && "name" in item ? [String(item.name)] : [])
            : [];
          for (const name of names) {
            result[output][name] = laterTimestamp(result[output][name], modified) ?? "";
          }
        }
      }
      if (rows.length < PAGE_SIZE) break;
      amateurOffset += PAGE_SIZE;
    }

    let performerOffset = 0;
    while (true) {
      const { data, error } = await supabaseAdmin
        .from("fanza_amateur_performer_matches")
        .select("content_id,standard_actress_name")
        .eq("verification_status", "confirmed")
        .not("standard_actress_name", "is", null)
        .order("content_id", { ascending: true })
        .order("standard_actress_name", { ascending: true })
        .range(performerOffset, performerOffset + PAGE_SIZE - 1);
      if (error) throw error;
      const rows = data ?? [];
      for (const row of rows) {
        const name = row.standard_actress_name as string;
        const fetchedAt = amateurFetchedByContentId.get(row.content_id as string);
        result.actress[name] = laterTimestamp(result.actress[name], fetchedAt) ?? "";
      }
      if (rows.length < PAGE_SIZE) break;
      performerOffset += PAGE_SIZE;
    }

    let profileOffset = 0;
    while (true) {
      const { data, error } = await supabaseAdmin
        .from("actress_profiles")
        .select("name,updated_at")
        .order("name", { ascending: true })
        .range(profileOffset, profileOffset + PAGE_SIZE - 1);
      if (error) throw error;
      const rows = data ?? [];
      for (const row of rows) {
        const name = row.name as string;
        result.actress[name] = laterTimestamp(result.actress[name], row.updated_at as string) ?? "";
      }
      if (rows.length < PAGE_SIZE) break;
      profileOffset += PAGE_SIZE;
    }
    return result;
}

const getCatalogEntityLastModifiedByKind = unstable_cache(
  async (): Promise<CatalogLastModified> => {
    const { data, error } = await supabaseAdmin.rpc("get_catalog_entity_lastmod");
    if (!error && isCatalogLastModified(data)) return data;
    if (error && error.code !== "PGRST202") throw error;
    return getCatalogEntityLastModifiedByKindFallback();
  },
  ["seo-sitemap-catalog-lastmod-v5"],
  { revalidate: 21_600, tags: ["seo-sitemap-rendered", "fanza-amateur-catalog", "integrated-actress"] },
);

const getAmateurActressLastModified = unstable_cache(
  async (performerNames: string[]): Promise<Record<string, string>> => {
    const lastModified: Record<string, string> = {};
    const names = [...new Set(performerNames)].filter(Boolean);
    if (!names.length) return lastModified;

    const { data: profiles, error: profileError } = await supabaseAdmin
      .from("actress_profiles")
      .select("name,updated_at")
      .in("name", names);
    if (profileError) throw profileError;
    for (const profile of profiles ?? []) {
      lastModified[profile.name as string] = laterTimestamp(lastModified[profile.name as string], profile.updated_at as string) ?? "";
    }

    let matchOffset = 0;
    const contentIdsByName = new Map<string, Set<string>>();
    while (true) {
      const { data, error } = await supabaseAdmin
        .from("fanza_amateur_performer_matches")
        .select("performer_name,content_id")
        .eq("verification_status", "confirmed")
        .in("performer_name", names)
        .order("performer_name", { ascending: true })
        .order("content_id", { ascending: true })
        .range(matchOffset, matchOffset + PAGE_SIZE - 1);
      if (error) throw error;
      const rows = data ?? [];
      for (const row of rows) {
        const set = contentIdsByName.get(row.performer_name as string) ?? new Set<string>();
        set.add(row.content_id as string);
        contentIdsByName.set(row.performer_name as string, set);
      }
      if (rows.length < PAGE_SIZE) break;
      matchOffset += PAGE_SIZE;
    }

    const allContentIds = [...new Set([...contentIdsByName.values()].flatMap((ids) => [...ids]))];
    for (let start = 0; start < allContentIds.length; start += PAGE_SIZE) {
      const batch = allContentIds.slice(start, start + PAGE_SIZE);
      const { data, error } = await supabaseAdmin
        .from("fanza_amateur_works")
        .select("content_id,fetched_at")
        .in("content_id", batch)
        .eq("is_listed", true)
        .is("missing_since", null);
      if (error) throw error;
      const timestamps = new Map((data ?? []).map((row) => [row.content_id as string, row.fetched_at as string]));
      for (const [name, contentIds] of contentIdsByName) {
        for (const contentId of contentIds) {
          lastModified[name] = laterTimestamp(lastModified[name], timestamps.get(contentId)) ?? "";
        }
      }
    }
    return lastModified;
  },
  ["seo-sitemap-amateur-actress-lastmod-v1"],
  { revalidate: 21_600, tags: ["fanza-amateur-actress", "fanza-amateur-catalog"] },
);

export async function getWorkSitemapEntries(
  chunkNumber: number,
): Promise<SitemapEntry[]> {
  if (!Number.isInteger(chunkNumber) || chunkNumber < 1) return [];

  const works = await getQualityWorkPage(chunkNumber);

  return works.map((work) => ({
    url: `${SITE_URL}/works/${work.id}`,
    lastModified: latestWorkLastModified(work),
    changeFrequency: "weekly",
    priority: 0.8,
  }));
}

export async function getCatalogSitemapEntries(): Promise<SitemapEntry[]> {
  const kinds: EntityIndexKind[] = ["actress", "genre", "maker", "series"];
  const entries: SitemapEntry[] = [];
  const lastModifiedByKind = await getCatalogEntityLastModifiedByKind();

  // These calls share one cached RPC result. Keeping them sequential also avoids
  // duplicate database requests when the cache is cold.
  for (const kind of kinds) {
    const summaries = await getEntityIndexSummaries(kind);
    entries.push(
      ...summaries
        .filter((summary) => isEntityIndexable(kind, summary))
        .map((summary) => ({
          url: `${SITE_URL}/${kind}/${encodeURIComponent(summary.name)}`,
          lastModified: lastModifiedByKind[kind][summary.name] || null,
          changeFrequency: "weekly" as const,
          priority: 0.7,
        })),
    );
  }

  // Amateur product URLs are emitted in separate 1000-URL sitemap shards when
  // their metadata satisfies the same four publication quality conditions.
  const { getFanzaAmateurTaxonomy } = await import("@/lib/dmm/fanzaAmateurCatalog");
  for (const kind of ["genre", "maker"] as const) {
    const entities = await getFanzaAmateurTaxonomy(kind);
    entries.push(
      ...entities
        .filter((entity) => entity.count >= 24)
        .map((entity) => ({
          url: `${SITE_URL}/amateur/${kind}/${encodeURIComponent(entity.name)}`,
          lastModified: lastModifiedByKind[kind === "genre" ? "amateurGenre" : "amateurMaker"][entity.name] || null,
          changeFrequency: "weekly" as const,
          priority: 0.7,
        })),
    );
  }

  const integratedActressNames = await getIntegratedActressStandardNames().catch(() => []);
  entries.push(...integratedActressNames.map((name) => ({
    url: `${SITE_URL}/actress/${encodeURIComponent(name)}`,
    lastModified: lastModifiedByKind.actress[name] || null,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  })));

  const actressMakerHubs = await getActressMakerHubSitemapEntries();
  entries.push(...actressMakerHubs.map(({ href }) => ({
    url: `${SITE_URL}${href}`,
    changeFrequency: "weekly" as const,
    priority: 0.6,
  })));

  return [...new Map(entries.map((entry) => [entry.url, entry])).values()];
}

export async function getAmateurActressSitemapPaths(): Promise<string[]> {
  const firstPage = await getFanzaAmateurActressIndex({ sort: "count-desc", page: 1 });
  return buildAmateurActressSitemapPaths(firstPage.totalPages);
}

export async function getAmateurActressSitemapEntries(chunkNumber: number): Promise<SitemapEntry[]> {
  if (!Number.isInteger(chunkNumber) || chunkNumber < 1) return [];

  const { items } = await getFanzaAmateurActressIndex({ sort: "count-desc", page: chunkNumber });
  const hrefs: Record<string, string> = await getAmateurActressProfileHrefs(items.map((item) => item.name)).catch(() => ({}));
  const lastModifiedByName = await getAmateurActressLastModified(items.map((item) => item.name));
  return items.flatMap((item) => {
    if (!item.name.trim() || Number(item.work_count) <= 0) return [];
    const href = hrefs[item.name] ?? `/actress/amateur/${encodeURIComponent(item.name)}`;
    return [{
      url: `${SITE_URL}${href}`,
      lastModified: lastModifiedByName[item.name] || null,
      changeFrequency: "weekly",
      priority: 0.7,
    }];
  });
}

export async function getAmateurWorkSitemapPaths(): Promise<string[]> {
  const cachedCount = await getCachedAmateurWorkSitemapShardCount();
  if (cachedCount !== null) return buildAmateurWorkSitemapPaths(cachedCount * PAGE_SIZE);
  return buildAmateurWorkSitemapPaths(await getListedAmateurWorkCount());
}

export async function getAmateurWorkSitemapEntries(chunkNumber: number): Promise<SitemapEntry[]> {
  if (!Number.isInteger(chunkNumber) || chunkNumber < 1) return [];
  const cachedEntries = await getCachedAmateurWorkSitemapEntries(chunkNumber);
  if (cachedEntries !== null) return cachedEntries;
  const works = await getQualityAmateurWorkPage(chunkNumber);
  return works.map((work) => ({
    url: `${SITE_URL}/amateur/${encodeURIComponent(work.content_id)}`,
    lastModified: work.fetched_at,
    changeFrequency: "weekly",
    priority: 0.8,
  }));
}

async function buildSitemapResponse(name: string): Promise<Response | null> {
  if (name === "index") {
    return renderSitemapIndex(await getSitemapIndexEntries());
  }
  if (name === "static.xml") return renderSitemap(getStaticSitemapEntries());
  if (name === "works.xml") return renderSitemapIndex(await getWorkSitemapPaths());
  if (name === "catalog.xml") return renderSitemap(await getCatalogSitemapEntries());

  const amateurActressChunk = /^amateur-actress-(\d+)\.xml$/.exec(name);
  if (amateurActressChunk) {
    const chunkNumber = Number.parseInt(amateurActressChunk[1], 10);
    const paths = await getAmateurActressSitemapPaths();
    if (chunkNumber < 1 || chunkNumber > paths.length) return null;
    return renderSitemap(await getAmateurActressSitemapEntries(chunkNumber));
  }

  const amateurWorkChunk = /^amateur-works-(\d+)\.xml$/.exec(name);
  if (amateurWorkChunk) {
    const chunkNumber = Number.parseInt(amateurWorkChunk[1], 10);
    const paths = await getAmateurWorkSitemapPaths();
    if (chunkNumber < 1 || chunkNumber > paths.length) return null;
    return renderSitemap(await getAmateurWorkSitemapEntries(chunkNumber));
  }

  const workChunk = /^works-(\d+)\.xml$/.exec(name);
  if (workChunk) {
    const chunkNumber = Number.parseInt(workChunk[1], 10);
    if (chunkNumber < 1 || chunkNumber > 1000) return null;
    return renderSitemap(await getWorkSitemapEntries(chunkNumber));
  }

  return null;
}

const getCachedSitemapXml = unstable_cache(
  async (name: string): Promise<{ compressedXml: string; generatedAt: number } | null> => {
    const response = await buildSitemapResponse(name);
    if (!response) return null;
    const xml = await response.text();
    return {
      compressedXml: gzipSync(xml).toString("base64"),
      generatedAt: Date.now(),
    };
  },
  ["seo-sitemap-rendered-xml-v7-entity-lastmod"],
  { revalidate: false, tags: ["seo-sitemap-rendered"] },
);

type CachedSitemapDocument = { compressedXml: string; generatedAt: number };

function isDatabaseStatementTimeout(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "57014",
  );
}

function responseFromCachedSitemap(cached: CachedSitemapDocument | null): Response | null {
  if (!cached) return null;
  if (Date.now() - cached.generatedAt > 86_400_000) {
    return new Response("Sitemap temporarily unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "60" },
    });
  }
  const xml = gunzipSync(Buffer.from(cached.compressedXml, "base64")).toString("utf8");
  return xmlResponse(xml);
}

function unavailableSitemapResponse(): Response {
  return new Response("Sitemap temporarily unavailable", {
    status: 503,
    headers: { "Cache-Control": "no-store", "Retry-After": "60" },
  });
}

export async function getSitemapResponse(name: string): Promise<Response | null> {
  let cached: CachedSitemapDocument | null;
  try {
    cached = await getCachedSitemapXml(name);
  } catch (error) {
    if (!isDatabaseStatementTimeout(error)) {
      console.error("[sitemap] generation failed", { name, error });
      return unavailableSitemapResponse();
    }

    console.warn("[sitemap] database statement timed out; retrying once", { name });
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    try {
      cached = await getCachedSitemapXml(name);
    } catch (retryError) {
      console.error("[sitemap] retry failed", { name, error: retryError });
      return unavailableSitemapResponse();
    }
  }

  try {
    return responseFromCachedSitemap(cached);
  } catch (error) {
    console.error("[sitemap] cached document could not be decoded", { name, error });
    return unavailableSitemapResponse();
  }
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function renderSitemap(entries: SitemapEntry[]): Response {
  const urls = entries
    .map((entry) => {
      const lastModified = entry.lastModified
        ? `<lastmod>${escapeXml(new Date(entry.lastModified).toISOString())}</lastmod>`
        : "";
      const changeFrequency = entry.changeFrequency
        ? `<changefreq>${entry.changeFrequency}</changefreq>`
        : "";
      const priority = entry.priority
        ? `<priority>${entry.priority.toFixed(1)}</priority>`
        : "";

      return `<url><loc>${escapeXml(entry.url)}</loc>${lastModified}${changeFrequency}${priority}</url>`;
    })
    .join("");

  return xmlResponse(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
  );
}

export function renderSitemapIndex(paths: string[]): Response {
  const sitemaps = paths
    .map((path) => `<sitemap><loc>${escapeXml(`${SITE_URL}${path}`)}</loc></sitemap>`)
    .join("");

  return xmlResponse(
    `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemaps}</sitemapindex>`,
  );
}

function xmlResponse(xml: string): Response {
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
}

