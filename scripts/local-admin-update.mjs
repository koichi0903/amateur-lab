import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { config as loadEnv } from "dotenv";
import { readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { resolve } from "node:path";
import {
  buildRevalidationHeaders,
  continueAmateurApiCatalogRun,
  describeReadinessFailure,
  findAvailablePort,
  getAmateurApiCatalogCompletionError,
  getAmateurApiCatalogRunAction,
  getCurrentRunJobOutcome,
  getProductionRevalidationEndpoint,
  getRevalidationSiteUrls,
  getScheduledTaskCompletionMessages,
  getScheduledTaskNames,
  isSuccessfulTaskResponse,
  requestScheduledTaskResult,
  requestReadinessAttempt,
  reportScheduledTaskError,
  reportScheduledTaskSequence,
  runWithSingleRetry,
  runTaskSequence,
  shouldContinueScheduledTask,
  writeFileWithRetry,
} from "./local-admin-update-helpers.mjs";

loadEnv({ path: resolve(process.cwd(), ".env.local"), quiet: true });

const TASKS = {
  "reserve-full": { label: "Reserve full weekly pass", path: "/api/update-reserve?mode=full", jobName: "reserve" },
  "sample-movie-retry": { label: "通常サンプル動画の週次再試行", path: "/api/admin/fill-sample-movie?mode=retry", jobName: "sample_movie_retry", backgroundJob: true },
  reserve: { label: "予約作品更新", path: "/api/update-reserve", jobName: "reserve" },
  new: { label: "新作更新", path: "/api/update-new", jobName: "new_update" },
  "semi-new": { label: "準新作更新", path: "/api/update-semi-new", jobName: "semi_new" },
  old: { label: "旧作更新", path: "/api/update-old", jobName: "old" },
  sale: { label: "セール更新", path: "/api/update-sale", jobName: "sale" },
  "ended-sale": { label: "終了セール更新", path: "/api/update-ended-sale", jobName: "ended_sale" },
  stage: { label: "Stage同期", path: "/api/sync/update-stage", jobName: "stage" },
  review: { label: "レビュー更新", path: "/api/review-update", repeat: true, jobName: "review" },
  ranking: { label: "ランキング更新", path: "/api/dmm-ranking", jobName: "ranking" },
  score: { label: "スコア更新", path: "/api/score-update", jobName: "score" },
  "missing-prices": { label: "価格補完", path: "/api/update-missing-prices", jobName: "missing_prices" },
  "amateur-api-catalog": { label: "素人作品API全件補完", path: "/api/admin/fanza-amateur-api-catalog", jobName: "amateur_api_catalog" },
  "amateur-limited-time-sale": { label: "素人期間限定セール取得", path: "/api/cron/fanza-amateur-limited-time-sale", scheduleToken: true },
};

TASKS["amateur-mp4-completion"] = {
  label: "素人作品MP4補完",
  path: "/api/admin/fanza-amateur-mp4-completion",
};

const ALL_TASKS = [
  "reserve",
  "new",
  "semi-new",
  "old",
  "sale",
  "ended-sale",
  "stage",
  "review",
  "ranking",
  "score",
];

const TASK_GROUPS = {
  "daily-0030": ["reserve", "new", "old", "sale", "ended-sale", "ranking", "amateur-limited-time-sale", "amateur-mp4-completion"],
  "daily-1030": ["sale", "ended-sale", "ranking", "score", "amateur-api-catalog", "amateur-limited-time-sale"],
  // This Windows task fires Tuesday and Friday at 18:00. Keep the two jobs
  // sequential in one runner to avoid competing for the local-update mutex.
  // Tuesday restores the semi-new price refresh; Friday runs both jobs.
  "tue-fri-1800": new Date().getDay() === 5 ? ["review", "semi-new"] : ["semi-new"],
  "sunday-1800": ["reserve-full", "missing-prices", "sample-movie-retry"],
};

const LOCAL_UPDATE_DIST_DIR = ".next-local-update-production-scheduled";
const LOCAL_UPDATE_BUILD_SUCCESS_MARKER = ".local-update-build-success";

async function revalidateProduction(tasks) {
  if (tasks.length === 0) return;

  const siteUrls = getRevalidationSiteUrls(process.env.NEXT_PUBLIC_SITE_URL);
  const cronSecret = process.env.CRON_SECRET?.trim();
  const signingSecret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!cronSecret && !signingSecret) {
    throw new Error(
      "[再検証] CRON_SECRET と SUPABASE_SERVICE_ROLE_KEY の両方が未設定です。",
    );
  }

  const body = JSON.stringify({ tasks });
  const timestamp = Date.now().toString();
  const headers = buildRevalidationHeaders({ cronSecret, signingSecret, timestamp, body });

  const failures = [];
  for (const siteUrl of siteUrls) {
    const endpointResult = getProductionRevalidationEndpoint(siteUrl);
    if (endpointResult.error) {
      failures.push(endpointResult.error);
      continue;
    }

    try {
      const response = await fetch(endpointResult.endpoint, {
        method: "POST",
        headers,
        body,
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      console.log(`[再検証] 本番キャッシュを更新しました: ${tasks.join(", ")}`);
      return siteUrl;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${siteUrl}: ${message}`);
    }
  }

  throw new Error(`[再検証] 本番キャッシュの更新に失敗しました: ${failures.join(" / ")}`);
}

async function warmProductionSitemaps(siteUrl) {
  const indexUrl = new URL("/sitemap.xml", siteUrl);
  const indexResponse = await fetch(indexUrl, {
    headers: { accept: "application/xml" },
    signal: AbortSignal.timeout(120_000),
  });
  if (!indexResponse.ok) {
    throw new Error(`[サイトマップ温め] sitemap.xml が HTTP ${indexResponse.status} です。`);
  }

  const indexXml = await indexResponse.text();
  const sitemapUrls = [...indexXml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((match) => match[1].replaceAll("&amp;", "&").trim())
    .filter(Boolean)
    .map((value) => new URL(value, siteUrl))
    .filter((url) => url.origin === new URL(siteUrl).origin);
  if (sitemapUrls.length === 0) {
    throw new Error("[サイトマップ温め] sitemap.xml から子サイトマップURLを取得できませんでした。");
  }

  const pending = [...new Set(sitemapUrls.map((url) => url.toString()))];
  const failures = [];
  let succeeded = 0;
  const worker = async () => {
    while (pending.length > 0) {
      const target = pending.shift();
      if (!target) return;
      try {
        const response = await fetch(target, {
          headers: { accept: "application/xml" },
          signal: AbortSignal.timeout(120_000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        await response.arrayBuffer();
        succeeded += 1;
      } catch (error) {
        failures.push(`${target}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(6, pending.length) }, worker));
  console.log(`[サイトマップ温め] ${succeeded}/${sitemapUrls.length} 成功`);
  if (failures.length > 0) {
    throw new Error(`[サイトマップ温め] ${failures.length}件失敗: ${failures.join(" / ")}`);
  }
}

function usage() {
  console.log("使い方: npm run update:local -- <task>");
  console.log(`task: all | ${Object.keys(TASK_GROUPS).join(" | ")} | ${Object.keys(TASKS).join(" | ")}`);
  console.log("価格補完は長時間処理のため all には含まれません。");
}

const requestedTask = process.argv[2]?.trim().toLowerCase();
if (!requestedTask || (requestedTask !== "all" && !TASK_GROUPS[requestedTask] && !TASKS[requestedTask])) {
  usage();
  process.exitCode = 1;
} else {
  try {
    await run(requestedTask);
  } catch (error) {
    console.error("\n[失敗]", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    // The two daily groups are the only scheduled runs that invalidate the
    // production cache. Do this once after the update attempt, even when a
    // stage or local-server startup failed, and before the scheduler records
    // the final status. Manual daily-1030 launches use this same path.
    if (requestedTask === "daily-0030" || requestedTask === "daily-1030") {
      const cacheTasks = TASK_GROUPS[requestedTask].filter(
        (name) => TASKS[name].revalidate !== false,
      );
      try {
        console.log(`[再検証] ${requestedTask} の更新処理後に本番キャッシュを更新します。`);
        const siteUrl = await revalidateProduction(cacheTasks);
        await warmProductionSitemaps(siteUrl);
      } catch (error) {
        console.error(
          "[再検証失敗]",
          error instanceof Error ? error.message : error,
        );
        process.exitCode = 1;
      }
    }
  }
}

function postWithoutTimeout(url, options = {}) {
  return new Promise((resolveResponse, reject) => {
    const headers = {
      accept: "application/json",
      ...(options.body === undefined ? {} : { "content-type": "application/json" }),
      ...(options.headers ?? {}),
    };
    const request = httpRequest(
      url,
      {
        method: "POST",
        headers,
        // Playwrightを使う更新は5分以上かかる。Node fetch (undici) の
        // 既定タイムアウトで接続だけが切れ、サーバー処理が残るのを防ぐ。
        timeout: 0,
      },
      (response) => {
        response.setEncoding("utf8");
        let body = "";

        response.on("data", (chunk) => {
          body += chunk;
        });
        response.once("aborted", () => {
          reject(new Error("更新APIからの応答が途中で切断されました。"));
        });
        response.once("error", reject);
        response.once("end", () => {
          resolveResponse({
            ok: (response.statusCode ?? 500) >= 200 && (response.statusCode ?? 500) < 300,
            status: response.statusCode ?? 500,
            text: body,
          });
        });
      },
    );

    request.once("error", reject);
    request.end(options.body);
  });
}

async function pathMtimeMs(path) {
  try {
    return (await stat(resolve(process.cwd(), path))).mtimeMs;
  } catch {
    return 0;
  }
}

async function latestMtimeMs(path) {
  let latest = await pathMtimeMs(path);

  async function walk(directory) {
    let entries;
    try {
      entries = await readdir(resolve(process.cwd(), directory), {
        withFileTypes: true,
      });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name === "node_modules" || entry.name === ".next") continue;

      const child = `${directory}/${entry.name}`;
      if (entry.isDirectory()) {
        await walk(child);
      } else {
        latest = Math.max(latest, await pathMtimeMs(child));
      }
    }
  }

  await walk(path);
  return latest;
}

async function shouldBuildProductionServer(distDirPath) {
  if (process.env.FORCE_LOCAL_UPDATE_BUILD === "true") return true;

  const successfulBuildMtime = await pathMtimeMs(
    `${LOCAL_UPDATE_DIST_DIR}/${LOCAL_UPDATE_BUILD_SUCCESS_MARKER}`,
  );
  if (successfulBuildMtime === 0) return true;

  const sourceMtime = Math.max(
    await latestMtimeMs("src"),
    await latestMtimeMs("public"),
    await pathMtimeMs("next.config.ts"),
    await pathMtimeMs("package.json"),
    await pathMtimeMs("package-lock.json"),
  );

  return sourceMtime > successfulBuildMtime || !(await pathMtimeMs(distDirPath));
}

async function runBuild(distDirName) {
  await runWithSingleRetry(async (attempt) => {
    console.log(`[local-update] ${distDirName} をビルドします（${attempt}/2回目、Next.jsの再利用キャッシュを保持）。`);

    await new Promise((resolveBuild, rejectBuild) => {
    const build = spawn(
      process.execPath,
      ["node_modules/next/dist/bin/next", "build", "--webpack"],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          NEXT_DIST_DIR: distDirName,
          NEXT_LOCAL_UPDATE_TYPESCRIPT_CONFIG: "true",
          NODE_ENV: "production",
          FORCE_COLOR: "1",
        },
        stdio: "inherit",
      },
    );

    build.once("error", rejectBuild);
    build.once("exit", async (code) => {
      if (code === 0) {
        try {
          await writeFile(
            resolve(process.cwd(), distDirName, LOCAL_UPDATE_BUILD_SUCCESS_MARKER),
            new Date().toISOString(),
            "utf8",
          );
          resolveBuild();
        } catch (error) {
          rejectBuild(error);
        }
      } else {
        rejectBuild(new Error(`production build failed with exit ${code ?? "unknown"}`));
      }
    });
    });
  }, {
    onRetry: (error) => console.error(`[再試行] production build が失敗: ${error instanceof Error ? error.message : String(error)}。60秒後に1回だけ再実行します。`),
  });
}

