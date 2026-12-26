import assert from "node:assert/strict";
import test from "node:test";
import { activeMyfansSaleCampaign, buildMyfansWorkPlanMatrix, confirmedWorkPriceDrops, diversifyMyfansPriceSignals, diversifyMyfansYearEndSaleWorks, groupMyfansSeriesWorks, highlightMyfansPlanPriceHistory, myfansDisplayWorkTitle, planData, planPriceHistory, priceAndSaleSignals, pricedCreatorWorks, crossCreatorSaleWorks, recordAgeLabel, selectMyfansSingleWorkShelf, selectMyfansYearEndSaleWorks, visibleMyfansChristmasSaleWorks } from "./myfansPublic.ts";

test("work plan matrix keeps one latest cell value and omits works without inclusion records", () => {
  const works = [
    { external_work_key: "work-a", title: "A", snapshot_date: "2026-12-22" },
    { external_work_key: "work-b", title: "B", snapshot_date: "2026-12-22" },
    { external_work_key: "work-c", title: "C", snapshot_date: "2026-12-22" },
  ] as never[];
  const inclusions = [
    { creator_id: 198, external_work_key: "work-a", plan_name: "Basic", plan_monthly_price: 1000, is_mihoudai_channel: false, observed_at: "2026-12-21T13:00:00Z" },
    { creator_id: 198, external_work_key: "work-a", plan_name: "Basic", plan_monthly_price: 1200, is_mihoudai_channel: false, observed_at: "2026-12-22T13:00:00Z" },
    { creator_id: 198, external_work_key: "work-a", plan_name: "見放題ch", plan_monthly_price: 500, is_mihoudai_channel: true, observed_at: "2026-12-22T13:00:00Z" },
    { creator_id: 198, external_work_key: "work-b", plan_name: "見放題ch", plan_monthly_price: 500, is_mihoudai_channel: true, observed_at: "2026-12-22T13:00:00Z" },
  ];
  const matrix = buildMyfansWorkPlanMatrix(works as never, inclusions);

  assert.equal(matrix.recordCount, 4);
  assert.equal(matrix.rows.length, 2, "works without any inclusion record are omitted");
  assert.deepEqual(matrix.planNames, ["Basic"]);
  assert.equal(matrix.rows[0].plans.get("Basic")?.length, 1);
  assert.equal(matrix.rows[0].plans.get("Basic")?.[0].plan_monthly_price, 1200);
  assert.equal(matrix.rows[0].plans.get("Basic")?.[0].observed_at, "2026-12-22T13:00:00Z");
  assert.equal(matrix.rows[0].mihoudai.length, 1);
  assert.equal(matrix.rows[1].plans.get("Basic")?.length, 0);
  assert.equal(matrix.rows[1].mihoudai.length, 1);
  assert.deepEqual(matrix.observationDays, [{ date: "2026-12-22", count: 3 }, { date: "2026-12-21", count: 1 }]);
});

test("record age labels use Japan calendar days", () => {
  const now = new Date("2026-12-26T03:00:00Z");
  assert.equal(recordAgeLabel("2026-12-26", now), "本日");
  assert.equal(recordAgeLabel("2026-12-25", now), "昨日");
  assert.equal(recordAgeLabel("2026-12-23", now), "3日前");
});

test("planPriceHistory groups recorded monthly starting prices by plan and skips failed captures", () => {
  const data = {
    creatorSnapshots: [
      { creator_id: 7, snapshot_date: "2026-12-20", capture_status: "success", plan_composition: { plans: [{ name: "Plan A", displayed_price: "¥1,200/月" }] } },
      { creator_id: 7, snapshot_date: "2026-12-21", capture_status: "failed", plan_composition: { plans: [{ name: "Plan A", displayed_price: "¥900/月" }] } },
      { creator_id: 7, snapshot_date: "2026-12-22", capture_status: "partial", plan_composition: { plans: [{ name: "Plan A", displayed_price: "¥1,200/月" }, { name: "Plan B", displayed_price: "¥0/月" }] } },
    ],
  } as unknown as Parameters<typeof planPriceHistory>[0];

  assert.deepEqual(planPriceHistory(data, 7), [
    { name: "Plan A", observations: [{ date: "2026-12-20", price: 1200 }, { date: "2026-12-22", price: 1200 }] },
  ]);
});

