"use client";

import { useEffect, useState } from "react";

import UpdateHeader from "./components/UpdateHeader";
import JobCard from "./components/JobCard";
import UpdateButtons from "./components/UpdateButtons";
import ScheduleStatusPanel from "./components/ScheduleStatusPanel";
import { JOB_REGISTRY } from "./jobRegistry";

type Job = {
  job_name: string;
  status: "completed" | "running" | "failed" | "idle";
  processed_count: number;
  total_count: number;
  last_product_id: string | null;
  last_product_title?: string;
  progress_phase?: string;
  phase_processed?: number;
  phase_total?: number;
  error_message?: string | null;
  started_at: string | null;
  finished_at: string | null;
  updated_at?: string | null;
};

type UpdateResponse = {
  success?: boolean;
  completed?: boolean;
  coverageLimited?: boolean;
  message?: string;
  processedCount?: number;
  totalCount?: number;
  nextOffset?: number | null;
  dedupedUnionCount?: number;
  residualCount?: number | null;
};

type SampleMovieSummary = {
  asOf: string;
  totalWorks: number;
  urlPresent: number;
  retryEligible: number;
  checkedWithinSevenDays: number;
  noVideo: number;
  excluded: { discontinued: number; missingProductUrl: number; titleVr: number; seriesVr: number; genreVr: number; countsMayOverlap: boolean };
};

function SampleMovieSummaryPanel() {
  const [summary, setSummary] = useState<SampleMovieSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/sample-movie-summary", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "内訳を取得できませんでした。");
        if (active) setSummary(payload as SampleMovieSummary);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "内訳を取得できませんでした。");
      });
    return () => { active = false; };
  }, []);

  const number = (value: number) => value.toLocaleString("ja-JP");
  return (
    <section className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900 p-5">
      <h2 className="font-bold text-white">通常サンプル動画の状態内訳</h2>
      {error ? <p className="mt-3 text-sm text-rose-300">{error}</p> : !summary ? <p className="mt-3 text-sm text-zinc-400">読み込み中…</p> : (
        <>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[["全作品", summary.totalWorks], ["URLあり", summary.urlPresent], ["週次再試行対象", summary.retryEligible], ["7日以内に確認", summary.checkedWithinSevenDays], ["no_video", summary.noVideo]].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-zinc-950 p-3"><dt className="text-xs text-zinc-400">{label}</dt><dd className="mt-1 font-black text-white">{number(value as number)}</dd></div>
            ))}
          </dl>
          <div className="mt-4 text-xs text-zinc-400">
            <span className="font-bold text-zinc-300">除外理由（各件数は重複を含みます）:</span>{" "}
            DISCONTINUED {number(summary.excluded.discontinued)} / 商品URL欠損 {number(summary.excluded.missingProductUrl)} / タイトルVR {number(summary.excluded.titleVr)} / シリーズVR {number(summary.excluded.seriesVr)} / ジャンルVR {number(summary.excluded.genreVr)}
          </div>
          <p className="mt-2 text-[11px] text-zinc-500">集計時刻: {new Date(summary.asOf).toLocaleString("ja-JP")}</p>
        </>
      )}
    </section>
  );
}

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

