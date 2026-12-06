import test from "node:test";
import assert from "node:assert/strict";
import {
  exceedsNewRegisterMissLimit,
  NEW_REGISTER_EMPTY_RESULT_RETRY_MS,
  newRegisterWarningMessage,
  retryEmptyResultOnce,
  toleratedNewRegisterMisses,
} from "./newWorkRegistrationPolicy.ts";

test("returns the first non-empty DMM result without retrying", async () => {
  let calls = 0;
  let waits = 0;
  const result = await retryEmptyResultOnce(
    async () => {
      calls += 1;
      return { id: "item" };
    },
    () => assert.fail("should not retry"),
    async () => { waits += 1; },
  );

  assert.deepEqual(result, { id: "item" });
  assert.equal(calls, 1);
  assert.equal(waits, 0);
});

test("retries an empty result exactly once after the bounded delay", async () => {
  let calls = 0;
  const waits: number[] = [];
  const result = await retryEmptyResultOnce(
    async () => {
      calls += 1;
      return calls === 1 ? null : { id: "item" };
    },
    () => {},
    async (ms) => { waits.push(ms); },
  );

  assert.deepEqual(result, { id: "item" });
  assert.equal(calls, 2);
  assert.deepEqual(waits, [NEW_REGISTER_EMPTY_RESULT_RETRY_MS]);
});

test("returns null after the single retry also produces an empty result", async () => {
  let calls = 0;
  const result = await retryEmptyResultOnce(
    async () => { calls += 1; return null; },
    () => {},
    async () => {},
  );

  assert.equal(result, null);
  assert.equal(calls, 2);
});

test("tolerates only a small fraction of isolated registration misses", () => {
  assert.equal(toleratedNewRegisterMisses(0), 1);
  assert.equal(toleratedNewRegisterMisses(9_776), 9);
  assert.equal(exceedsNewRegisterMissLimit(9_776, 9), false);
  assert.equal(exceedsNewRegisterMissLimit(9_776, 10), true);
  assert.equal(newRegisterWarningMessage(1), "DMM APIで情報を確認できなかった新作1件は、次回の定期更新で再試行します。");
  assert.equal(newRegisterWarningMessage(0), undefined);
});