test("plan price history highlights recent changes before large historical differences", () => {
  const entries = [
    { creatorId: 1, creatorName: "A", handle: "a", name: "large historical change", observations: [{ date: "2026-12-01", price: 5000 }, { date: "2026-12-20", price: 1000 }, { date: "2026-12-22", price: 1000 }] },
    { creatorId: 2, creatorName: "B", handle: "b", name: "recent move", observations: [{ date: "2026-12-01", price: 2000 }, { date: "2026-12-20", price: 2000 }, { date: "2026-12-22", price: 2500 }] },
    { creatorId: 3, creatorName: "C", handle: "c", name: "stable", observations: [{ date: "2026-12-02", price: 3000 }, { date: "2026-12-22", price: 3000 }] },
  ];
  const result = highlightMyfansPlanPriceHistory(entries, 2);
  assert.deepEqual(result.map((entry) => entry.name), ["recent move", "large historical change"]);
  assert.equal(result[0].recentChange, 500);
  assert.equal(result[1].change, -4000);
});

test("planData reads the recommended price and included count from current nested snapshots", () => {
  const plan = planData({
    snapshot_date: "2026-12-19",
    creator_id: 429,
    follower_count: null,
    post_count: null,
    plan_composition: {
      plans: [
        { name: "おすすめ plan", displayed_price: "¥ 980 ~ / 月", included_count: 6 },
        { name: "無料プラン", displayed_price: "¥ 0 / 月", included_count: 13 },
      ],
    },
    single_price_min: null,
    single_price_max: null,
    capture_status: "success",
  });

  assert.equal(plan.label, "¥ 980 ~ / 月");
  assert.equal(plan.includedWorks, 6);
  assert.equal(plan.unitPrice, 163);
});

test("work shelves keep the newest non-null price when the latest capture has null", () => {
  const base = { creator_id: 27, external_work_key: "work-a", title: "A", work_url: "", view_count: null, likes_count: null, saves_count: null, field_notes: null };
  const data = {
    creators: [], creatorSnapshots: [], workPlanInclusions: [], captureRuns: [], workAffiliateLinks: [], gachaSnapshots: [], assets: [],
    workSnapshots: [
      { ...base, id: 1, snapshot_date: "2026-12-20", price: 2000, is_on_sale: false, capture_status: "success" as const },
      { ...base, id: 2, snapshot_date: "2026-12-21", price: 1500, is_on_sale: true, capture_status: "success" as const },
      { ...base, id: 3, snapshot_date: "2026-12-22", price: null, is_on_sale: null, capture_status: "success" as const },
    ],
  } as never;
  assert.equal(pricedCreatorWorks(data)[0].price, 1500);
  assert.equal(pricedCreatorWorks(data)[0].snapshot_date, "2026-12-21");
  assert.equal(crossCreatorSaleWorks(data)[0].price, 1500);
});

test("work titles strip URL fragments from the public label only", () => {
  assert.equal(myfansDisplayWorkTitle("作品 https://myfans.jp/posts/abc | 続き"), "作品 続き");
  assert.equal(myfansDisplayWorkTitle("作品 https: |"), "作品");
});

test("work titles remove decorative divider rules", () => {
  assert.equal(myfansDisplayWorkTitle("最新作 ◆――◆ 特別編"), "最新作 特別編");
});

test("single work shelf rotates creators and caps their visible share", () => {
  const works = Array.from({ length: 20 }, (_, index) => ({
    creator_id: index < 12 ? 23 : index < 16 ? 24 : 25,
    snapshot_date: `2026-12-${String(20 + (index % 2)).padStart(2, "0")}`,
    external_work_key: String(index),
    title: String(index),
    work_url: "",
    price: 1000,
    is_on_sale: false,
    view_count: null,
    likes_count: null,
    saves_count: null,
    field_notes: null,
    capture_status: "success" as const,
    id: index,
  }));
  const selected = selectMyfansSingleWorkShelf(works, 12, 2);
  assert.equal(selected.length, 6);
  assert.deepEqual(selected.reduce<Record<number, number>>((counts, work) => ({ ...counts, [work.creator_id]: (counts[work.creator_id] ?? 0) + 1 }), {}), { 23: 2, 24: 2, 25: 2 });
});

