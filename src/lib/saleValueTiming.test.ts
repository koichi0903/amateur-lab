import assert from "node:assert/strict";
import test from "node:test";
import { formatCompactSaleValuePeriod, getSaleValueTiming, getStoredSaleEndMinuteRange } from "./saleValueTiming.ts";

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
test("50% wave includes the full official end minute, not a neighboring minute", () => {
  const range = getStoredSaleEndMinuteRange("2027-01-04T00:59:00");
  assert.deepEqual(range, { start: "2027-01-04T00:59:00", end: "2027-01-04T01:00:00" });
  const includes = (value: string) => value >= range.start && value < range.end;
  for (const v of ["2027-01-04T00:59:00", "2027-01-04T00:59:01", "2027-01-04T00:59:59", "2027-01-04T00:59:59.999999"]) assert.equal(includes(v), true);
  for (const v of ["2027-01-04T00:58:59.999999", "2027-01-04T01:00:00", "2027-01-04T01:00:00.000001"]) assert.equal(includes(v), false);
});
test("stored end minute bounds cross day/year without host timezone dependency", () => {
  assert.deepEqual(getStoredSaleEndMinuteRange("2026-12-31T23:59:00"), { start: "2026-12-31T23:59:00", end: "2027-01-01T00:00:00" });
  assert.deepEqual(getStoredSaleEndMinuteRange("2027-01-03T14:59:00"), { start: "2027-01-03T14:59:00", end: "2027-01-03T15:00:00" });
});
test("malformed or second-specific configuration fails closed", () => {
  for (const invalid of ["2027-01-04T00:59:59", "2027-01-04T00:59:00Z", "2027-02-30T00:59:00", "2027-01-04T24:59:00", "", "2027-01-04 00:59:00"]) assert.throws(() => getStoredSaleEndMinuteRange(invalid));
});
