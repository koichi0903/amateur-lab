import { UPDATE_CONFIG } from "@/config/update";
import {
  beginJob,
  failJob,
  finishJob,
  JOBS,
  updateJob,
} from "@/lib/jobs";
import {
  closeBrowser,
  createBrowser,
} from "@/lib/playwright/browserManager";
import { getSemiNewItems } from "@/lib/playwright/getSemiNewItems";
import { supabaseAdmin as supabase } from "@/lib/supabaseAdmin";

import {
  updateWorkWithApiPrices,
  type ApiPriceUpdateOutcome,
} from "./updateWorkWithApiPrices";
import { restoreDiscontinuedWorks } from "./restoreDiscontinuedWorks";
import { shouldCaptureSampleMovie } from "./sampleMovieCapture";
import { assessSemiNewWorkRefresh } from "./semiNewWorkRefreshRules";

type SemiNewWork = {
  product_id: string;
  price: number | null;
  list_price: number | null;
  sale_price: number | null;
  url: string | null;
  playwright_status: string | null;
  sample_movie_url: string | null;
  sample_movie_checked_at: string | null;
};

type SemiNewProduct = Awaited<ReturnType<typeof getSemiNewItems>>["products"][number];
type SemiNewBrowser = Awaited<ReturnType<typeof createBrowser>>;
type SemiNewUpdateFailure = { productId: string; reason: string };

type SemiNewUpdateStats = {
  updated: number;
  unchanged: number;
  skipped: number;
  failures: SemiNewUpdateFailure[];
  deferredOldTransitions: string[];
};

const MAX_NONBLOCKING_OLD_TRANSITION_DEFERRALS = 10;

function formatSemiNewProgressMessage(input: {
  processed: number;
  total: number;
  updated: number;
  unchanged: number;
  skipped: number;
  unresolved: number;
  examples: string[];
  deferredOldTransitions: number;
  deferredExamples: string[];
  priorResultsUnknown: boolean;
}) {
  const {
    processed,
    total,
    updated,
    unchanged,
    skipped,
    unresolved,
    examples,
    deferredOldTransitions,
    deferredExamples,
    priorResultsUnknown,
  } = input;
  const exampleText = examples.length > 0
    ? `。未完了例: ${examples.slice(0, 5).join(", ")}`
    : "";
  const priorText = priorResultsUnknown
    ? "。再開前に処理済みの結果記録がありません"
    : "";
  const deferredText = deferredOldTransitions > 0
    ? `。旧作移行保留 ${deferredOldTransitions}件（価格を確認できないため準新作のまま維持）`
    : "";
  const deferredExampleText = deferredExamples.length > 0
    ? `。保留例: ${deferredExamples.slice(0, 5).join(", ")}`
    : "";
  return `INFO: 準新作更新 ${processed}/${total}件。今回の区間: 更新 ${updated}件、変更なし ${unchanged}件、更新不要/対象外 ${skipped}件、失敗/未確認 ${unresolved}件${exampleText}${deferredText}${deferredExampleText}${priorText}`;
}

function readPersistedSemiNewProgress(message: string | null | undefined) {
  if (!message?.startsWith("INFO: 準新作更新 ")) return null;
  const counts = message.match(/失敗\/未確認\s+(\d+)件/);
  if (!counts) return null;
  const examples = message.match(/未完了例: ([^。]+)/)?.[1]
    ?.split(",")
    .map((value) => value.trim())
    .filter(Boolean) ?? [];
  const deferredCounts = message.match(/旧作移行保留\s+(\d+)件/);
  const deferredExamples = message.match(/保留例: ([^。]+)/)?.[1]
    ?.split(",")
    .map((value) => value.trim())
    .filter(Boolean) ?? [];
  return {
    unresolved: Number(counts[1]),
    examples,
    deferredOldTransitions: Number(deferredCounts?.[1] ?? 0),
    deferredExamples,
  };
}

function failureReason(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}

function recordOutcome(
  productId: string,
  outcome: ApiPriceUpdateOutcome,
  stats: SemiNewUpdateStats,
) {
  if (outcome === "updated") {
    stats.updated += 1;
  } else if (outcome === "unchanged") {
    stats.unchanged += 1;
  } else {
    stats.failures.push({ productId, reason: "価格更新を確認できませんでした" });
    console.error(`[SEMI_NEW_UPDATE_INCOMPLETE] ${productId}`);
  }
}

async function loadSemiNewWorks(afterProductId?: string | null): Promise<SemiNewWork[]> {
  const works: SemiNewWork[] = [];
  const pageSize = 1000;

  for (let from = 0; ; from += pageSize) {
    let query = supabase
      .from("works")
      .select(
        "product_id, price, list_price, sale_price, url, playwright_status, sample_movie_url, sample_movie_checked_at",
      )
      .eq("stage", "SEMI_NEW")
      .order("product_id");
    if (afterProductId) query = query.gt("product_id", afterProductId);
    const { data, error } = await query.range(from, from + pageSize - 1);

    if (error) throw error;
    if (!data || data.length === 0) break;

    works.push(...data);
    if (data.length < pageSize) break;
  }

  return works;
}

