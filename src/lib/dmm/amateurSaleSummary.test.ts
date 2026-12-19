import assert from "node:assert/strict";
import test from "node:test";
import { withAmateurOfficialSaleName } from "@/lib/fanzaAmateurXPostHelpers";
import { recordAmateurPriceMinimum, selectAmateurActiveSale, summarizeAmateurSales, type AmateurSaleCandidate } from "./amateurSaleSummary";

const now = Date.parse("2026-12-04T05:00:00Z");
const row: AmateurSaleCandidate = {
  content_id: "sample",
  title: "Sample",
  affiliate_url: "https://example.com/sample",
  sample_movie_url: { size_720_480: "https://www.dmm.co.jp/litevideo/sample/" },
  mp4_url: null,
  campaign: [{ date_begin: "2026-12-02 00:00:00", date_end: "2026-12-05 23:59:59" }],
  current_price: "336~",
  list_price: "480~",
  fetched_at: "2026-12-03T03:00:00Z",
};

test("uses the feed-style sale cohort and the actual price, not the campaign title", () => {
  assert.equal(selectAmateurActiveSale({ ...row, campaign: [{ ...((row.campaign as object[])[0]), title: "80%OFF" }] }, now)?.discountRate, 30);
  assert.equal(selectAmateurActiveSale({ ...row, current_price: "480" }, now), null);
  assert.equal(selectAmateurActiveSale({ ...row, affiliate_url: "" }, now), null);
  assert.equal(selectAmateurActiveSale({ ...row, sample_movie_url: { sp_flag: 1 } }, now), null);
  assert.ok(selectAmateurActiveSale({ ...row, sample_movie_url: null, mp4_url: "https://media.example.com/sample.mp4" }, now));
});

test("does not count campaigns that have not started or have ended in Japan time", () => {
  assert.equal(selectAmateurActiveSale(row, Date.parse("2026-12-01T14:59:59Z")), null);
  assert.equal(selectAmateurActiveSale(row, Date.parse("2026-12-05T15:00:00Z")), null);
});

test("adds the active campaign title and its date_end to the post body only", () => {
  const body = "【12月3日発売】\nSample";
  const candidate = {
    ...row,
    campaign: [{ title: "公式キャンペーン", date_begin: "2026-12-02 00:00:00", date_end: "2026-12-05 23:59:59" }],
  };
  assert.equal(
    withAmateurOfficialSaleName(body, candidate, now),
    "【12月3日発売】\n🉐公式キャンペーン 12月5日23:59まで🉐\nSample",
  );
  assert.equal(
    withAmateurOfficialSaleName(body, { ...candidate, campaign: [{ ...candidate.campaign[0], date_end: "2026-12-05 23:59:59" }] }, Date.parse("2026-12-05T15:00:00Z")),
    body,
  );
});

test("counts ties and new lows only against valid prior observations in the history window", () => {
  const sale = selectAmateurActiveSale(row, now)!;
  const tie = { ...sale, contentId: "tie", price: 300, discountRate: 40 };
  const lower = { ...sale, contentId: "lower", price: 100, discountRate: 80 };
  const notLow = { ...sale, contentId: "not-low" };
  const all = [sale, tie, lower, notLow];
  const byId = new Map(all.map(work => [work.contentId, work]));
  const minima = new Map<string, number>();
  const since = Date.parse("2026-09-05T05:00:00Z");
  for (const [content_id, observed_at, price] of [
    ["sample", row.fetched_at, "336"],
    ["sample", "2026-12-02T01:00:00Z", "0"],
    ["sample", "2026-09-01T01:00:00Z", "350"],
    ["tie", "2026-12-02T01:00:00Z", "300~"],
    ["lower", "2026-12-01T01:00:00Z", "200"],
    ["not-low", "2026-12-01T01:00:00Z", "350"],
    ["not-low", "2026-12-02T01:00:00Z", "300"],
  ]) recordAmateurPriceMinimum(minima, byId, { content_id, observed_at, price }, since);
  assert.deepEqual(summarizeAmateurSales(all, minima), { total: 4, maxDiscountRate: 80, recordedLowCount: 2 });
  assert.deepEqual(summarizeAmateurSales([], minima), { total: 0, maxDiscountRate: null, recordedLowCount: 0 });
});
