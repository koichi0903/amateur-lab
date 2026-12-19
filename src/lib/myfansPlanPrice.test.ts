import assert from "node:assert/strict";
import test from "node:test";
import { myfansPlanPriceRecord } from "./myfansPlanPrice.ts";

const base = {
  creator_id: 1,
  follower_count: null,
  post_count: null,
  single_price_min: null,
  single_price_max: null,
  capture_status: "success" as const,
};

test("reads the recommended paid plan and retains its snapshot date", () => {
  const result = myfansPlanPriceRecord({
    ...base,
    snapshot_date: "2026-12-19",
    plan_composition: { plans: [
      { name: "おすすめプラン", displayed_price: "¥ 3,588 ~ / 月" },
      { name: "無料プラン", displayed_price: "¥ 0 / 月" },
    ] },
  });
  assert.deepEqual(result, { label: "¥3,588〜/月", snapshotDate: "2026-12-19", note: null });
});

test("keeps explicit bundle total and monthly conversion together", () => {
  const result = myfansPlanPriceRecord({
    ...base,
    snapshot_date: "2026-12-19",
    plan_composition: { monthly_price: 4980, bundle_total_price: 35856, bundle_months: 12, bundle_monthly_price: 2988 },
  });
  assert.equal(result?.label, "¥4,980/月・12ヶ月一括 ¥35,856（¥2,988/月換算）");
});

test("omits plan price when no captured paid price exists", () => {
  assert.equal(myfansPlanPriceRecord({ ...base, snapshot_date: "2026-12-19", plan_composition: { plans: [{ displayed_price: "¥ 0 / 月" }] } }), null);
  assert.equal(myfansPlanPriceRecord(undefined), null);
});