function hasRequiredDataMissing(work: SemiNewWork): boolean {
  return (
    !work.url ||
    work.price == null ||
    work.list_price == null ||
    !work.playwright_status
  );
}

async function moveMissingSemiNewProductToOld(
  work: SemiNewWork,
  browser: SemiNewBrowser,
  updatedWorkIds: string[],
  stats: SemiNewUpdateStats,
) {
  try {
    // Capture the final DMM/Playwright state before archiving it.
    const outcome = await updateWorkWithApiPrices(work.product_id, browser, null, {
      captureSampleMovie: shouldCaptureSampleMovie({
        stage: "SEMI_NEW",
        sampleMovieUrl: work.sample_movie_url,
        sampleMovieCheckedAt: work.sample_movie_checked_at,
      }),
      logPrefix: "SEMI_NEW_API_PRICE",
    });

    if (outcome === "incomplete") {
      // Keep this work in SEMI_NEW for the next scheduled pass, but do not
      // fail all 7k+ works because a small number could not be verified.
      stats.deferredOldTransitions.push(work.product_id);
      console.warn(`[SEMI_NEW_FINAL_UPDATE_DEFERRED] ${work.product_id}`);
      return;
    }

    const { error } = await supabase
      .from("works")
      .update({ stage: "OLD" })
      .eq("product_id", work.product_id);

    if (error) throw error;

    updatedWorkIds.push(work.product_id);
    stats.updated += 1;
    console.log(`[STAGE] ${work.product_id} SEMI_NEW → OLD`);
  } catch (error) {
    // Keep SEMI_NEW so the final refresh can be retried next time.
    stats.failures.push({ productId: work.product_id, reason: failureReason(error) });
    console.error(`[SEMI_NEW_FINAL_UPDATE_ERROR] ${work.product_id}`, error);
  }
}

async function updateAvailableSemiNewProduct(
  work: SemiNewWork,
  latest: SemiNewProduct,
  browser: SemiNewBrowser,
  updatedWorkIds: string[],
  stats: SemiNewUpdateStats,
) {
  const dbPrice = work.sale_price ?? work.list_price ?? work.price;
  const latestPrice = latest.salePrice ?? latest.listPrice;
  const isPending = work.playwright_status === "PENDING";
  const isUnavailable = work.playwright_status?.startsWith("UNAVAILABLE_") ?? false;
  const isMissingData = hasRequiredDataMissing(work);
  const captureSampleMovie = shouldCaptureSampleMovie({
    stage: "SEMI_NEW",
    sampleMovieUrl: work.sample_movie_url,
    sampleMovieCheckedAt: work.sample_movie_checked_at,
  });
  const assessment = assessSemiNewWorkRefresh({
    dbPrice,
    latestPrice,
    isPending,
    isUnavailable,
    isMissingData,
    captureSampleMovie,
  });

  if (assessment.shouldSkip) {
    stats.skipped += 1;
    console.log(`[SKIP] ${work.product_id} price=${dbPrice}`);
    return;
  }

  console.log(`[UPDATE] ${work.product_id} reasons=${assessment.reasons.join(",")}`);

  try {
    const outcome = await updateWorkWithApiPrices(
      work.product_id,
      browser,
      latest.listPrice,
      {
        captureSampleMovie,
        logPrefix: "SEMI_NEW_API_PRICE",
      },
    );
    recordOutcome(work.product_id, outcome, stats);
    if (outcome === "updated") updatedWorkIds.push(work.product_id);
  } catch (error) {
    stats.failures.push({ productId: work.product_id, reason: failureReason(error) });
    console.error(`[SEMI_NEW_UPDATE_ERROR] ${work.product_id}`, error);
  }
}

async function processSemiNewProduct(
  work: SemiNewWork,
  latest: SemiNewProduct | undefined,
  browser: SemiNewBrowser,
  updatedWorkIds: string[],
  stats: SemiNewUpdateStats,
) {
  if (!latest) {
    await moveMissingSemiNewProductToOld(work, browser, updatedWorkIds, stats);
    return;
  }
  await updateAvailableSemiNewProduct(work, latest, browser, updatedWorkIds, stats);
}

