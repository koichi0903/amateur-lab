import assert from "node:assert/strict";
import test from "node:test";
import { activeMyfansSaleCampaign, confirmedWorkPriceDrops, myfansDisplayWorkTitle, planData, visibleMyfansChristmasSaleWorks } from "./myfansPublic.ts";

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

test("work titles strip URL fragments from the public label only", () => {
  assert.equal(myfansDisplayWorkTitle("作品 https://myfans.jp/posts/abc | 続き"), "作品 続き");
  assert.equal(myfansDisplayWorkTitle("作品 https: |"), "作品");
});

test("work price drops require a lower price to persist on two distinct latest dates", () => {
  const base = { creator_id: 27, external_work_key: "work-1", title: "作品", work_url: "", is_on_sale: null, view_count: null, likes_count: null, saves_count: null, field_notes: null, capture_status: "success" as const };
  const create = (snapshot_date: string, price: number, id: number) => ({ ...base, snapshot_date, price, id });
  const data = { creators: [], creatorSnapshots: [], captureRuns: [], workAffiliateLinks: [], gachaSnapshots: [], assets: [], workSnapshots: [
    create("2026-12-01", 2000, 1), create("2026-12-02", 1500, 2), create("2026-12-03", 1500, 3),
  ] };
  assert.deepEqual(confirmedWorkPriceDrops(data, 27), [{ title: "作品", oldPrice: 2000, newPrice: 1500, recordDate: "2026-12-03", external_work_key: "work-1" }]);
  data.workSnapshots[2] = create("2026-12-03", 1600, 3);
  assert.deepEqual(confirmedWorkPriceDrops(data, 27), []);
});

test("sale campaign dates select Christmas and year-end shelf periods without reusing Christmas items", () => {
  assert.equal(activeMyfansSaleCampaign(new Date("2026-12-22T08:59:00Z")), "christmas");
  assert.equal(activeMyfansSaleCampaign(new Date("2026-12-28T09:00:00Z")), "yearEnd");
  assert.equal(activeMyfansSaleCampaign(new Date("2027-01-04T00:00:00+09:00")), null);
  assert.deepEqual(visibleMyfansChristmasSaleWorks([], new Date("2026-12-28T18:00:00+09:00")), []);
});