export default function UpdatePage() {
const [jobs, setJobs] = useState<Job[]>([]);
const [loading, setLoading] = useState(true);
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

  async function runManualRequest(input: RequestInfo | URL, init?: RequestInit) {
    const response = await fetch(input, init);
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
  ): Promise<UpdateResponse> {
    const MAX_REQUESTS = 2_000;

    for (let attempt = 0; attempt < MAX_REQUESTS; attempt++) {
      const res = await runManualRequest(url, {
        method: "POST",
      });

      let data: UpdateResponse = {};

      try {
        data = (await res.json()) as UpdateResponse;
      } catch {
        if (!res.ok) {
          throw new Error(`${label}に失敗しました。`);
        }
      }

      if (!res.ok || data.success === false) {
        throw new Error(data.message ?? `${label}に失敗しました。`);
      }

      await loadJobs();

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

async function handleUpdateNew() {
  try {
    const res = await runManualRequest("/api/update-new", {
      method: "POST",
    });

    const data = await res.json();

    alert(data.message);

    await loadJobs();
  } catch (e) {
    console.error(e);
    alert("新作更新に失敗しました");
  } finally {
    setLoading(false);
  }
}

async function handleUpdateSemiNew() {

  try {
    const res = await runManualRequest("/api/update-semi-new", {
      method: "POST",
    });

    const data = await res.json();

    alert(data.message);

    await loadJobs();
  } catch (e) {
    console.error(e);
    alert("準新作更新に失敗しました");
  } finally {
    setLoading(false);
  }
}

async function handleUpdateSale() {

  try {
    const res = await runManualRequest("/api/update-sale", {
      method: "POST",
    });

    const data = await res.json();

    alert(data.message);

    await loadJobs();
  } catch (e) {
    console.error(e);
    alert("セール更新に失敗しました");
  } finally {
    setLoading(false);
  }
}

async function handleUpdateRanking() {

  try {
    const res = await runManualRequest("/api/dmm-ranking", {
      method: "POST",
    });

    const data = (await res.json()) as UpdateResponse;

    if (!res.ok || data.success === false) {
      throw new Error(data.message ?? "ランキング更新に失敗しました");
    }

    alert(data.message ?? "ランキング更新が完了しました");

    await loadJobs();
  } catch (e) {
    console.error(e);
    alert(e instanceof Error ? e.message : "ランキング更新に失敗しました");
  } finally {
    setLoading(false);
  }
}

async function handleUpdateOld() {

  try {
    const res = await runManualRequest("/api/update-old", {
      method: "POST",
    });

    const data = await res.json();

    alert(data.message);

    await loadJobs();
  } catch (e) {
    console.error(e);
    alert("旧作更新に失敗しました");
  } finally {
    setLoading(false);
  }
}

async function handleUpdateEndedSale() {

  try {
    const res = await runManualRequest("/api/update-ended-sale", {
      method: "POST",
    });

    const data = await res.json();

    alert(data.message);

    await loadJobs();
  } catch (e) {
    console.error(e);
    alert("終了セール更新に失敗しました");
  } finally {
    setLoading(false);
  }
}

async function handleUpdateScore() {

  try {
    const res = await runManualRequest("/api/score-update", {
      method: "POST",
    });

    const data = (await res.json()) as UpdateResponse;

    if (!res.ok || data.success === false) {
      throw new Error(data.message ?? "スコア更新に失敗しました");
    }

    alert(data.message ?? "スコア更新が完了しました");

    await loadJobs();
  } catch (e) {
    console.error(e);
    alert(e instanceof Error ? e.message : "スコア更新に失敗しました");
  } finally {
    setLoading(false);
  }
}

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

async function handleUpdateMissingPrices() {

  try {
    const res = await runManualRequest("/api/update-missing-prices", {
      method: "POST",
    });

    const data = await res.json();

    alert(data.message);

    await loadJobs();
  } catch (e) {
    console.error(e);
    alert("価格補完に失敗しました");
  } finally {
    setLoading(false);
  }
}

async function handleFillSampleMovies() {
  try {
    const data = await runUpdateUntilCompleted(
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
        tasks: [["/api/update-missing-prices", "価格補完"], ["/api/admin/fill-sample-movie?mode=retry", "通常サンプル動画の週次再試行"]],
      },
    } as const;
    const selected = schedules[schedule];
    setRunningAll(true);
    try {
      for (const [url, label] of selected.tasks) {
        if (url.includes("mode=retry")) {
          const requestStartedAt = Date.now();
          const response = await fetch(url, { method: "POST" });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok || payload.success === false) throw new Error(payload.message ?? `${label}を開始できませんでした。`);
          const deadline = Date.now() + 12 * 60 * 60 * 1000;
          while (Date.now() < deadline) {
            const currentJobs = await loadJobs();
            const retryJob = currentJobs.find((job) => job.job_name === "sample_movie_retry");
            const isCurrentRun = retryJob?.started_at != null && Date.parse(retryJob.started_at) >= requestStartedAt - 1_000;
            if (retryJob?.status === "completed" && isCurrentRun) break;
            if (retryJob?.status === "failed" && isCurrentRun) throw new Error(retryJob.error_message ?? `${label}に失敗しました。`);
            await new Promise((resolve) => setTimeout(resolve, 5_000));
          }
          if (Date.now() >= deadline) throw new Error(`${label}の監視が12時間でタイムアウトしました。`);
          continue;
        }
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

async function handleUpdateReserve() {

  try {
    const res = await runManualRequest("/api/update-reserve", {
      method: "POST",
    });

    const data = await res.json();

    alert(data.message);

    await loadJobs();
  } catch (e) {
    console.error(e);
    alert("予約作品更新に失敗しました");
  } finally {
    setLoading(false);
  }
}

async function handleUpdateStage() {

  try {
    const res = await runManualRequest("/api/sync/update-stage", {
      method: "POST",
    });

    const data = await res.json();

    alert(data.message);

    await loadJobs();
  } catch (e) {
    console.error(e);
    alert("Stage同期に失敗しました");
  } finally {
    setLoading(false);
  }
}



  async function loadJobs(): Promise<Job[]> {
    try {
      const response = await fetch("/api/admin/jobs", { cache: "no-store" });
      if (!response.ok) throw new Error("Failed to load jobs");

      const payload = (await response.json()) as { jobs?: Job[] };
      const nextJobs = payload.jobs ?? [];
      setJobs(nextJobs);
      return nextJobs;
    } catch (error) {
      console.error(error);
      setJobs([]);
      return [];
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    let polling = false;

    const scheduleNext = (delay: number) => {
      if (cancelled) return;

      timeoutId = setTimeout(() => {
        void pollJobs();
      }, delay);
    };

    const pollJobs = async () => {
      if (cancelled || polling || document.visibilityState !== "visible") return;

      polling = true;
      const latestJobs = await loadJobs();
      polling = false;

      if (cancelled || document.visibilityState !== "visible") return;

      const hasRunningJob = latestJobs.some((job) => job.status === "running");
      scheduleNext(hasRunningJob ? 5_000 : 15_000);
    };

    const handleVisibilityChange = () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = undefined;
      }

      // A hidden admin tab performs no polling. Refresh immediately when the
      // operator returns, then resume at the active/idle interval.
      if (document.visibilityState === "visible") void pollJobs();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    void pollJobs();

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

const jobsByName = new Map(jobs.map((job) => [job.job_name, job]));
const displayedJobs: Job[] = Object.entries(JOB_REGISTRY).map(
  ([jobName]) =>
    jobsByName.get(jobName) ?? {
      job_name: jobName,
      status: "idle",
      processed_count: 0,
      total_count: 0,
      last_product_id: null,
      started_at: null,
      finished_at: null,
    },
);

const idleJobCount = displayedJobs.filter(
  (job) => job.status === "idle" && job.total_count === 0
).length;

  return (
    <main className="min-h-screen bg-zinc-950">
      <div className="mx-auto max-w-7xl p-10">

        <UpdateHeader />

        <SampleMovieSummaryPanel />

        <ScheduleStatusPanel />

        {idleJobCount > 0 && (
  <div className="mb-6">
    <button
      onClick={() => setShowIdleJobs((prev) => !prev)}
      className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800"
    >
      {showIdleJobs
        ? "▲ 待機中ジョブを隠す"
        : `▼ 待機中ジョブを表示（${idleJobCount}件）`}
    </button>
  </div>
)}

        {loading ? (
          <div className="py-20 text-center text-zinc-400">
            読み込み中...
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
  {displayedJobs
.filter(
  (job) =>
    showIdleJobs ||
    job.status !== "idle" ||
    job.total_count > 0
)
    .sort((a, b) => {
  return (
    (JOB_REGISTRY[
      a.job_name as keyof typeof JOB_REGISTRY
    ]?.order ?? 999) -
    (JOB_REGISTRY[
      b.job_name as keyof typeof JOB_REGISTRY
    ]?.order ?? 999)
  );
})
    .map((job) => (
      <JobCard
        key={job.job_name}
        jobName={job.job_name}
        title={JOB_REGISTRY[job.job_name as keyof typeof JOB_REGISTRY]?.title ?? job.job_name}
        status={job.status}
        processed={job.processed_count}
        total={job.total_count}
        lastProductId={job.last_product_id}
        lastProductTitle={job.last_product_title}
        progressPhase={job.progress_phase}
        phaseProcessed={job.phase_processed}
        phaseTotal={job.phase_total}
        errorMessage={job.error_message}
        startedAt={job.started_at}
        finishedAt={job.finished_at}
        updatedAt={job.updated_at ?? null}
      />
    ))}
</div>
        )}

  

        <div className="mt-10">
        <UpdateButtons
  onRunSchedule={handleRunSchedule}
  onUpdateStage={handleUpdateStage}
  onUpdateNew={handleUpdateNew}
  onUpdateSemiNew={handleUpdateSemiNew}
  onUpdateOld={handleUpdateOld}
  onUpdateEndedSale={handleUpdateEndedSale}
  onUpdateAll={handleUpdateAll}
  onUpdateSale={handleUpdateSale}
  onUpdateRanking={handleUpdateRanking}
  onUpdateScore={handleUpdateScore}
onUpdateReview={handleUpdateReview}
onUpdateMissingPrices={handleUpdateMissingPrices}
onFillSampleMovies={handleFillSampleMovies}
onUpdateActressProfiles={handleUpdateActressProfiles}
onUpdateReserve={handleUpdateReserve}
onRefreshPublicCache={handleRefreshPublicCache}
  isUpdating={isUpdating}
  isRefreshingCache={refreshingCache}
  runningJobs={[
    ...jobs
      .filter((job) => job.status === "running")
      .map((job) => job.job_name),
    ...(runningAll ? ["all"] : []),
  ]}
  onStop={handleStop}
/>
</div>

      </div>
    </main>
  );
}
