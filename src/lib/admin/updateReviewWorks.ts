import { getDmmItem } from "@/lib/dmm/getDmmItem";
import { JOBS, beginJob, failJob, finishJob, updateJob } from "@/lib/jobs";
import { supabaseAdmin as supabase } from "@/lib/supabaseAdmin";
import { updateDmmItem } from "./update";
import {
  describeReviewUpdateError,
  withReviewDatabaseRetry,
} from "./reviewUpdateSupport";
import { processReviewBatch, type ReviewUpdateOutcome } from "./reviewUpdateBatch";
import { createReviewUpdatePlan, resolveReviewPageState, shouldStopReviewUpdateForDeadline, type ReviewUpdateOptions } from "./reviewUpdatePlan";

export type ReviewUpdateResult = {
  completed: boolean;
  processedCount: number;
  totalCount: number;
  batchProcessed: number;
  success: number;
  skip: number;
  failed: number;
  workIds: string[];
};

type ReviewTarget = {
  id: number;
  product_id: string;
  review_count: number;
  review_average: number;
  maker: string;
  series: string;
  url: string;
  release_date: string | null;
  actress: string | null;
};

const DMM_PARALLEL = 5;
const DB_PAGE_SIZE = 250;
const REVIEW_SELECT =
  "id, product_id, review_count, review_average, maker, series, url, release_date, actress";

type ReviewJobState = {
  status: string;
  processed_count: number | null;
  total_count: number | null;
  last_product_id: string | null;
};

type ReviewProgress = {
  current: number;
  lastId: number | null;
  success: number;
  skip: number;
  failed: number;
  workIds: string[];
};

async function initializeReviewJob(): Promise<{ totalCount: number; job: ReviewJobState | null }> {
  const existingJob = await withReviewDatabaseRetry(
      "ジョブ状態の取得",
      async () => {
        const result = await supabase
          .from("jobs")
          .select("job_name,status,processed_count,total_count,last_product_id")
          .eq("job_name", JOBS.REVIEW)
          .maybeSingle();
        if (result.error) throw result.error;
        return result.data;
      },
    );

  if (existingJob?.status === "running") {
    return { totalCount: existingJob.total_count ?? 0, job: existingJob };
  }

  // A failed review job has a durable product_id cursor. Resume it instead of
  // resetting to row 0, which both repeated work and made offset scans slower.
  if (
    existingJob?.status === "failed" &&
    (existingJob.processed_count ?? 0) > 0 &&
    existingJob.last_product_id
  ) {
    const currentTotalCount = await withReviewDatabaseRetry(
      "再開時の作品件数取得",
      async () => {
        const { count, error } = await supabase
          .from("works")
          .select("id", { count: "planned", head: true });
        if (error) throw error;
        return count ?? 0;
      },
    );
    const resumedJob = await withReviewDatabaseRetry(
      "失敗ジョブのカーソル再開",
      async () => {
        const result = await supabase
          .from("jobs")
          .update({
            status: "running",
            total_count: Math.max(existingJob.processed_count ?? 0, currentTotalCount),
            started_at: new Date().toISOString(),
            finished_at: null,
            error_message: null,
            updated_at: new Date().toISOString(),
          })
          .eq("job_name", JOBS.REVIEW)
          .eq("status", "failed")
          .select("job_name,status,processed_count,total_count,last_product_id")
          .maybeSingle();
        if (result.error) throw result.error;
        if (!result.data) throw new Error("レビュー更新ジョブの状態が同時に変わりました。再確認してください。");
        return result.data;
      },
    );
    return { totalCount: resumedJob.total_count ?? currentTotalCount, job: resumedJob };
  }

  const totalCount = await withReviewDatabaseRetry(
    "作品件数の取得",
    async () => {
      const { count, error } = await supabase
        .from("works")
        .select("id", { count: "planned", head: true });
      if (error) throw error;
      return count ?? 0;
    },
  );
  if (totalCount === 0) return { totalCount, job: null };

  const job = await withReviewDatabaseRetry(
    "ジョブ開始",
    () => beginJob(JOBS.REVIEW, totalCount),
  );
  return { totalCount, job };
}

async function resolveReviewCursorId(productId: string | null): Promise<number | null> {
  if (!productId) return null;

  const row = await withReviewDatabaseRetry(
    "保存済みレビューカーソルの照合",
    async () => {
      const result = await supabase
        .from("works")
        .select("id")
        .eq("product_id", productId)
        .maybeSingle();
      if (result.error) throw result.error;
      return result.data;
    },
  );

  if (!row) {
    throw new Error(`保存済みレビューカーソル ${productId} が作品テーブルにありません。安全のため再開を中止しました。`);
  }
  return row.id;
}

function createReviewUpdater() {
  return async (work: ReviewTarget): Promise<ReviewUpdateOutcome> => {
    try {
      const item = await getDmmItem(work.product_id);
      if (!item) return "skip";

      const changed = await updateDmmItem(
        item,
        {
          id: work.id,
          review_count: work.review_count ?? 0,
          review_average: work.review_average ?? 0,
          maker: work.maker ?? "",
          series: work.series ?? "",
          url: work.url ?? "",
          release_date: work.release_date,
          actress: work.actress,
        },
        {
          // Price and sale data remain owned by the Playwright updater.
          updatePrices: false,
        },
      );
      return changed ? "success" : "skip";
    } catch (error) {
      console.error(`[ERROR] ${work.product_id}`, error);
      return "failed";
    }
  };
}

