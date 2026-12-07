import test from "node:test";
import assert from "node:assert/strict";
import {
  exceedsNewRegisterMissLimit,
  NEW_REGISTER_EMPTY_RESULT_RETRY_MS,
  newRegisterWarningMessage,
  retryEmptyResultOnce,
  toleratedNewRegisterMisses,
} from "./newWorkRegistrationPolicy.ts";

test("retries an empty DMM result once and then returns the recovered item", async () => {
  let calls = 0;
  const waits: number[] = [];
  const result = await retryEmptyResultOnce(
    async () => {
      calls += 1;
      return calls === 1 ? null : { id: "recovered" };
    },
    () => {},
    async (ms) => { waits.push(ms); },
  );

  assert.deepEqual(result, { id: "recovered" });
  assert.equal(calls, 2);
  assert.deepEqual(waits, [NEW_REGISTER_EMPTY_RESULT_RETRY_MS]);
});

test("tolerates one isolated work failure but rejects a broad failure rate", () => {
  assert.equal(toleratedNewRegisterMisses(0), 1);
  assert.equal(toleratedNewRegisterMisses(9_776), 9);
  assert.equal(exceedsNewRegisterMissLimit(9_776, 1), false);
  assert.equal(exceedsNewRegisterMissLimit(9_776, 9), false);
  assert.equal(exceedsNewRegisterMissLimit(9_776, 10), true);
  assert.equal(
    newRegisterWarningMessage(1),
    "作品 1 件を今回スキップしました。次回の新作更新で再試行します。",
  );
  assert.equal(newRegisterWarningMessage(0), undefined);
});