test("single work shelf keeps only the latest row for each creator and work key", () => {
  const base = { creator_id: 23, external_work_key: "post-a", title: "work", work_url: "", price: 1000, is_on_sale: false, view_count: null, likes_count: null, saves_count: null, field_notes: null, capture_status: "success" as const };
  const selected = selectMyfansSingleWorkShelf([
    { ...base, id: 1, snapshot_date: "2026-12-20" },
    { ...base, id: 2, snapshot_date: "2026-12-21" },
    { ...base, external_work_key: "post-b", id: 3, snapshot_date: "2026-12-21" },
  ], 10, 10);
  assert.equal(selected.length, 2);
  assert.equal(selected.find((work) => work.external_work_key === "post-a")?.id, 2);
});

test("series grouping retains each individual work link", () => {
  const base = { creator_id: 434, title: "同じ作品タイトル", snapshot_date: "2026-12-21", work_url: "", price: 1200, is_on_sale: null, view_count: null, likes_count: null, saves_count: null, field_notes: null, capture_status: "success" as const };
  const grouped = groupMyfansSeriesWorks([
    { ...base, id: 1, external_work_key: "part-1" },
    { ...base, id: 2, external_work_key: "part-2" },
  ]);
  assert.equal(grouped.length, 1);
  assert.deepEqual(grouped[0].works.map((work) => work.external_work_key), ["part-1", "part-2"]);
});

test("series grouping keeps same-title works from different creators separate", () => {
  const base = { title: "same title", snapshot_date: "2026-12-21", work_url: "", price: 1200, is_on_sale: null, view_count: null, likes_count: null, saves_count: null, field_notes: null, capture_status: "success" as const };
  const grouped = groupMyfansSeriesWorks([
    { ...base, creator_id: 434, id: 1, external_work_key: "part-1" },
    { ...base, creator_id: 429, id: 2, external_work_key: "part-2" },
  ]);
  assert.equal(grouped.length, 2);
});

test("work price drops require a lower price to persist on two distinct latest dates", () => {
  const base = { creator_id: 27, external_work_key: "work-1", title: "作品", work_url: "", is_on_sale: null, view_count: null, likes_count: null, saves_count: null, field_notes: null, capture_status: "success" as const };
  const create = (snapshot_date: string, price: number, id: number) => ({ ...base, snapshot_date, price, id });
  const data = { creators: [], creatorSnapshots: [], workPlanInclusions: [], captureRuns: [], workAffiliateLinks: [], gachaSnapshots: [], assets: [], workSnapshots: [
    create("2026-12-01", 2000, 1), create("2026-12-02", 1500, 2), create("2026-12-03", 1500, 3),
  ] };
  assert.deepEqual(confirmedWorkPriceDrops(data, 27), [{ title: "作品", oldPrice: 2000, newPrice: 1500, recordDate: "2026-12-03", external_work_key: "work-1" }]);
  data.workSnapshots[2] = create("2026-12-03", 1600, 3);
  assert.deepEqual(confirmedWorkPriceDrops(data, 27), []);
});

test("TOP price signals group same creator titles and prefer the recorded price drop with previous price", () => {
  const creator = { id: 27, display_name: "アラン", myfans_url: "", affiliate_profile_url: "", genre: "", is_active: true, roster_role: null };
  const work = (external_work_key: string, title: string, date: string, price: number, id: number) => ({
    id, creator_id: 27, external_work_key, title, snapshot_date: date, work_url: "", price,
    is_on_sale: price < 5000, view_count: null, likes_count: null, saves_count: null, field_notes: null, capture_status: "success" as const,
  });
  const signals = priceAndSaleSignals({
    creators: [creator], creatorSnapshots: [], workPlanInclusions: [],
    captureRuns: [{ creator_id: 27, snapshot_date: "2026-12-21", status: "success", discovered_works: 2, recorded_works: 2, observed_at: "2026-12-21T00:00:00Z" }],
    workAffiliateLinks: [], gachaSnapshots: [], assets: [], workSnapshots: [
      work("stable", "同じ表示タイトル", "2026-12-21", 4200, 1),
      work("drop", "同じ表示タイトル", "2026-12-19", 5000, 2),
      work("drop", "同じ表示タイトル", "2026-12-20", 4200, 3),
      work("drop", "同じ表示タイトル", "2026-12-21", 4200, 4),
      ...Array.from({ length: 12 }, (_, index) => work(`sale-${index}`, `別タイトル${index}`, "2026-12-21", 1200, index + 5)),
    ],
  }, { priceDropsOnly: true });
  assert.equal(signals.length, 1);
  const groupedTitleSignals = signals.filter((signal) => signal.title === "同じ表示タイトル");
  assert.equal(groupedTitleSignals.length, 1);
  assert.equal(groupedTitleSignals[0].signal, "price_drop");
  assert.equal(groupedTitleSignals[0].previousPrice, 5000);
  assert.equal(groupedTitleSignals[0].price, 4200);
  assert.equal(signals[0].signal, "price_drop");
});

