export const AFFILIATE_SOURCES = [
  "direct",
  "home",
  "ranking",
  "new",
  "sale",
  "deals",
  "price-report",
  "discovery",
  "features",
  "comparison",
  "search",
  "favorites",
  "actress",
  "genre",
  "maker",
  "series",
  "related",
  "x",
  "feed",
] as const;

export type AffiliateSource = (typeof AFFILIATE_SOURCES)[number];

const affiliateSourceSet = new Set<string>(AFFILIATE_SOURCES);

export function normalizeAffiliateSource(
  value: string | string[] | null | undefined,
): AffiliateSource {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate && affiliateSourceSet.has(candidate)
    ? (candidate as AffiliateSource)
    : "direct";
}

export function workDetailHref(
  workId: number | string,
  source: AffiliateSource,
) {
  // Keep attribution available to the client tracker without creating a
  // query-string URL variant that search engines can discover from internal links.
  return `/works/${encodeURIComponent(String(workId))}#from=${source}`;
}

export function resolveAffiliateSource(
  search: string,
  hash: string,
  fallback?: AffiliateSource,
): AffiliateSource {
  const hashParams = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const searchParams = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return normalizeAffiliateSource(
    hashParams.get("from") ?? searchParams.get("from") ?? fallback,
  );
}

export const AFFILIATE_SOURCE_LABELS: Record<AffiliateSource, string> = {
  direct: "直接・不明",
  home: "TOP",
  ranking: "ランキング",
  new: "新着",
  sale: "セール",
  deals: "お得作品",
  "price-report": "価格レポート",
  discovery: "今日の発掘",
  features: "特集",
  comparison: "詳細・買い比べ",
  search: "検索",
  favorites: "お気に入り",
  actress: "女優詳細",
  genre: "ジャンル詳細",
  maker: "メーカー詳細",
  series: "シリーズ詳細",
  related: "関連作品",
  x: "X",
  feed: "最安値フィード",
};
