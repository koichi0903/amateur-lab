import fs from 'node:fs/promises';

const snapshotPath = process.env.MYFANS_LOCAL_QA_DB_SNAPSHOT_PATH;
if (!snapshotPath) throw new Error('MYFANS_LOCAL_QA_DB_SNAPSHOT_PATH is required');
const snapshot = JSON.parse(await fs.readFile(snapshotPath, 'utf8'));
const newestByWork = new Map();
for (const row of snapshot.workSnapshots ?? []) {
  if (!row.external_work_key) continue;
  const key = `${row.creator_id}:${row.external_work_key}`;
  const previous = newestByWork.get(key);
  if (!previous || `${row.snapshot_date}:${row.id}` > `${previous.snapshot_date}:${previous.id}`) newestByWork.set(key, row);
}
const links = [...new Map((snapshot.workAffiliateLinks ?? []).map((link) => [link.affiliate_url, link])).values()];
const jobs = links.map((link) => ({
  link,
  work: newestByWork.get(`${link.creator_id}:${link.post_id}`),
}));
const outputPath = process.env.MYFANS_LINK_AUDIT_OUTPUT ?? `${snapshotPath}.link-landings.json`;
const normalizeTitle = (value) => value.normalize('NFKC').replace(/[\s　]+/g, '').toLocaleLowerCase('ja-JP');
const titleMatches = (expected, actual) => {
  if (!expected || !actual) return false;
  const expectedHead = normalizeTitle(expected.split('|')[0]);
  const actualHead = normalizeTitle(actual.split('|')[0].replace(/^#\d+\s*/, ''));
  const sharedPrefix = [...expectedHead].findIndex((character, index) => character !== [...actualHead][index]);
  const prefixLength = sharedPrefix < 0 ? Math.min([...expectedHead].length, [...actualHead].length) : sharedPrefix;
  return prefixLength >= Math.min(16, [...expectedHead].length);
};
if (process.argv.includes('--reclassify')) {
  const previous = JSON.parse(await fs.readFile(outputPath, 'utf8'));
  for (const row of previous.results) {
    if (row.expected_title && row.landing_title && row.status >= 200 && row.status < 400 && titleMatches(row.expected_title, row.landing_title)) {
      row.verdict = 'matched';
      row.reason = null;
    } else if (row.reason === 'landing_title_did_not_match_recorded_work' && !row.landing_title) {
      row.reason = 'landing_title_unavailable';
    }
  }
  previous.matched = previous.results.filter((row) => row.verdict === 'matched').length;
  previous.unverified = previous.results.length - previous.matched;
  previous.method += '; offline title recheck strips MyFans title ordinal prefixes and compares the first 16 normalized title characters';
  await fs.writeFile(outputPath, `${JSON.stringify(previous, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ outputPath, total: previous.results.length, matched: previous.matched, unverified: previous.unverified }));
  process.exit(0);
}
const results = new Array(jobs.length);
let cursor = 0;
const workers = Array.from({ length: 5 }, async () => {
  while (true) {
    const index = cursor++;
    if (index >= jobs.length) return;
    const { link, work } = jobs[index];
    const result = { creator_id: link.creator_id, post_id: link.post_id, expected_title: work?.title ?? null, source_url: link.affiliate_url };
    if (!work?.title) {
      results[index] = { ...result, verdict: 'unverified', reason: 'no_matching_work_title_in_readonly_snapshot' };
      continue;
    }
    try {
      const response = await fetch(link.affiliate_url, { redirect: 'follow', signal: AbortSignal.timeout(18000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; MyFansLinkAudit/1.0)' } });
      const contentType = response.headers.get('content-type') ?? '';
      const body = contentType.includes('text/html') ? await response.text() : '';
      const rawTitle = body.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '';
      const title = rawTitle.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
      const match = titleMatches(work.title, title);
      results[index] = { ...result, status: response.status, final_url: response.url, landing_title: title || null, verdict: match ? 'matched' : 'unverified', reason: match ? null : (!response.ok ? 'http_status_not_success' : (!title ? 'landing_title_unavailable' : 'landing_title_did_not_match_recorded_work')) };
    } catch (error) {
      results[index] = { ...result, verdict: 'unverified', reason: `${error?.name ?? 'Error'}: ${error?.message ?? 'request_failed'}` };
    }
  }
});
await Promise.all(workers);
const report = {
  audited_at: new Date().toISOString(),
  snapshot_created_at: snapshot.snapshot_created_at,
  method: 'GET each unique affiliate link, follow redirects, compare final HTML title with latest matching creator/post recorded title; no application DB writes',
  total_unique_links: links.length,
  matched: results.filter((row) => row.verdict === 'matched').length,
  unverified: results.filter((row) => row.verdict !== 'matched').length,
  results,
};
await fs.writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({ outputPath, total: report.total_unique_links, matched: report.matched, unverified: report.unverified, reasons: Object.fromEntries([...new Set(results.map((row) => row.reason).filter(Boolean))].map((reason) => [reason, results.filter((row) => row.reason === reason).length])) }));