test("TOP confirms only a three day drop and uses the earliest recorded price", () => {
  const creator = { id: 27, display_name: "Creator", myfans_url: "https://myfans.jp/creator", affiliate_profile_url: "", genre: "", is_active: true, roster_role: null };
  const work = (key: string, date: string, price: number, id: number) => ({
    id, creator_id: 27, external_work_key: key, title: key, snapshot_date: date, work_url: "", price,
    is_on_sale: false, view_count: null, likes_count: null, saves_count: null, field_notes: null, capture_status: "success" as const,
  });
  const signals = priceAndSaleSignals({
    creators: [creator], creatorSnapshots: [], workPlanInclusions: [],
    captureRuns: [{ creator_id: 27, snapshot_date: "2026-12-21", status: "success", discovered_works: 2, recorded_works: 2, observed_at: "2026-12-21T12:00:00Z" }],
    workAffiliateLinks: [], gachaSnapshots: [], assets: [], workSnapshots: [
      work("confirmed", "2026-12-19", 5000, 1), work("confirmed", "2026-12-20", 4200, 2), work("confirmed", "2026-12-21", 4200, 3),
      work("one-day-only", "2026-12-19", 5000, 4), work("one-day-only", "2026-12-20", 4200, 5),
    ],
  });
  assert.equal(signals.length, 1);
  assert.equal(signals[0].external_work_key, "confirmed");
  assert.equal(signals[0].previousPrice, 5000);
  assert.equal(signals[0].price, 4200);
  assert.equal(signals[0].previousPrice! - signals[0].price!, 800);
});

test("TOP price records collapse matching title and price movement rows", () => {
  const work = (key: string, date: string, price: number, id: number) => ({
    id, creator_id: 27, external_work_key: key, title: "Same Title", snapshot_date: date, work_url: "", price,
    is_on_sale: false, view_count: null, likes_count: null, saves_count: null, field_notes: null, capture_status: "success" as const,
  });
  const signals = priceAndSaleSignals({
    creators: [], creatorSnapshots: [], workPlanInclusions: [], workAffiliateLinks: [], gachaSnapshots: [], assets: [],
    captureRuns: [{ creator_id: 27, snapshot_date: "2026-12-21", status: "success", discovered_works: 2, recorded_works: 2, observed_at: "2026-12-21T00:00:00Z" }],
    workSnapshots: [
      work("a", "2026-12-19", 5000, 1), work("a", "2026-12-20", 4200, 2), work("a", "2026-12-21", 4200, 3),
      work("b", "2026-12-19", 5000, 4), work("b", "2026-12-20", 4200, 5), work("b", "2026-12-21", 4200, 6),
    ],
  });
  assert.equal(signals.length, 1);
  assert.equal(signals[0].sameTitleCount, 2);
});

test("TOP chooses the newest non-failed run and ignores rows after its date", () => {
  const creator = { id: 27, display_name: "Creator", myfans_url: "https://myfans.jp/creator", affiliate_profile_url: "", genre: "", is_active: true, roster_role: null };
  const work = (date: string, price: number, id: number) => ({
    id, creator_id: 27, external_work_key: "work", title: "work", snapshot_date: date, work_url: "", price,
    is_on_sale: false, view_count: null, likes_count: null, saves_count: null, field_notes: null, capture_status: "success" as const,
  });
  const signals = priceAndSaleSignals({
    creators: [creator], creatorSnapshots: [], workPlanInclusions: [],
    captureRuns: [
      { creator_id: 27, snapshot_date: "2026-12-21", status: "failed", discovered_works: 0, recorded_works: 0, observed_at: "2026-12-21T23:00:00Z" },
      { creator_id: 27, snapshot_date: "2026-12-21", status: "partial", discovered_works: 1, recorded_works: 1, observed_at: "2026-12-21T20:00:00Z" },
      { creator_id: 27, snapshot_date: "2026-12-20", status: "success", discovered_works: 1, recorded_works: 1, observed_at: "2026-12-20T20:00:00Z" },
    ],
    workAffiliateLinks: [], gachaSnapshots: [], assets: [], workSnapshots: [
      work("2026-12-19", 5000, 1), work("2026-12-20", 4200, 2), work("2026-12-21", 4200, 3), work("2026-12-22", 100, 4),
    ],
  });
  assert.equal(signals.length, 1);
  assert.equal(signals[0].previousPrice, 5000);
  assert.equal(signals[0].price, 4200);
});

