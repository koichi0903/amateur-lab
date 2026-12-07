import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkAndClaimDaily0030Retry,
  executeClaimedRetry,
  getDaily0030WindowUtc,
  getRetryDecision,
  jstDateKey,
} from "./daily-0030-retry-policy.mjs";

test("JST retry window maps the local day to UTC and selects only that day's 00:30 run", () => {
  const key = "2026-12-07";
  assert.deepEqual(getDaily0030WindowUtc(key), {
    start: "2026-12-06T15:00:00.000Z",
    end: "2026-12-06T16:00:00.000Z",
  });
  assert.equal(jstDateKey(new Date("2026-12-06T15:30:00Z")), key);
  assert.equal(getRetryDecision({ status: "running" }).retry, false);
  assert.equal(getRetryDecision({ status: "completed" }).retry, false);
});

test("intentionally failed run is claimed once by date plus original run ID", async () => {
  const logDir = await mkdtemp(join(tmpdir(), "daily-0030-retry-test-"));
  try {
    const failedRun = {
      run_id: "12345678-1234-1234-1234-123456789abc",
      status: "failed",
      started_at: "2026-12-06T15:30:00.000Z",
    };
    const first = await checkAndClaimDaily0030Retry({ runs: [failedRun], dateKey: "2026-12-07", logDir });
    const second = await checkAndClaimDaily0030Retry({ runs: [failedRun], dateKey: "2026-12-07", logDir });
    assert.equal(first.retry, true);
    let executions = 0;
    const executed = await executeClaimedRetry(first, async (run) => {
      executions += 1;
      assert.equal(run.run_id, failedRun.run_id);
    });
    assert.deepEqual(executed, { attempted: true, originalRunId: failedRun.run_id });
    assert.equal(second.retry, false);
    assert.deepEqual(await executeClaimedRetry(second, async () => { executions += 1; }), { attempted: false });
    assert.equal(executions, 1);
    assert.equal(second.reason, "retry already claimed");
    assert.match(first.markerPath, /daily-0030-retry-2026-12-07-12345678-1234-1234-1234-123456789abc\.json$/);

    const running = await checkAndClaimDaily0030Retry({
      runs: [{ ...failedRun, status: "running" }], dateKey: "2026-12-07", logDir,
    });
    assert.equal(running.retry, false);
  } finally {
    await rm(logDir, { recursive: true, force: true });
  }
});
