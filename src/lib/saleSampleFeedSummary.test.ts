import assert from "node:assert/strict";
import test from "node:test";
import {
  hasRecordedLow,
  summarizeSaleSampleFeedWorks,
  type SaleSampleFeedPrice,
} from "./saleSampleFeedSummary";

const standardPrice: SaleSampleFeedPrice = {
  sale_price: 500,
  discount_rate: 20,
  lowest_price: 250,
  is_lowest_price: null,
};

test("an empty, successfully loaded feed reports zero explicitly", () => {
  assert.deepEqual(summarizeSaleSampleFeedWorks([]), {
    total: 0, maxDiscountRate: null, recordedLowCount: 0,
  });
});

test("sale feed stats count and find the maximum throughout the entire eligible cohort", () => {
  const works = [
    ...Array.from({ length: 50 }, () => standardPrice),
    { ...standardPrice, sale_price: 250, discount_rate: 50 },
    { ...standardPrice, sale_price: 130, discount_rate: 87 },
    { ...standardPrice, is_lowest_price: true, lowest_price: null },
  ];
  assert.deepEqual(summarizeSaleSampleFeedWorks(works), {
    total: 53, maxDiscountRate: 87, recordedLowCount: 3,
  });
});

test("unknown or zero price evidence is not a recorded low, but remains eligible", () => {
  const works = [
    { ...standardPrice, lowest_price: null },
    { ...standardPrice, lowest_price: 0, discount_rate: Number.NaN },
  ];
  assert.equal(works.every((work) => !hasRecordedLow(work)), true);
  assert.deepEqual(summarizeSaleSampleFeedWorks(works), {
    total: 2, maxDiscountRate: 20, recordedLowCount: 0,
  });
});
