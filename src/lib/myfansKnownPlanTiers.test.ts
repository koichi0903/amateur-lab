import assert from "node:assert/strict";
import test from "node:test";
import { knownPlanTiersForCreator } from "./myfansKnownPlanTiers.ts";

test("the four measured creator ladders retain every supplied payment value", () => {
  for (const creatorId of [194, 198, 429, 434]) {
    const record = knownPlanTiersForCreator(creatorId);
    assert.ok(record?.observedPlans);
    assert.equal(record.recordedAt, "2026-12-21");
    assert.ok(record.observedPlans.length > 0);
  }

  const yano = knownPlanTiersForCreator(429)!;
  assert.deepEqual(yano.observedPlans?.[0].tiers[1], {
    months: 12,
    monthlyPrice: 980,
    paymentMonthly: 1078,
    paymentTotal: 12936,
    discount: "90%OFF",
  });

  const freePlan = knownPlanTiersForCreator(198)?.observedPlans?.[1];
  assert.equal(freePlan?.tiers[0].monthlyPrice, 0);
  assert.equal(freePlan?.tiers[0].paymentMonthly, 0);
  assert.equal(freePlan?.tiers[0].paymentTotal, null);

  const monthlyOnlyTier = knownPlanTiersForCreator(194)?.observedPlans?.[0].tiers[0];
  assert.equal(monthlyOnlyTier?.paymentMonthly, 5500);
  assert.equal(monthlyOnlyTier?.paymentTotal, null);
});

test("Alain keeps the previously implemented ladder data", () => {
  const alain = knownPlanTiersForCreator(27);
  assert.equal(alain?.planName, "いつもの家");
  assert.deepEqual(alain?.tiers?.map(({ months, monthlyAmount }) => [months, monthlyAmount]), [
    [1, 4980], [3, 3984], [6, 3486], [12, 2988],
  ]);
  assert.equal(alain?.observedPlans, undefined);
});
