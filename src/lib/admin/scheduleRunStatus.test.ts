import test from "node:test";
import assert from "node:assert/strict";
import {
  SCHEDULE_RUN_STALE_AFTER_MS,
  formatPriceDataDate,
  getEffectiveScheduleRunStatus,
  getRecoveredStagesAfterFailure,
  isScheduleRunStale,
} from "./scheduleRunStatus.ts";

const now = Date.parse("2026-09-23T12:00:00.000Z");

test("uses a recent heartbeat to keep a long-running schedule active", () => {
  assert.equal(
    isScheduleRunStale({
      status: "running",
      started_at: "2026-09-23T00:30:00.000Z",
      heartbeat_at: new Date(now - SCHEDULE_RUN_STALE_AFTER_MS + 1).toISOString(),
    }, now),
    false,
  );
});

test("marks an old running row stale without mutating the database", () => {
  const run = {
    status: "running" as const,
    started_at: "2026-09-23T00:30:00.000Z",
    heartbeat_at: null,
  };
  assert.equal(isScheduleRunStale(run, now), true);
  assert.equal(getEffectiveScheduleRunStatus(run, now), "stale");
  assert.equal(run.status, "running");
});

test("does not mark completed or failed rows stale", () => {
  assert.equal(isScheduleRunStale({ status: "completed", started_at: null }, now), false);
  assert.equal(isScheduleRunStale({ status: "failed", started_at: null }, now), false);
});

test("reports completed price stages between a failure and its later recovery", () => {
  assert.deepEqual(getRecoveredStagesAfterFailure([
    { job_name: "sale", status: "completed", updated_at: "2026-12-07T01:10:00.000Z" },
    { job_name: "ranking", status: "completed", updated_at: "2026-12-07T01:20:00.000Z" },
    { job_name: "score", status: "failed", updated_at: "2026-12-07T01:25:00.000Z" },
    { job_name: "old", status: "completed", updated_at: "2026-12-07T00:10:00.000Z" },
  ], "2026-12-07T01:00:00.000Z", "2026-12-07T02:00:00.000Z"), ["sale", "ranking"]);
  assert.deepEqual(getRecoveredStagesAfterFailure([], "bad", "2026-12-07T02:00:00.000Z"), []);
});

test("formats latest price history date in JST, treating timezone-free DB values as UTC", () => {
  assert.equal(formatPriceDataDate("2026-12-06 15:58:30.807797"), "2026/12/07");
  assert.equal(formatPriceDataDate(null), null);
});