export async function updateSemiNewWorks() {
  const updatedWorkIds: string[] = [];
  const { products, totalPages } = await getSemiNewItems();

  // An empty scrape must never move every SEMI_NEW row to OLD.
  if (products.length === 0) {
    throw new Error(
      `準新作一覧を取得できませんでした（検出ページ数: ${totalPages}）`,
    );
  }

  await restoreDiscontinuedWorks(
    products.map((product) => product.productId),
    "SEMI_NEW",
  );

  const works = await loadSemiNewWorks();

  console.log("準新作取得件数:", works.length);

  if (works.length === 0) {
    console.log("更新対象の準新作はありません");
    return { workIds: updatedWorkIds };
  }

  const productMap = new Map(
    products.map((product) => [product.productId, product]),
  );

  const job = await beginJob(JOBS.SEMI_NEW, works.length);
  const reportedProcessedCount = job.processed_count ?? 0;
  const resumedWithProgress = job.status === "running" && reportedProcessedCount > 0;
  const resumeCursorMissing = resumedWithProgress && !job.last_product_id;
  // A stage transition removes a row from SEMI_NEW. Offset-based resume could
  // then skip later works, so continue from the last product ID when available.
  // If an older run has no cursor, replay the current catalog from the start.
  const processedCount = resumeCursorMissing ? 0 : reportedProcessedCount;
  const targets = resumedWithProgress && job.last_product_id
    ? await loadSemiNewWorks(job.last_product_id)
    : works.slice(processedCount);
  const totalCount = job.total_count ?? works.length;
  const persistedProgress = resumedWithProgress
    ? readPersistedSemiNewProgress(job.error_message)
    : null;
  const priorResultsUnknown = resumedWithProgress && !persistedProgress && !resumeCursorMissing;
  const priorUnresolvedCount = persistedProgress?.unresolved ?? (priorResultsUnknown ? processedCount : 0);
  const priorFailureExamples = persistedProgress?.examples ?? [];
  const priorDeferredOldTransitions = persistedProgress?.deferredOldTransitions ?? 0;
  const priorDeferredExamples = persistedProgress?.deferredExamples ?? [];
  const stats: SemiNewUpdateStats = {
    updated: 0,
    unchanged: 0,
    skipped: 0,
    failures: [],
    deferredOldTransitions: [],
  };

  console.log(
    `準新作更新開始 (${processedCount}/${works.length}から再開)`,
  );

  let browser = await createBrowser();

  try {
    for (let i = 0; i < targets.length; i += UPDATE_CONFIG.parallel) {
      const batch = targets.slice(i, i + UPDATE_CONFIG.parallel);

      await Promise.all(
        batch.map((work) =>
          processSemiNewProduct(
            work,
            productMap.get(work.product_id),
            browser,
            updatedWorkIds,
            stats,
          ),
        ),
      );

      const processed = processedCount + i + batch.length;

      if (processed % UPDATE_CONFIG.browserRestartInterval === 0) {
        console.log(`🔄 Browser再起動 (${processed}件処理)`);
        await closeBrowser(browser);
        browser = await createBrowser();
      }

      await updateJob(
        JOBS.SEMI_NEW,
        processed,
        batch[batch.length - 1].product_id,
        formatSemiNewProgressMessage({
          processed,
          total: totalCount,
          updated: stats.updated,
          unchanged: stats.unchanged,
          skipped: stats.skipped,
          unresolved: priorUnresolvedCount + stats.failures.length,
          examples: [...new Set([
            ...priorFailureExamples,
            ...stats.failures.map((failure) => `${failure.productId} (${failure.reason})`),
          ])],
          deferredOldTransitions: priorDeferredOldTransitions + stats.deferredOldTransitions.length,
          deferredExamples: [...new Set([
            ...priorDeferredExamples,
            ...stats.deferredOldTransitions,
          ])],
          priorResultsUnknown,
        }),
      );

      console.log(`${processed}/${totalCount}`);
    }

    const unresolvedCount = priorUnresolvedCount + stats.failures.length;
    const deferredOldTransitionCount = priorDeferredOldTransitions + stats.deferredOldTransitions.length;
    const deferredOldTransitionExamples = [...new Set([
      ...priorDeferredExamples,
      ...stats.deferredOldTransitions,
    ])];
    const resultSummary = formatSemiNewProgressMessage({
      processed: processedCount + targets.length,
      total: totalCount,
      updated: stats.updated,
      unchanged: stats.unchanged,
      skipped: stats.skipped,
      unresolved: unresolvedCount,
      examples: [...new Set([
        ...priorFailureExamples,
        ...stats.failures.map((failure) => `${failure.productId} (${failure.reason})`),
      ])],
      deferredOldTransitions: deferredOldTransitionCount,
      deferredExamples: deferredOldTransitionExamples,
      priorResultsUnknown,
    });

    if (
      unresolvedCount > 0 ||
      priorResultsUnknown ||
      deferredOldTransitionCount > MAX_NONBLOCKING_OLD_TRANSITION_DEFERRALS
    ) {
      throw new Error(
        `${resultSummary.replace(/^INFO: /, "")}。未完了作品を確認するため、ジョブを失敗扱いにしました。`,
      );
    }

    if (deferredOldTransitionCount > 0) {
      console.warn(
        `[SEMI_NEW_FINAL_UPDATE_DEFERRED_SUMMARY] ${deferredOldTransitionCount}件を準新作のまま次回更新へ繰り越します`,
      );
    }
    await finishJob(JOBS.SEMI_NEW, resultSummary);
    console.log("準新作更新完了");
    return { workIds: updatedWorkIds };
  } catch (error) {
    await failJob(
      JOBS.SEMI_NEW,
      error instanceof Error ? error.message : String(error),
    );

    throw error;
  } finally {
    await closeBrowser(browser);
  }
}
