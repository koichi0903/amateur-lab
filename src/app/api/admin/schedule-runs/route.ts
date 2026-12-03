import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getEffectiveScheduleRunStatus } from "@/lib/admin/scheduleRunStatus";

const GROUPS = ["daily-0030", "daily-1030", "tue-fri-1800", "sunday-1800"] as const;
export const dynamic = "force-dynamic";
export const revalidate = 0;

type ScheduleRun = {
  run_id: string;
  schedule_group: (typeof GROUPS)[number];
  status: "running" | "completed" | "failed" | "skipped" | "stale";
  started_at: string | null;
  finished_at: string | null;
  heartbeat_at?: string | null;
  error_message: string | null;
  log_file: string | null;
  progress_message?: string | null;
  progress_updated_at?: string | null;
};

type StoredScheduleRun = Omit<ScheduleRun, "status"> & {
  status: "running" | "completed" | "failed" | "skipped";
};

async function readLocalRunProgress(run: Pick<ScheduleRun, "run_id" | "schedule_group">): Promise<Pick<ScheduleRun, "progress_message" | "progress_updated_at">> {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData || !/^[0-9a-f-]{36}$/i.test(run.run_id)) return {};

  try {
    const filePath = resolve(
      localAppData,
      "HakkutsuLAB",
      "scheduled-update-logs",
      `${run.schedule_group}.progress.json`,
    );
    const progress = JSON.parse(await readFile(filePath, "utf8")) as {
      run_id?: string;
      schedule_group?: string;
      message?: string;
      updated_at?: string;
    };
    if (
      progress.run_id !== run.run_id ||
      progress.schedule_group !== run.schedule_group ||
      !progress.message
    ) return {};

    return {
      progress_message: progress.message,
      progress_updated_at: progress.updated_at ?? null,
    };
  } catch {
    return {};
  }
}

export async function GET() {
  const initial = await supabaseAdmin
    .from("scheduled_update_runs")
    .select("run_id,schedule_group,status,started_at,finished_at,heartbeat_at,error_message,log_file")
    .order("started_at", { ascending: false })
    .limit(100);
  let data: unknown[] | null = initial.data as unknown[] | null;
  let error = initial.error;

  if (error?.code === "42703" || error?.code === "PGRST204") {
    const legacy = await supabaseAdmin
      .from("scheduled_update_runs")
      .select("run_id,schedule_group,status,started_at,finished_at,error_message,log_file")
      .order("started_at", { ascending: false })
      .limit(100);
    data = legacy.data as unknown[] | null;
    error = legacy.error;
  }

  if (error) {
    // The update page must remain usable before the migration is applied.
    if (error.code === "42P01" || error.code === "PGRST205") {
      return NextResponse.json({ schedules: [], unavailable: true });
    }
    console.error("Failed to load scheduled update runs", error);
    return NextResponse.json({ error: "Failed to load scheduled update runs" }, { status: 500 });
  }

  const runs = (data ?? []).map((run) => {
    const storedRun = run as StoredScheduleRun;
    return {
      ...storedRun,
      status: getEffectiveScheduleRunStatus(storedRun),
    };
  });
  const schedules = await Promise.all(GROUPS.map(async (group) => {
    const groupRuns = runs.filter((run) => run.schedule_group === group);
    const latest = groupRuns[0] ?? null;
    const latestWithProgress = latest?.status === "running" || latest?.status === "stale"
      ? { ...latest, ...await readLocalRunProgress(latest) }
      : latest;
    return {
      group,
      latest: latestWithProgress,
      lastSuccess: groupRuns.find((run) => run.status === "completed") ?? null,
      lastFailure: groupRuns.find((run) => run.status === "failed" || run.status === "stale") ?? null,
    };
  }));

  return NextResponse.json({ schedules, unavailable: false });
}