function isConnectionReset(error) {
  const message = error instanceof Error ? error.message : String(error);
  return /\b(ECONNRESET|socket hang up|応答が途中で切断)\b/i.test(message);
}

async function getJobStatus(jobName) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()?.replace(/\/+$/, "");
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) return null;

  const url = new URL("/rest/v1/jobs", supabaseUrl);
  url.searchParams.set("select", "job_name,status,error_message,started_at,finished_at,updated_at");
  url.searchParams.set("job_name", `eq.${jobName}`);
  url.searchParams.set("limit", "1");

  const response = await fetch(url, {
    headers: {
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`,
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`ジョブ状態確認に失敗しました（HTTP ${response.status}）。`);
  }

  const rows = await response.json();
  return Array.isArray(rows) ? rows[0] ?? null : null;
}

async function getActiveAmateurApiCatalogRun() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()?.replace(/\/+$/, "");
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) return null;

  const url = new URL("/rest/v1/fanza_amateur_api_catalog_runs", supabaseUrl);
  url.searchParams.set("select", "id,status,run_type,fetched_item_count,expected_item_count,rank_next_offset,last_error,updated_at");
  url.searchParams.set("status", "eq.running");
  url.searchParams.set("run_type", "eq.weekly_full");
  url.searchParams.set("order", "updated_at.desc");
  url.searchParams.set("limit", "2");

  const response = await fetch(url, {
    headers: {
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`,
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`素人API全件補完の実行状態を確認できません（HTTP ${response.status}）。`);
  }
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error("素人API全件補完の実行状態が不正です。");
  if (rows.length > 1) throw new Error("実行中の素人API全件補完が複数あります。重複を避けるため停止しました。");
  return rows[0] ?? null;
}

