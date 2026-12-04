import assert from "node:assert/strict";
import test from "node:test";
import { compareSaleValue, compareSaleValueRank, SALE_VALUE_WINDOW_MS, type SaleValueOffer } from "./saleValuePriceSeries";

const now = Date.parse("2026-12-04T07:00:00Z");
const work = { price: 300, sale_price: null, sale_end_at: null };
const rental = { display_name: "HD版ストリーミング", period: "7日間", normal_price: 300, sale_price: null };
const download = { display_name: "HD版ダウンロード ＋ HD版ストリーミング", period: "無期限", normal_price: 980, sale_price: 100 };
const observation = (o: SaleValueOffer, stamp: number) => ({
  ...o, changed_at: new Date(stamp).toISOString(), price_kind: o.sale_price ? "sale" as const : "regular" as const,
});

test("same-series rental prices: 300 minus 210, not the 100-yen download or another period", () => {
  const data = [
    observation(download, now - 100),
    observation({ ...rental, period: "無期限", sale_price: 50 }, now - 100),
    observation({ ...rental, sale_price: 210 }, now - 200),
    observation({ ...rental, sale_price: 199 }, now - SALE_VALUE_WINDOW_MS - 1),
    observation({ ...rental, sale_price: 198 }, now + 1),
  ];
  const value = compareSaleValue(work, [download, rental], data, now);
  assert.equal(value.currentPrice, 300);
  assert.equal(value.recordedLow, 210);
  assert.equal(value.difference, 90);
  assert.equal(value.chart?.lowPrice, 210);
  assert.deepEqual(value.chart?.points.map(p => p.price), [210, 300]);
});

test("an advertised active representative sale matches its exact current offer, then expires", () => {
  const onSale = { ...work, sale_price: 200, sale_end_at: new Date(now + 10).toISOString() };
  const offer = { ...rental, sale_price: 200 };
  const history = [observation({ ...rental, sale_price: 210 }, now - 200)];
  const active = compareSaleValue(onSale, [offer], history, now);
  assert.deepEqual([active.isSale, active.currentPrice, active.recordedLow, active.difference], [true, 200, 210, -10]);
  const expired = compareSaleValue(onSale, [offer], history, now + 10);
  assert.deepEqual([expired.isSale, expired.currentPrice, expired.recordedLow, expired.difference], [false, 300, 210, 90]);
});

test("no history, ambiguous offers and historical price collisions do not borrow another series", () => {
  const equalPriceDownload = { ...download, normal_price: 300 };
  const history = [observation({ ...download, sale_price: 300 }, now - 200)];
  for (const candidates of [[rental], [rental, equalPriceDownload], []]) {
    const value = compareSaleValue(work, candidates, history, now);
    assert.deepEqual([value.currentPrice, value.recordedLow, value.difference, value.chart], [300, null, null, null]);
  }
});

test("rank by signed relative gap, then work ID, with unknowns last", () => {
  const make = (id: number, current: number, low: number | null) => ({ work: { id },
    value: compareSaleValue({ ...work, price: current }, [{ ...rental, normal_price: current }],
      low == null ? [] : [observation({ ...rental, normal_price: low }, now - 200)], now),
  });
  assert.deepEqual([
    make(8, 300, 210), make(4, 200, 150), make(3, 200, 200), make(5, 300, 210), make(2, 100, 200), make(1, 10, null),
  ].sort(compareSaleValueRank).map(item => item.work.id), [2, 3, 4, 5, 8, 1]);
});