async function processReviewTargets(
  targets: ReviewTarget[],
  deadline: number | null,
  totalCount: number,
  progress: ReviewProgress,
  updateOne: (work: ReviewTarget) => Promise<ReviewUpdateOutcome>,
) {
  for (let index = 0; index < targets.length; index += DMM_PARALLEL) {
    if (index > 0 && deadline !== null && Date.now() >= deadline) break;

    const batch = targets.slice(index, index + DMM_PARALLEL);
    const batchResult = await processReviewBatch(batch, updateOne);
    progress.success += batchResult.success;
    progress.skip += batchResult.skip;
    progress.failed += batchResult.failed;
    progress.workIds.push(...batchResult.workIds);
    for (const productId of batchResult.skippedWorkIds) {
      console.log(`[SKIP] ${productId}`);
    }

    if (batchResult.unresolvedFailures.length > 0) {
      throw new Error(`Review update failed for: ${batchResult.unresolvedFailures.join(", ")}`);
    }

    progress.current += batch.length;
    progress.lastId = batch.at(-1)?.id ?? progress.lastId;
    await withReviewDatabaseRetry(
      "ジョブ進捗の保存",
      () => updateJob(
        JOBS.REVIEW,
        progress.current,
        batch.at(-1)?.product_id ?? "",
      ),
    );
    console.log(`Review update ${progress.current}/${Math.max(progress.current, totalCount)}`);
  }
}

async function processReviewPages(options: {
  initialProcessedCount: number;
  targetEnd: number;
  deadline: number | null;
  totalCount: number;
  progress: ReviewProgress;
  initialLastId: number | null;
  updateOne: (work: ReviewTarget) => Promise<ReviewUpdateOutcome>;
}) {
  const { initialProcessedCount, targetEnd, deadline, totalCount, progress, initialLastId, updateOne } = options;
  let reachedEnd = false;
  let lastId = initialLastId;

  while (progress.current < targetEnd) {
    if (shouldStopReviewUpdateForDeadline(progress.current, initialProcessedCount, deadline)) break;

    const pageStart = progress.current;
    const requestedCount = Math.min(DB_PAGE_SIZE, targetEnd - pageStart);
    const pageEnd = pageStart + requestedCount;
    const data = await withReviewDatabaseRetry(
      `対象作品のkeyset取得 cursor=${lastId ?? "start"} limit=${requestedCount}`,
      async () => {
        let query = supabase
          .from("works")
          .select(REVIEW_SELECT)
          .order("id", { ascending: true })
          .limit(requestedCount);
        if (lastId !== null) query = query.gt("id", lastId);
        const result = await query;
        if (result.error) throw result.error;
        return result.data;
      },
    );

    const targets = (data ?? []) as ReviewTarget[];
    if (targets.length === 0) {
      reachedEnd = true;
      break;
    }

    await processReviewTargets(targets, deadline, totalCount, progress, updateOne);
    lastId = progress.lastId;

    const pageState = resolveReviewPageState(progress.current, pageEnd, targets.length, requestedCount);
    if (pageState === "paused") break;
    if (pageState === "complete") {
      reachedEnd = true;
      break;
    }
  }

  return reachedEnd;
}

export async function updateReviewWorks(
  options: ReviewUpdateOptions = {},
): Promise<ReviewUpdateResult> {
  try {
    const { totalCount, job } = await initializeReviewJob();
    if (totalCount === 0 || !job) {
      return {
        completed: true,
        processedCount: 0,
        totalCount: 0,
        batchProcessed: 0,
        success: 0,
        skip: 0,
        failed: 0,
        workIds: [],
      };
    }

    const initialProcessedCount = Math.max(job.processed_count ?? 0, 0);
    const initialLastId = await resolveReviewCursorId(job.last_product_id);
    const { targetEnd, deadline } = createReviewUpdatePlan(initialProcessedCount, options);
    const progress: ReviewProgress = {
      current: initialProcessedCount,
      lastId: initialLastId,
      success: 0,
      skip: 0,
      failed: 0,
      workIds: [],
    };
    const updateOne = createReviewUpdater();
    const reachedEnd = await processReviewPages({
      initialProcessedCount,
      targetEnd,
      deadline,
      totalCount,
      progress,
      initialLastId,
      updateOne,
    });

    const completed = reachedEnd;
    if (completed) {
      await withReviewDatabaseRetry(
        "ジョブ完了の保存",
        () => finishJob(JOBS.REVIEW),
      );
    }

    return {
      completed,
      processedCount: progress.current,
      totalCount,
      batchProcessed: progress.current - initialProcessedCount,
      success: progress.success,
      skip: progress.skip,
      failed: progress.failed,
      workIds: progress.workIds,
    };
  } catch (error) {
    const message = describeReviewUpdateError(error);
    try {
      await failJob(JOBS.REVIEW, message);
    } catch (jobError) {
      console.error("Failed to record review job error:", jobError);
    }
    throw error;
  }
}