async function recoverDisconnectedTask(task, startedAt) {
  if (!task.jobName) return false;

  console.warn(`[接続断] ${task.label}の応答が切断されました。ジョブ状態を確認します。`);
  const deadline = Date.now() + 20 * 60_000;
  let lastStatus = null;

  while (Date.now() < deadline) {
    const job = await getJobStatus(task.jobName);
    lastStatus = job?.status ?? null;

    const outcome = getCurrentRunJobOutcome(job, startedAt);
    if (outcome?.status === "completed") {
      console.warn(`[接続断復旧] ${task.label}はジョブ状態が完了のため成功扱いにします。`);
      return true;
    }

    if (outcome?.status === "failed") {
      throw new Error(outcome.message || `${task.label}のジョブが失敗しました。`);
    }

    await new Promise((resolveWait) => setTimeout(resolveWait, 30_000));
  }

  throw new Error(
    `${task.label}の応答切断後、20分以内にジョブ完了を確認できませんでした（最後の状態: ${lastStatus ?? "不明"}）。`,
  );
}

async function run(taskName) {
  const port = await findAvailablePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const localScheduleToken = randomBytes(32).toString("hex");
  const distDirName = LOCAL_UPDATE_DIST_DIR;
  const distDirPath = resolve(process.cwd(), distDirName);
  const tsconfigPath = resolve(process.cwd(), "tsconfig.json");
  const originalTsconfig = await readFile(tsconfigPath, "utf8");
  let interrupted = false;
  const scheduleProgressFile = process.env.SCHEDULE_PROGRESS_FILE?.trim();
  const scheduleRunId = process.env.SCHEDULE_RUN_ID?.trim();
  const scheduleGroup = process.env.SCHEDULE_GROUP?.trim();
  const heartbeat = scheduleRunId
    ? spawn(process.execPath, ["scripts/scheduled-update-heartbeat.mjs"], {
        cwd: process.cwd(),
        env: process.env,
        stdio: "ignore",
        windowsHide: true,
      })
    : null;

  async function reportProgress(message) {
    if (!scheduleProgressFile || !scheduleRunId || !scheduleGroup) return;
    const temporaryPath = `${scheduleProgressFile}.tmp`;
    const payload = JSON.stringify({
      run_id: scheduleRunId,
      schedule_group: scheduleGroup,
      message,
      updated_at: new Date().toISOString(),
    });
    try {
      await writeFileWithRetry(temporaryPath, payload);
      await rename(temporaryPath, scheduleProgressFile);
    } catch (error) {
      console.warn(`[進捗表示] 現在工程の記録に失敗しました: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async function stopHeartbeat() {
    if (heartbeat && heartbeat.exitCode === null) heartbeat.kill();
  }

  try {
    await reportProgress("ビルドの再利用条件を確認中");
    if (await shouldBuildProductionServer(distDirPath)) {
      await reportProgress("更新用アプリをビルド中（初回またはコード変更あり）");
      await runBuild(distDirName);
    } else {
      console.log(`[local-update] 既存の ${distDirName} を使用します。`);
      await reportProgress("前回成功したビルドを再利用中");
    }
  } catch (error) {
    await stopHeartbeat();
    try {
      await writeFileWithRetry(tsconfigPath, originalTsconfig);
    } catch (restoreError) {
      throw new AggregateError(
        [error, restoreError],
        "local update build failed and tsconfig.json could not be restored",
      );
    }
    throw error;
  }

  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-p", String(port)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NEXT_DIST_DIR: distDirName,
        SCHEDULE_API_TOKEN: localScheduleToken,
        NODE_ENV: "production",
        FORCE_COLOR: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  server.stdout?.setEncoding("utf8");
  server.stderr?.setEncoding("utf8");
  server.stdout?.on("data", (chunk) => {
    for (const line of String(chunk).split(/\r?\n/).filter(Boolean)) {
      console.log(`[next:stdout] ${line}`);
    }
  });
  server.stderr?.on("data", (chunk) => {
    for (const line of String(chunk).split(/\r?\n/).filter(Boolean)) {
      console.error(`[next:stderr] ${line}`);
    }
  });
  server.once("error", (error) => {
    console.error(`[next:process-error] ${error?.code ?? "unknown"}: ${error?.message ?? error}`);
  });
  server.once("exit", (code, signal) => {
    console.log(`[next:process-exit] code=${code ?? "null"} signal=${signal ?? "null"}`);
  });
  async function stopServer() {
    await stopHeartbeat();
    if (server.exitCode !== null) return;
    if (process.platform === "win32" && server.pid) {
      await new Promise((resolveStop) => {
        const killer = spawn("taskkill", ["/pid", String(server.pid), "/t", "/f"], {
          stdio: "ignore",
        });
        killer.once("exit", resolveStop);
        killer.once("error", resolveStop);
      });
      return;
    }
    server.kill("SIGTERM");
  }

  process.once("SIGINT", () => {
    interrupted = true;
    console.log("\n[停止] 現在の工程を終了します。保存済みデータは維持されます。");
    void stopServer();
  });

  async function waitForHttpReady(path, phase, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    const startedAt = Date.now();
    const targetUrl = `${baseUrl}${path}`;
    let lastFailure = null;
    let attempt = 0;
    console.log(
      `[readiness:start] ${new Date().toISOString()} phase=${phase} url=${targetUrl} timeout=${timeoutMs}ms`,
    );
    while (Date.now() < deadline) {
      attempt += 1;
      if (server.exitCode !== null) {
        console.error(
          `[readiness:server-exited] ${new Date().toISOString()} phase=${phase} attempt=${attempt} elapsed=${Date.now() - startedAt}ms exit=${server.exitCode}`,
        );
        throw new Error(
          `${describeReadinessFailure({ phase, error: `ローカルサーバーが終了しました（exit ${server.exitCode}）`, timeoutMs })}`,
        );
      }
      const attemptStartedAt = Date.now();
      // Let a cold first request use the remaining readiness budget instead of
      // repeatedly aborting it with a shorter per-request timeout.
      const remainingMs = Math.max(1, deadline - Date.now());
      const result = await requestReadinessAttempt({ targetUrl, remainingMs });
      const elapsedMs = Date.now() - attemptStartedAt;
      if (result.kind === "ready") {
        console.log(
          `[readiness:ok] ${new Date().toISOString()} phase=${phase} attempt=${attempt} http=${result.status} request=${elapsedMs}ms total=${Date.now() - startedAt}ms body=${JSON.stringify(result.body.slice(0, 160))}`,
        );
        return;
      }
      if (result.kind === "http-error") {
        lastFailure = describeReadinessFailure({ phase, status: result.status, body: result.body });
        console.warn(
          `[readiness:http-error] ${new Date().toISOString()} attempt=${attempt} request=${elapsedMs}ms total=${Date.now() - startedAt}ms ${lastFailure}`,
        );
      } else {
        lastFailure = describeReadinessFailure({ phase, error: result.errorDetail });
        console.error(
          `[readiness:request-error] ${new Date().toISOString()} attempt=${attempt} request=${elapsedMs}ms total=${Date.now() - startedAt}ms ${lastFailure}`,
        );
      }
      if (phase === "browser") break;
      await new Promise((resolveWait) => setTimeout(resolveWait, 750));
    }
    console.error(
      `[readiness:timeout] ${new Date().toISOString()} phase=${phase} url=${targetUrl} attempts=${attempt} elapsed=${Date.now() - startedAt}ms timeout=${timeoutMs}ms last=${lastFailure ?? "no-response"}`,
    );
    throw new Error(
      lastFailure ?? describeReadinessFailure({ phase, timeoutMs }),
    );
  }

  async function executeAmateurApiCatalog(task) {
    const headers = {
      "x-hakkutsu-schedule-token": localScheduleToken,
    };
    const send = async (body) => {
      const response = await postWithoutTimeout("http://127.0.0.1:" + port + task.path, {
        headers,
        body: JSON.stringify(body),
      });
      let result;
      try { result = JSON.parse(response.text); }
      catch { result = { message: response.text }; }
      if (!response.ok || !isSuccessfulTaskResponse(response.ok, result)) {
        throw new Error(result.message || result.error || (task.label + "に失敗しました（HTTP " + response.status + "）。"));
      }
      if (!result.run?.id || !result.run?.status) {
        throw new Error(task.label + "から有効な実行状況が返りませんでした。");
      }
      return result.run;
    };

    console.log("\n[開始] " + task.label);
    const activeRun = await getActiveAmateurApiCatalogRun();
    const action = getAmateurApiCatalogRunAction(activeRun);
    let run;
    if (action === "abort") {
      throw new Error("素人API全件補完に直近の実行中runがあります。重複を避けるため今回の開始を中止しました。");
    }
    if (action === "resume") {
      console.log(`[再開] 保存済みの素人API全件補完run ${activeRun.id} を継続します（${Number(activeRun.fetched_item_count ?? 0).toLocaleString("ja-JP")}件取得済み）。`);
      run = await send({ action: "continue", runId: activeRun.id });
    } else {
      run = await send({ action: "start", runType: "weekly_full" });
    }
    run = await continueAmateurApiCatalogRun({
      taskLabel: task.label,
      initialRun: run,
      send,
      isInterrupted: () => interrupted,
      onProgress: (nextRun, pageCount) => {
        console.log("[進捗] 素人API " + Number(nextRun.fetched_item_count ?? 0).toLocaleString("ja-JP") + "/" + (nextRun.total_count == null ? "件数未確定" : Number(nextRun.total_count).toLocaleString("ja-JP")) + "件（今回" + pageCount + "ページ）");
      },
    });
    const completionError = getAmateurApiCatalogCompletionError(task.label, run, interrupted);
    if (completionError) throw new Error(completionError);
    console.log("[完了] " + task.label + " " + Number(run.fetched_item_count ?? 0).toLocaleString("ja-JP") + "件");
  }

  async function executeAmateurMp4Completion(task) {
    const username = process.env.ADMIN_USERNAME?.trim();
    const password = process.env.ADMIN_PASSWORD?.trim();
    if (!username || !password) throw new Error("素人MP4定期実行にはADMIN_USERNAMEとADMIN_PASSWORDが必要です。");
    const headers = {
      authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`,
    };
    const send = async (body) => {
      const response = await postWithoutTimeout(`http://127.0.0.1:${port}${task.path}`, {
        headers,
        body: JSON.stringify(body),
      });
      let result;
      try { result = JSON.parse(response.text); }
      catch { result = { message: response.text }; }
      if (!response.ok || result.error) throw new Error(result.error || `${task.label} failed (HTTP ${response.status})`);
      if (!result.run?.id || !result.run?.status) throw new Error(`${task.label}から有効なrun状態が返りませんでした。`);
      return result.run;
    };

    console.log(`\n[開始] ${task.label}`);
    let run = await send({ action: "start", runType: "daily_incremental" });
    let pageCount = 0;
    while (run.status === "running" && !interrupted) {
      if (pageCount >= 1_000) throw new Error(`${task.label}が1,000バッチを超えたため停止しました。run ${run.id} は再開できます。`);
      run = await send({ action: "continue", runId: run.id });
      pageCount += 1;
      console.log(`[進捗] ${task.label} ${run.processed_count}/${run.target_count}件 · MP4取得 ${run.found_count}件`);
    }
    if (interrupted && run.status === "running") throw new Error(`${task.label}は中断されました。run ${run.id} は管理画面から再開できます。`);
    if (run.status !== "completed") throw new Error(`${task.label}が完了状態ではありません (${run.status})`);
    console.log(`[完了] ${task.label}: 対象 ${run.target_count}件 / 処理 ${run.processed_count}件 / 取得 ${run.found_count}件 / 動画なし確定 ${run.no_video_count}件 / 失敗試行 ${run.failed_attempt_count}件`);
  }

  async function executeTask(name) {
    const task = TASKS[name];
    await reportProgress(`${task.label}を実行中`);
    if (name === "amateur-api-catalog") {
      await executeAmateurApiCatalog(task);
      return;
    }
    if (name === "amateur-mp4-completion") {
      await executeAmateurMp4Completion(task);
      return;
    }
    if (task.backgroundJob) {
      const requestStartedAt = Date.now();
      const start = await requestScheduledTaskResult({
        task,
        baseUrl,
        startedAt: requestStartedAt,
        postWithoutTimeout,
        isConnectionReset,
        recoverDisconnectedTask,
      });
      if (start.kind !== "completed") throw new Error(`${task.label}の開始状態を確認できませんでした`);
      const deadline = Date.now() + 12 * 60 * 60 * 1000;
      while (Date.now() < deadline && !interrupted) {
        const response = await fetch(`${baseUrl}/api/admin/jobs`, { signal: AbortSignal.timeout(30_000) });
        if (!response.ok) throw new Error(`${task.label}のジョブ状態を取得できません: HTTP ${response.status}`);
        const payload = await response.json();
        const job = payload.jobs?.find((item) => item.job_name === task.jobName);
        const isCurrentRun = job?.started_at && Date.parse(job.started_at) >= requestStartedAt - 1_000;
        if (job?.status === "completed" && isCurrentRun) {
          console.log(`[完了] ${task.label} ${job.processed_count}/${job.total_count}件`);
          return;
        }
        if (job?.status === "failed" && !isCurrentRun) {
          await new Promise((resolveWait) => setTimeout(resolveWait, 5_000));
          continue;
        }
        if (job?.status === "failed") throw new Error(`${task.label}に失敗しました: ${job.error_message ?? "理由未記録"}`);
        await new Promise((resolveWait) => setTimeout(resolveWait, 5_000));
      }
      throw new Error(`${task.label}の監視が中断または12時間上限に達しました`);
    }
    let batch = 0;
    do {
      batch += 1;
      console.log(`\n[開始] ${task.label}${task.repeat ? `（バッチ${batch}）` : ""}`);
      const startedAt = Date.now();
      const outcome = await requestScheduledTaskResult({
        task: task.scheduleToken ? { ...task, headers: { "x-hakkutsu-schedule-token": localScheduleToken } } : task,
        baseUrl,
        startedAt,
        postWithoutTimeout,
        isConnectionReset,
        recoverDisconnectedTask,
      });
      if (outcome.kind === "recovered") break;
      const result = outcome.result;
      const elapsedSeconds = ((Date.now() - startedAt) / 1000).toFixed(1);
      for (const message of getScheduledTaskCompletionMessages({
        name,
        taskLabel: task.label,
        result,
        elapsedSeconds,
      })) console.log(message);
      if (!shouldContinueScheduledTask(task, result)) break;
    } while (!interrupted);
  }

  try {
    console.log(`[local-update] localhost:${port} を使用します。`);
    await reportProgress("更新用サーバーの応答を確認中");
    await waitForHttpReady("/api/admin/server-health", "server", 180_000);
    await waitForHttpReady("/api/admin/browser-health", "browser", 60_000);
    const taskNames = getScheduledTaskNames(taskName, ALL_TASKS, TASK_GROUPS);
    await reportProgress("更新サーバーの起動確認が完了。各更新工程を開始します");
    const { succeededTasks, failedTasks, stoppedAfterFailure } = await runTaskSequence(
      taskNames,
      executeTask,
      () => interrupted,
      {
        retryDelayMs: (name) => name === "amateur-api-catalog" ? 11 * 60_000 : 60_000,
        onRetry: (name, error, _attempt, delayMs) => console.error(
          `[再試行] ${TASKS[name].label} が失敗: ${error instanceof Error ? error.message : String(error)}。${Math.round(delayMs / 60_000)}分後に1回だけ再実行します。`,
        ),
      },
    );

    process.exitCode = reportScheduledTaskSequence({
      succeededTasks,
      failedTasks,
      stoppedAfterFailure,
      taskLabels: TASKS,
      interrupted,
    }) ?? process.exitCode;
  } catch (error) {
    process.exitCode = reportScheduledTaskError(error, interrupted) ?? process.exitCode;
  } finally {
    await stopServer();
    await writeFileWithRetry(tsconfigPath, originalTsconfig);
  }
}