test("sale campaign dates select Christmas and year-end shelf periods without reusing Christmas items", () => {
  assert.equal(activeMyfansSaleCampaign(new Date("2026-12-22T08:59:00Z")), "christmas");
  assert.equal(activeMyfansSaleCampaign(new Date("2026-12-28T09:00:00Z")), "yearEnd");
  assert.equal(activeMyfansSaleCampaign(new Date("2027-01-04T00:00:00+09:00")), null);
  assert.deepEqual(visibleMyfansChristmasSaleWorks([], new Date("2026-12-28T18:00:00+09:00")), []);
});

test("Christmas shelf keeps every recorded eligible item throughout the campaign", () => {
  const works = ["first-wave", "second-wave", "later-wave"].map((post_id, index) => ({
    post_id, title: post_id, creator_name: "Creator", price: 100 as const,
    snapshot_date: `2026-12-${21 + index}`, affiliate_url: `https://example.test/${post_id}`,
  }));
  assert.equal(visibleMyfansChristmasSaleWorks(works, new Date("2026-12-23T12:00:00+09:00")).length, 3);
});

test("price record selection caps creator and price-band concentration without inventing rows", () => {
  const signals = [
    ...Array.from({ length: 12 }, (_, index) => ({ creator_id: 23, price: 3980, signal: "price_drop" as const, snapshot_date: `2026-12-${String(22 - index % 3).padStart(2, "0")}` })),
    { creator_id: 24, price: 1200, signal: "price_drop" as const, snapshot_date: "2026-12-20" },
    { creator_id: 25, price: 6800, signal: "price_drop" as const, snapshot_date: "2026-12-19" },
    { creator_id: 26, price: 12500, signal: "sale" as const, snapshot_date: "2026-12-18" },
  ];
  const selected = diversifyMyfansPriceSignals(signals, 12);
  assert.equal(selected.length, 7);
  assert.ok(new Set(selected.map((item) => item.creator_id)).size > 1);
  assert.ok(selected.filter((item) => item.creator_id === 23).length <= 4);
  assert.ok(selected.every((item) => signals.includes(item)));
});

test("year-end sale shelf shows at most four works per creator in twelve slots", () => {
  const works = [
    ...Array.from({ length: 12 }, (_, index) => ({ creator_name: "A", snapshot_date: `2026-12-${String(28 - index).padStart(2, "0")}` })),
    ...Array.from({ length: 8 }, (_, index) => ({ creator_name: `B${index % 2}`, snapshot_date: `2026-12-${String(20 - index).padStart(2, "0")}` })),
  ];
  const selected = diversifyMyfansYearEndSaleWorks(works);
  assert.equal(selected.length, 12);
  assert.ok(selected.filter((work) => work.creator_name === "A").length <= 4);
});

