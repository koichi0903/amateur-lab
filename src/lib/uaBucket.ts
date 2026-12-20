const UA_BUCKET_MATCHERS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["googlebot", ["googlebot", "google-inspectiontool", "adsbot-google"]],
  ["bingbot", ["bingbot", "msnbot"]],
  ["search_other", ["yandex", "duckduckbot", "baiduspider", "applebot", "seznambot", "petalbot"]],
  [
    "scraper_known",
    [
      "curl",
      "wget",
      "python-requests",
      "python-urllib",
      "scrapy",
      "go-http-client",
      "okhttp",
      "axios",
      "node-fetch",
      "undici",
      "headlesschrome",
      "phantomjs",
      "libwww-perl",
      "java/",
    ],
  ],
];

export function classifyUserAgent(userAgent: string | null | undefined): string {
  const normalized = (userAgent ?? "").toLowerCase();

  for (const [bucket, markers] of UA_BUCKET_MATCHERS) {
    if (markers.some((marker) => normalized.includes(marker))) return bucket;
  }

  return normalized.includes("mozilla/") ? "browser" : "other";
}
