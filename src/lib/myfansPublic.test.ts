import assert from "node:assert/strict";
import test from "node:test";
import { planData } from "./myfansPublic.ts";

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