test("year-end selector compares the last pre-window recorded price with the latest price and keeps the all-time low", () => {
  const creators = [
    { id: 23, display_name: "えむ。", myfans_url: "https://myfans.jp/em", affiliate_profile_url: "", genre: "", is_active: true, roster_role: null },
    { id: 24, display_name: "人妻あやか", myfans_url: "https://myfans.jp/ayaka", affiliate_profile_url: "", genre: "", is_active: true, roster_role: null },
  ];
  const links = [
    { post_id: "drop", creator_id: 23, affiliate_url: "https://example.test/drop" },
    { post_id: "null-latest", creator_id: 24, affiliate_url: "https://example.test/null" },
    { post_id: "no-link", creator_id: 23, affiliate_url: "" },
  ];
  const base = { creator_id: 23, external_work_key: "drop", title: "作品", work_url: "", is_on_sale: null, view_count: null, likes_count: null, saves_count: null, field_notes: null, capture_status: "partial" as const };
  const row = (id: number, external_work_key: string, creator_id: number, snapshot_date: string, price: number | null) => ({ ...base, id, external_work_key, creator_id, snapshot_date, price });
  const selected = selectMyfansYearEndSaleWorks({ creators, workAffiliateLinks: links, workSnapshots: [
    row(1, "drop", 23, "2026-12-15T15:00:00.000Z", 4980),
    row(2, "drop", 23, "2026-12-28T08:59:59.000Z", 4980),
    row(3, "drop", 23, "2026-12-28T09:00:00.000Z", 300),
    row(4, "drop", 23, "2026-12-29T15:00:00.000Z", 100),
    row(5, "drop", 23, "2026-12-30T15:00:00.000Z", 120),
    row(6, "null-latest", 24, "2026-12-15T15:00:00.000Z", 5000),
    row(7, "null-latest", 24, "2026-12-19T15:00:00.000Z", 100),
    row(8, "null-latest", 24, "2026-12-20T15:00:00.000Z", null),
    row(9, "no-link", 23, "2026-12-15T15:00:00.000Z", 5000),
    row(10, "no-link", 23, "2026-12-20T15:00:00.000Z", 100),
  ] }, new Date("2027-01-01T00:00:00+09:00"));
  assert.deepEqual(selected.map(({ regular_price, sale_price, record_low, is_record_low }) => ({ regular_price, sale_price, record_low, is_record_low })), [
    { regular_price: 4980, sale_price: 120, record_low: 100, is_record_low: false },
  ]);
  assert.deepEqual(selectMyfansYearEndSaleWorks({ creators, workAffiliateLinks: links, workSnapshots: [row(1, "drop", 23, "2026-12-15T15:00:00.000Z", 4980), row(2, "drop", 23, "2026-12-29T15:00:00.000Z", 100)] }, new Date("2026-12-28T17:59:59+09:00")), []);
});

test("Christmas sale data backtest selects the two ¥100 price drops and excludes the null-price work", () => {
  const creatorNames = ["えむ。", "ミル", "人妻あやか"];
  const creators = creatorNames.map((display_name, index) => ({ id: index + 23, display_name, myfans_url: `https://myfans.jp/${index}`, affiliate_profile_url: "", genre: "", is_active: true, roster_role: null }));
  const postIds = ["027f6f1e-f647-47d4-a801-c31a33901507", "9ad03021-c4d1-4091-9b93-23949e6c6577", "f9e86b0e-523e-441f-82ca-ed7bab50c842"];
  const workAffiliateLinks = postIds.map((post_id, index) => ({ post_id, creator_id: index + 23, affiliate_url: `https://example.test/${index}` }));
  const base = { creator_id: 23, external_work_key: postIds[0], title: "作品", work_url: "", is_on_sale: null, view_count: null, likes_count: null, saves_count: null, field_notes: null, capture_status: "partial" as const };
  const workSnapshots = [
    { ...base, id: 1, snapshot_date: "2026-12-15T15:00:00.000Z", price: 4980 },
    { ...base, id: 2, snapshot_date: "2026-12-20T15:00:00.000Z", price: 100 },
    { ...base, creator_id: 24, external_work_key: postIds[1], id: 3, snapshot_date: "2026-12-15T15:00:00.000Z", price: 5000 },
    { ...base, creator_id: 24, external_work_key: postIds[1], id: 4, snapshot_date: "2026-12-20T15:00:00.000Z", price: 100 },
    { ...base, creator_id: 25, external_work_key: postIds[2], id: 5, snapshot_date: "2026-12-15T15:00:00.000Z", price: 5000 },
    { ...base, creator_id: 25, external_work_key: postIds[2], id: 6, snapshot_date: "2026-12-16T15:00:00.000Z", price: null },
    { ...base, creator_id: 25, external_work_key: postIds[2], id: 7, snapshot_date: "2026-12-17T15:00:00.000Z", price: null },
    { ...base, creator_id: 25, external_work_key: postIds[2], id: 8, snapshot_date: "2026-12-20T15:00:00.000Z", price: null },
  ];
  const selected = selectMyfansYearEndSaleWorks({ creators, workAffiliateLinks, workSnapshots }, new Date("2026-12-21T00:00:00+09:00"), "2026-12-18T00:00:00+09:00");
  assert.deepEqual(selected.map((work) => [work.post_id, work.regular_price, work.sale_price, work.record_low]), [
    [postIds[0], 4980, 100, 100],
    [postIds[1], 5000, 100, 100],
  ]);
});
