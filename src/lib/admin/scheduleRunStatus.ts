export const SCHEDULE_RUN_STALE_AFTER_MS = 15 * 60 * 1000;

export type ScheduleRunStatus = "running" | "completed" | "failed" | "skipped" | "stale";

export type ScheduleRunLike = {
  status: Exclude<ScheduleRunStatus, "stale">;
  started_at: string | null;
  heartbeat_at?: string | null;
};

export function isScheduleRunStale(
  run: ScheduleRunLike,
  now = Date.now(),
): boolean {
  if (run.status !== "running") return false;

  const lastActivity = run.heartbeat_at ?? run.started_at;
  const lastActivityMs = lastActivity ? Date.parse(lastActivity) : Number.NaN;
  return !Number.isFinite(lastActivityMs) || now - lastActivityMs > SCHEDULE_RUN_STALE_AFTER_MS;
}

export function getEffectiveScheduleRunStatus(
  run: ScheduleRunLike,
  now = Date.now(),
): ScheduleRunStatus {
  return isScheduleRunStale(run, now) ? "stale" : run.status;
}

export type ScheduleJobLike = {
  job_name: string;
  status: string;
  updated_at: string | null;
};

export function getRecoveredStagesAfterFailure(
  jobs: ScheduleJobLike[],
  failureFinishedAt: string | null | undefined,
  recoveryFinishedAt: string | null | undefined,
): string[] {
  const failureMs = failureFinishedAt ? Date.parse(failureFinishedAt) : Number.NaN;
  const recoveryMs = recoveryFinishedAt ? Date.parse(recoveryFinishedAt) : Number.NaN;
  if (!Number.isFinite(failureMs) || !Number.isFinite(recoveryMs) || recoveryMs <= failureMs) return [];

  return [...new Set(jobs
    .filter((job) => {
      const updatedMs = job.updated_at ? Date.parse(job.updated_at) : Number.NaN;
      return job.status === "completed" && Number.isFinite(updatedMs) && updatedMs > failureMs && updatedMs <= recoveryMs;
    })
    .map((job) => job.job_name))];
}

export function formatPriceDataDate(changedAt: string | null | undefined): string | null {
  if (!changedAt) return null;
  const utcValue = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(changedAt) ? changedAt : `${changedAt.replace(" ", "T")}Z`;
  const date = new Date(utcValue);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
