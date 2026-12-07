import { open, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

export function jstDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function getDaily0030WindowUtc(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) throw new Error("dateKey must be YYYY-MM-DD");
  const [, year, month, day] = match;
  const localMidnightUtc = Date.UTC(Number(year), Number(month) - 1, Number(day)) - 9 * 60 * 60 * 1000;
  return {
    start: new Date(localMidnightUtc).toISOString(),
    end: new Date(localMidnightUtc + 60 * 60 * 1000).toISOString(),
  };
}

export function selectDaily0030Run(rows, dateKey) {
  const { start, end } = getDaily0030WindowUtc(dateKey);
  const startMs = Date.parse(start);
  const endMs = Date.parse(end);
  return (rows ?? [])
    .filter((row) => {
      const startedAt = Date.parse(row.started_at ?? "");
      return Number.isFinite(startedAt) && startedAt >= startMs && startedAt < endMs;
    })
    .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))[0] ?? null;
}

export function getRetryDecision(run) {
  if (!run) return { retry: false, reason: "00:30 run not found" };
  if (run.status === "completed") return { retry: false, reason: "00:30 run already completed" };
  if (run.status === "running") return { retry: false, reason: "00:30 run is still running" };
  if (run.status !== "failed") return { retry: false, reason: `status is ${run.status}` };
  return { retry: true, reason: "00:30 run failed", originalRunId: run.run_id };
}

export async function checkAndClaimDaily0030Retry({
  runs,
  dateKey,
  logDir,
}) {
  const run = selectDaily0030Run(runs, dateKey);
  const decision = getRetryDecision(run);
  if (!decision.retry) return { ...decision, run };

  const markerPath = getRetryMarkerPath(logDir, dateKey, run.run_id);
  const claimed = await claimRetryOnce(markerPath, {
    dateKey,
    originalRunId: run.run_id,
    claimedAt: new Date().toISOString(),
  });
  return claimed
    ? { retry: true, reason: decision.reason, run, markerPath }
    : { retry: false, reason: "retry already claimed", run, markerPath };
}

export async function executeClaimedRetry(result, retry) {
  if (!result?.retry || !result.run) return { attempted: false };
  await retry(result.run);
  return { attempted: true, originalRunId: result.run.run_id };
}

export function getRetryMarkerPath(logDir, dateKey, originalRunId) {
  if (!/^[0-9a-f-]{36}$/i.test(originalRunId ?? "")) {
    throw new Error("originalRunId must be a UUID");
  }
  return join(logDir, `daily-0030-retry-${dateKey}-${originalRunId}.json`);
}

export async function claimRetryOnce(markerPath, metadata) {
  await mkdir(dirname(markerPath), { recursive: true });
  let handle;
  try {
    handle = await open(markerPath, "wx");
  } catch (error) {
    if (error?.code === "EEXIST") return false;
    throw error;
  }

  try {
    await handle.writeFile(`${JSON.stringify(metadata, null, 2)}\n`, "utf8");
  } finally {
    await handle.close();
  }
  return true;
}
