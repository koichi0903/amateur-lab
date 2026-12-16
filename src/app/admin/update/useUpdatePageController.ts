"use client";

import { useState } from "react";
import { JOB_REGISTRY } from "./jobRegistry";
import useUpdatePageJobs, { type UpdateJob } from "./useUpdatePageJobs";

type UpdateResponse = {
  success?: boolean;
  completed?: boolean;
  message?: string;
  processedCount?: number;
  totalCount?: number;
  nextOffset?: number | null;
  coverageLimited?: boolean;
  dedupedUnionCount?: number;
  residualCount?: number | null;
};

const SAMPLE_MOVIE_NO_PROGRESS_TIMEOUT_MS = 15 * 60 * 1000;
const SAMPLE_MOVIE_RECOVERY_POLL_MS = 5_000;

const PUBLIC_CACHE_TASKS = [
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
  "missing-prices",
  "sample-movie",
];

export default function useUpdatePageController() {
  const { jobs, loading, setLoading, loadJobs } = useUpdatePageJobs();
  const [runningAll, setRunningAll] = useState(false);
  const [refreshingCache, setRefreshingCache] = useState(false);

  const [showIdleJobs, setShowIdleJobs] = useState(false);

    async function revalidateAfterManualUpdate(tasks: string[]) {
      const response = await fetch("/api/admin/revalidate-production", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tasks }),
      });
      const result = (await response.json().catch(() => null)) as {
        success?: boolean;
        message?: string;
      } | null;
      if (!response.ok || result?.success === false) {
        throw new Error(result?.message ?? "本番キャッシュの更新に失敗しました");
      }
    }

    async function handleRefreshPublicCache() {
      setRefreshingCache(true);

      try {
        await revalidateAfterManualUpdate(PUBLIC_CACHE_TASKS);
        alert("公開ページのキャッシュ更新が完了しました。");
      } catch (error) {
        console.error(error);
        alert(
          error instanceof Error
            ? error.message
            : "公開ページのキャッシュ更新に失敗しました。",
        );
      } finally {
        setRefreshingCache(false);
      }
    }

    async function runManualRequest(
      input: RequestInfo | URL,
      init?: RequestInit,
      timeoutMs?: number,
    ) {
      const timeoutController = timeoutMs ? new AbortController() : null;
      const timeoutId = timeoutController
        ? setTimeout(() => timeoutController.abort(), timeoutMs)
        : undefined;
      let response: Response;
      try {
        response = await fetch(input, {
          ...init,
          ...(timeoutController ? { signal: timeoutController.signal } : {}),
        });
      } catch (error) {
        if (timeoutController?.signal.aborted) {
          throw new Error("サンプル動画補完の応答が8分間ありません。");
        }
        throw error;
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
      if (!response.ok) return response;

      const result = (await response.clone().json().catch(() => null)) as {
        success?: boolean;
        completed?: boolean;
      } | null;
      if (result?.success === false || result?.completed === false) return response;

      const requestUrl = typeof input === "string" ? input : input.toString();
      const url = new URL(requestUrl, window.location.origin);
      const taskByPath: Record<string, string> = {
        "/api/update-reserve": "reserve",
        "/api/update-new": "new",
        "/api/update-semi-new": "semi-new",
        "/api/update-old": "old",
        "/api/update-sale": "sale",
        "/api/update-ended-sale": "ended-sale",
        "/api/sync/update-stage": "stage",
        "/api/review-update": "review",
        "/api/dmm-ranking": "ranking",
        "/api/score-update": "score",
        "/api/update-missing-prices": "missing-prices",
        "/api/admin/fill-sample-movie": "sample-movie",
      };

      const task = taskByPath[url.pathname];
      if (task) {
        await revalidateAfterManualUpdate([task]);
      } else if (url.pathname === "/api/update-all" && url.searchParams.get("step") === "score") {
        await revalidateAfterManualUpdate([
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
        ]);
      }

      return response;
    }

    const isUpdating = runningAll || jobs.some(
    (job) =>
      job.status === "running" &&
      job.job_name === "all"
  );

    async function runUpdateUntilCompleted(
      url: string,
      label: string,
      requestTimeoutMs?: number,
      recoverableJobName?: string,
    ): Promise<UpdateResponse> {
      const MAX_REQUESTS = 2_000;
      let requestCount = 0;
      let lastProgressSignature: string | null = null;
      let lastProgressAt = Date.now();
      let transportRetryDelayMs = SAMPLE_MOVIE_RECOVERY_POLL_MS;

      const recordProgress = (job: UpdateJob | null) => {
        if (!job) return;
        const signature = [
          job.processed_count,
          job.total_count,
          job.last_product_id,
          job.updated_at,
        ].join(":");
        if (lastProgressSignature === null) {
          lastProgressSignature = signature;
        } else if (signature !== lastProgressSignature) {
          lastProgressSignature = signature;
          lastProgressAt = Date.now();
          transportRetryDelayMs = SAMPLE_MOVIE_RECOVERY_POLL_MS;
        }
      };

      const readRecoverableJob = async () => {
        if (!recoverableJobName) return null;
        const latestJobs = await loadJobs();
        const job = latestJobs.find((item) => item.job_name === recoverableJobName) ?? null;
        recordProgress(job);

        if (job?.status === "completed") {
          return {
            success: true,
            completed: true,
            message: `${label}の完了をジョブ状態で確認しました。`,
          } satisfies UpdateResponse;
        }
        if (job?.status === "failed") {
          throw new Error(job.error_message ?? `${label}が停止状態です。進捗を確認してから再開してください。`);
        }
        return null;
      };

      const waitBeforeSampleMovieRetry = async () => {
        if (Date.now() - lastProgressAt >= SAMPLE_MOVIE_NO_PROGRESS_TIMEOUT_MS) {
          throw new Error(
            `${label}は15分間進捗を確認できませんでした。管理画面の最新状態を確認してください。状態が「実行中」の間は重ねて起動せず、停止またはエラーなら保存済み進捗から再開してください。`,
          );
        }
        await new Promise((resolve) => setTimeout(resolve, SAMPLE_MOVIE_RECOVERY_POLL_MS));
      };

      while (requestCount < MAX_REQUESTS) {
        let res: Response;
        try {
          res = await runManualRequest(
            url,
            { method: "POST" },
            requestTimeoutMs,
          );
        } catch (error) {
          const recoverableTransportError =
            recoverableJobName &&
            (error instanceof TypeError ||
              (error instanceof Error && error.message === "サンプル動画補完の応答が8分間ありません。"));
          if (!recoverableTransportError) throw error;

          requestCount += 1;
          const completedJob = await readRecoverableJob();
          if (completedJob) return completedJob;
          await waitBeforeSampleMovieRetry();
          await new Promise((resolve) =>
            setTimeout(resolve, transportRetryDelayMs),
          );
          transportRetryDelayMs = Math.min(transportRetryDelayMs * 2, 30_000);
          continue;
        }

        if (recoverableJobName && res.status === 409) {
          const conflict = (await res.clone().json().catch(() => null)) as
            | { message?: string }
            | null;
          if (conflict?.message === "サンプル動画補完はすでに処理中です。現在の進捗を確認してください。") {
            const completedJob = await readRecoverableJob();
            if (completedJob) return completedJob;
            await waitBeforeSampleMovieRetry();
            continue;
          }
        }

        requestCount += 1;

        let data: UpdateResponse = {};
        let responseBodyParsed = false;

        try {
          data = (await res.json()) as UpdateResponse;
          responseBodyParsed = true;
        } catch {
          if (!res.ok) {
            throw new Error(`${label}に失敗しました。`);
          }
        }

        if (!res.ok || data.success === false) {
          throw new Error(data.message ?? `${label}に失敗しました。`);
        }

        const latestJobs = await loadJobs();
        const currentJob = recoverableJobName
          ? latestJobs.find((item) => item.job_name === recoverableJobName) ?? null
          : null;
        recordProgress(currentJob);
        if (currentJob?.status === "failed") {
          throw new Error(currentJob.error_message ?? `${label}が停止状態です。進捗を確認してから再開してください。`);
        }
        if (currentJob?.status === "completed") {
          return {
            ...data,
            completed: true,
            message: data.message ?? `${label}の完了をジョブ状態で確認しました。`,
          };
        }

        if (
          recoverableJobName &&
          (!responseBodyParsed || data.success !== true || typeof data.completed !== "boolean")
        ) {
          await waitBeforeSampleMovieRetry();
          continue;
        }

        if (data.completed !== false) {
          return data;
        }

        // Give the database connection pool a short recovery window between
        // long-running chunks instead of immediately starting the next browser batch.
        await new Promise((resolve) => setTimeout(resolve, 1_000));
      }

      throw new Error(`${label}の分割更新が上限回数を超えました。`);
    }

    async function handleUpdateAll() {
      const steps = [
        ["reserve", "予約作品更新"],
        ["new", "新作更新"],
        ["semiNew", "準新作更新"],
        ["old", "旧作更新"],
        ["sale", "セール更新"],
        ["endedSale", "終了セール更新"],
        ["stage", "Stage同期"],
        ["review", "レビュー更新"],
        ["ranking", "ランキング更新"],
        ["score", "スコア更新"],
      ] as const;

      setRunningAll(true);

      try {
        for (const [index, [step, label]] of steps.entries()) {
          try {
            await runUpdateUntilCompleted(
              `/api/update-all?step=${step}`,
              label,
            );
          } catch (error) {
            const message =
              error instanceof Error ? error.message : `${label}に失敗しました。`;
            throw new Error(`${index + 1}/${steps.length} ${message}`);
          }
        }

        alert("全更新が完了しました。");
        await loadJobs();
      } catch (error) {
        console.error(error);
        alert(
          error instanceof Error
            ? `全更新を中断しました。\n${error.message}`
            : "全更新に失敗しました。",
        );
      } finally {
        setRunningAll(false);
      }
    }

    async function handleStop(jobName: string) {
      try {
        const response = await fetch("/api/admin/jobs/stop", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobName }),
        });
        const data = (await response.json()) as {
          success?: boolean;
          message?: string;
        };

        if (!response.ok || data.success === false) {
          throw new Error(data.message ?? "停止に失敗しました。");
        }

        if (jobName === "all") setRunningAll(false);
        alert(data.message ?? "停止を受け付けました。");
        await loadJobs();
      } catch (error) {
        console.error(error);
        alert(error instanceof Error ? error.message : "停止に失敗しました。");
      }
    }

  async function runManualUpdate(
    url: string,
    errorMessage: string,
    options: {
      requireSuccess?: boolean;
      successFallback?: string;
      showThrownError?: boolean;
    } = {},
  ) {
    try {
      const response = await runManualRequest(url, { method: "POST" });
      const data = (await response.json()) as UpdateResponse;

      if (options.requireSuccess && (!response.ok || data.success === false)) {
        throw new Error(data.message ?? errorMessage);
      }

      alert(data.message ?? options.successFallback);
      await loadJobs();
    } catch (error) {
      console.error(error);
      alert(
        options.showThrownError && error instanceof Error
          ? error.message
          : errorMessage,
      );
    } finally {
      setLoading(false);
    }
  }

  const handleUpdateNew = () =>
    runManualUpdate("/api/update-new", "新作更新に失敗しました");
  const handleUpdateSemiNew = () =>
    runManualUpdate("/api/update-semi-new", "準新作更新に失敗しました");
  const handleUpdateSale = () =>
    runManualUpdate("/api/update-sale", "セール更新に失敗しました");
  const handleUpdateRanking = () =>
    runManualUpdate("/api/dmm-ranking", "ランキング更新に失敗しました", {
      requireSuccess: true,
      successFallback: "ランキング更新が完了しました",
      showThrownError: true,
    });
  const handleUpdateOld = () =>
    runManualUpdate("/api/update-old", "旧作更新に失敗しました");
  const handleUpdateEndedSale = () =>
    runManualUpdate("/api/update-ended-sale", "終了セール更新に失敗しました");
  const handleUpdateScore = () =>
    runManualUpdate("/api/score-update", "スコア更新に失敗しました", {
      requireSuccess: true,
      successFallback: "スコア更新が完了しました",
      showThrownError: true,
    });

  async function handleUpdateReview() {

    try {
      const data = await runUpdateUntilCompleted(
        "/api/review-update",
        "レビュー更新",
      );

      alert(data.message ?? "レビュー更新完了");
      await loadJobs();
    } catch (e) {
      console.error(e);
      alert(
        e instanceof Error
          ? e.message
          : "レビュー更新に失敗しました",
      );
    } finally {
      setLoading(false);
    }
  }

  const handleUpdateMissingPrices = () =>
    runManualUpdate("/api/update-missing-prices", "価格補完に失敗しました");

  async function runSampleMovieWorkerUntilCompleted(
    url: string,
    label: string,
  ): Promise<UpdateResponse> {
    const startRequestedAt = Date.now();
    let startResponse: Response | null = null;
    let startRequestError: unknown;

    try {
      startResponse = await runManualRequest(url, { method: "POST" });
    } catch (error) {
      // The server may have accepted the start before the connection was lost.
      // Inspect the persisted job state before considering another start.
      startRequestError = error;
    }

    if (startResponse) {
      const startData = (await startResponse.clone().json().catch(() => null)) as
        | UpdateResponse
        | null;
      const alreadyRunning =
        startResponse.status === 409 &&
        startData?.message === "サンプル動画補完はすでに処理中です。現在の進捗を確認してください。";

      if (!startResponse.ok && !alreadyRunning) {
        throw new Error(startData?.message ?? `${label}の開始に失敗しました。`);
      }
      if (startData?.success === false && !alreadyRunning) {
        throw new Error(startData.message ?? `${label}の開始に失敗しました。`);
      }
      if (startData?.completed === true) return startData;
    }

    const startedWaitingAt = Date.now();
    let consecutiveReadErrors = 0;

    while (true) {
      let job: UpdateJob | undefined;
      try {
        const response = await fetch("/api/admin/jobs", { cache: "no-store" });
        if (!response.ok) throw new Error(`ジョブ状態の取得に失敗しました（HTTP ${response.status}）。`);

        const payload = (await response.json()) as { jobs?: UpdateJob[] };
        job = payload.jobs?.find((item) => item.job_name === "sample_movie");
        consecutiveReadErrors = 0;
      } catch (error) {
        consecutiveReadErrors += 1;
        if (consecutiveReadErrors >= 12) {
          throw new Error(
            `${label}の進捗を連続して確認できません。サーバー側の処理は停止要求していないため、ジョブ状態を確認してから再操作してください。`,
          );
        }
      }

      if (job?.status === "completed") {
        await loadJobs();
        return {
          success: true,
          completed: true,
          message: `${label}が完了しました（${job.processed_count}/${job.total_count}件）。`,
        };
      }
      const jobUpdatedAt = job?.updated_at ? Date.parse(job.updated_at) : Number.NaN;
      const failedDuringThisStart =
        job?.status === "failed" &&
        Number.isFinite(jobUpdatedAt) &&
        jobUpdatedAt >= startRequestedAt - 10_000;
      if (failedDuringThisStart) {
        throw new Error(job?.error_message ?? `${label}が停止しました。保存済み進捗から再開できます。`);
      }
      if (
        job?.status === "failed" &&
        Date.now() - startedWaitingAt > 60_000
      ) {
        throw new Error(
          `${label}の開始後も前回の停止状態が変わりません。処理開始を確認できないため、サーバー状態を確認してから再操作してください。`,
        );
      }
      if (
        Date.now() - startedWaitingAt > 60_000 &&
        (!job || job.status === "idle")
      ) {
        const detail = startRequestError instanceof Error
          ? `開始要求の応答も確認できませんでした: ${startRequestError.message}`
          : "開始後のジョブ状態が確認できませんでした。";
        throw new Error(`${detail} サーバーと最新状態を確認してから再操作してください。`);
      }

      await new Promise((resolve) => setTimeout(resolve, 5_000));
    }
  }

  async function handleFillSampleMovies() {
    try {
      const data = await runSampleMovieWorkerUntilCompleted(
        "/api/admin/fill-sample-movie",
        "サンプル動画補完",
      );

      alert(data.message ?? "サンプル動画補完が完了しました");
      await loadJobs();
    } catch (e) {
      console.error(e);
      alert(e instanceof Error ? e.message : "サンプル動画補完に失敗しました");
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdateActressProfiles() {
    try {
      let processed = 0;
      let total = 0;
      let finalResult: UpdateResponse = {};
      while (true) {
        const response = await fetch("/api/actress-profile-update", { method: "POST" });
        const data = (await response.json()) as UpdateResponse;
        if (!response.ok || data.success === false) throw new Error(data.message ?? "女優プロフィール補完に失敗しました。");
        processed += data.processedCount ?? 0;
        total = data.totalCount ?? total;
        finalResult = data;
        if (data.completed !== false || !data.nextOffset) break;
      }
      alert(finalResult.coverageLimited
        ? `グリッド走査終了。重複排除後${finalResult.dedupedUnionCount ?? "不明"}/${total}件、残差${finalResult.residualCount ?? "不明"}件。coverageLimited=true。`
        : `女優プロフィール補完が完了しました。${processed}件取得、重複排除後${finalResult.dedupedUnionCount ?? processed}/${total}件。`);
      await loadJobs();
    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : "女優プロフィール補完に失敗しました。");
    } finally {
      setLoading(false);
    }
  }

  async function handleRunSchedule(
    schedule: "daily-0030" | "daily-1030" | "tue-fri-1800" | "sunday-1800",
  ) {
      const schedules = {
        "daily-0030": {
          label: "0:30更新",
          tasks: [
            ["/api/update-reserve", "予約作品更新"],
            ["/api/update-new", "新作更新"],
            ["/api/update-old", "旧作更新"],
            ["/api/update-sale", "セール更新"],
            ["/api/update-ended-sale", "終了セール更新"],
            ["/api/dmm-ranking", "ランキング更新"],
            ["/api/score-update", "スコア更新"],
          ],
        },
        "daily-1030": {
          label: "10:30更新",
          tasks: [
            ["/api/update-sale", "セール更新"],
            ["/api/update-ended-sale", "終了セール更新"],
            ["/api/dmm-ranking", "ランキング更新"],
            ["/api/score-update", "スコア更新"],
          ],
        },
        "tue-fri-1800": {
          label: "火〜金18:00更新",
          tasks: [["/api/update-semi-new", "準新作更新"], ["/api/review-update", "レビュー更新"]],
        },
        "sunday-1800": {
          label: "日曜18:00更新",
          tasks: [["/api/update-missing-prices", "価格補完"]],
        },
      } as const;
      const selected = schedules[schedule];
      setRunningAll(true);
      try {
        for (const [url, label] of selected.tasks) {
          await runUpdateUntilCompleted(url, label);
        }
        alert(`${selected.label}が完了しました。`);
        await loadJobs();
      } catch (error) {
        console.error(error);
        alert(error instanceof Error ? `${selected.label}を中断しました。\n${error.message}` : `${selected.label}に失敗しました。`);
      } finally {
        setRunningAll(false);
      }
  }

  const handleUpdateReserve = () =>
    runManualUpdate("/api/update-reserve", "予約作品更新に失敗しました");
  const handleUpdateStage = () =>
    runManualUpdate("/api/sync/update-stage", "Stage同期に失敗しました");



  const jobsByName = new Map(jobs.map((job) => [job.job_name, job]));
  const displayedJobs: UpdateJob[] = Object.entries(JOB_REGISTRY).map(
    ([jobName]) =>
      jobsByName.get(jobName) ?? {
        job_name: jobName,
        status: "idle",
        processed_count: 0,
        total_count: 0,
        last_product_id: null,
        started_at: null,
        finished_at: null,
        updated_at: null,
      },
  );

  const idleJobCount = displayedJobs.filter(
    (job) => job.status === "idle" && job.total_count === 0
  ).length;


  return {
    jobs, loading, runningAll, refreshingCache, showIdleJobs, setShowIdleJobs, idleJobCount, displayedJobs,
    handleRunSchedule, handleUpdateStage, handleUpdateNew, handleUpdateSemiNew, handleUpdateOld, handleUpdateEndedSale,
    handleUpdateAll, handleUpdateSale, handleUpdateRanking, handleUpdateScore, handleUpdateReview, handleUpdateMissingPrices,
    handleFillSampleMovies, handleUpdateActressProfiles, handleUpdateReserve, handleRefreshPublicCache, isUpdating, handleStop,
  };
}
