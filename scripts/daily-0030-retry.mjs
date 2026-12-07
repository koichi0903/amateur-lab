import { spawn } from "node:child_process";
import { config as loadEnv } from "dotenv";
import { mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { checkAndClaimDaily0030Retry, executeClaimedRetry, getDaily0030WindowUtc, jstDateKey } from "./daily-0030-retry-policy.mjs";

const projectDir = process.cwd();
loadEnv({ path: resolve(projectDir, ".env.local"), quiet: true });
loadEnv({ path: resolve(projectDir, ".env"), quiet: true });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceRoleKey) {
  console.error("[daily-0030-retry] Supabase environment variables are missing");
  process.exit(1);
}

const logDir = process.env.HAKKUTSU_SCHEDULE_LOG_DIR
  ?? "F:\\HakkutsuLAB\\workspace\\Users\\DELL\\AppData\\Local\\HakkutsuLAB\\scheduled-update-logs";
const dateKey = jstDateKey();
const window = getDaily0030WindowUtc(dateKey);
const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: runs, error } = await supabase
  .from("scheduled_update_runs")
  .select("run_id,schedule_group,status,started_at,finished_at")
  .eq("schedule_group", "daily-0030")
  .gte("started_at", window.start)
  .lt("started_at", window.end)
  .order("started_at", { ascending: false });

if (error) {
  console.error(`[daily-0030-retry] failed to load 00:30 run: ${error.message}`);
  process.exit(1);
}

await mkdir(logDir, { recursive: true });
const result = await checkAndClaimDaily0030Retry({ runs, dateKey, logDir });
if (!result.retry) {
  console.log(`[daily-0030-retry] no retry: ${result.reason}`);
  process.exit(0);
}

const runner = resolve(projectDir, "scripts", "run-scheduled-update.ps1");
const powershell = process.env.SystemRoot
  ? join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
  : "powershell.exe";
console.log(`[daily-0030-retry] retrying failed run ${result.run.run_id} once; marker=${result.markerPath}`);

await executeClaimedRetry(result, (originalRun) => new Promise((resolveRetry) => {
  const child = spawn(powershell, [
    "-NoProfile",
    "-ExecutionPolicy", "Bypass",
    "-File", runner,
    "daily-0030",
    "-RetryOfRunId", originalRun.run_id,
  ], {
    cwd: projectDir,
    env: process.env,
    stdio: "inherit",
    windowsHide: true,
  });

  child.once("error", (spawnError) => {
    console.error(`[daily-0030-retry] failed to start retry process: ${spawnError.message}`);
    process.exitCode = 1;
    resolveRetry();
  });
  child.once("exit", (code, signal) => {
    if (signal) console.error(`[daily-0030-retry] retry process ended by signal ${signal}`);
    process.exitCode = code ?? 1;
    resolveRetry();
  });
}));
