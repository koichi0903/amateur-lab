import assert from "node:assert/strict";
import test from "node:test";
import { formatCompactSaleValuePeriod, getSaleValueTiming } from "./saleValueTiming.ts";

const start = "2026-12-01T15:00:00Z";
const end = "2026-12-03T14:59:59.999Z";

test("第3弾 is upcoming before start and active from the start", () => {
  assert.deepEqual(getSaleValueTiming(start, end, Date.parse(start) - 1), { status: "upcoming" });
  assert.deepEqual(getSaleValueTiming(start, end, Date.parse(start)), { status: "active", remainingLabel: "2日0時間0分" });
});

test("Countdown never shows zero minutes as active at the end", () => {
  assert.deepEqual(getSaleValueTiming(start, end, Date.parse(end) - 1), { status: "active", remainingLabel: "1分" });
  assert.deepEqual(getSaleValueTiming(start, end, Date.parse(end)), { status: "ended" });
  assert.deepEqual(getSaleValueTiming(start, end, Date.parse(end) + 1), { status: "ended" });
});

test("Mobile period uses Japan dates, including the year when it changes", () => {
  assert.equal(formatCompactSaleValuePeriod(start, end), "12/2〜12/3");
  assert.equal(formatCompactSaleValuePeriod("2026-12-30T15:00:00Z", "2026-12-31T15:00:00Z"), "2026年12/31〜2027年1/1");
});
