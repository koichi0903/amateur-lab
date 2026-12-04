import assert from "node:assert/strict";
import { test } from "node:test";
import type { Work } from "@/types/work";
import { selectActressMobileFeature } from "./actressMobileFeature";

const now = Date.parse("2026-12-04T05:00:00Z");
const work = (id: number, fields: Partial<Work> = {}) => ({
  id, title: "Example", price: 500, sale_price: 0, sale_end_at: null, is_on_sale: false, review_count: 0, ...fields,
} as Work);

test("prefers real sales but rejects expired/invalid/uncorroborated sale prices", () => {
  const valid = work(1, { sale_price: 300, sale_end_at: "2026-12-05T00:00:00Z" });
  const expired = work(2, { sale_price: 50, sale_end_at: "2026-12-03T00:00:00Z", is_on_sale: true });
  const invalid = work(3, { sale_price: 30, sale_end_at: "bad date", is_on_sale: true });
  const ambiguous = work(4, { sale_price: 10 });
  const result = selectActressMobileFeature([expired, invalid, ambiguous, valid], new Map(), now);
  assert.equal(result?.work.id, 1);
  assert.equal(result?.price, 300);
  assert.equal(result?.kind, "sale");
});

test("uses only comparable confirmed history for a non-sale record-low label", () => {
  const fake = work(1, { price: 99 });
  const historical = work(2, { price: 300 });
  const charts = new Map([
    [1, {currentPrice: 99, priceHistory: [{price: 99, changedAt: "", priceKind: null, isCurrent: true}]}],
    [2, {currentPrice: 300, priceHistory: [{price: 500, changedAt: "", priceKind: null}, {price: 300, changedAt: "", priceKind: null, isCurrent: true}]}],
  ]);
  const result = selectActressMobileFeature([fake,historical],charts,now);
  assert.equal(result?.work.id, 2);
  assert.equal(result?.kind, "record-low");
  assert.equal(selectActressMobileFeature([fake],charts,now)?.kind,"current");
  assert.equal(selectActressMobileFeature([work(3, {price:0})],charts,now),undefined);
});