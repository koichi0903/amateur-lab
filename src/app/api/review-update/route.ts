import { NextResponse } from "next/server";

import { revalidatePublicCacheForTasks } from "@/lib/admin/revalidatePublicCache";
import { blockVercelAdminUpdate } from "@/lib/admin/updateGuard";
import { updateReviewWorks } from "@/lib/admin/updateReviewWorks";
import { describeReviewUpdateError } from "@/lib/admin/reviewUpdateSupport";

export const maxDuration = 300;

const REVIEW_BATCH_SIZE = 250;
const REVIEW_TIME_BUDGET_MS = 240_000;

export async function POST() {
  const blocked = blockVercelAdminUpdate();
  if (blocked) return blocked;

  try {
    const result = await updateReviewWorks({
      maxItems: REVIEW_BATCH_SIZE,
      timeBudgetMs: REVIEW_TIME_BUDGET_MS,
    });

    const { success: successCount, ...reviewResult } = result;
    await revalidatePublicCacheForTasks(["review"], { workIds: result.workIds });

    return NextResponse.json({
      success: true,
      productIds: result.workIds,
      ...reviewResult,
      successCount,
      message: result.completed
        ? "レビュー更新が完了しました。"
        : `レビュー更新中 ${result.processedCount}/${result.totalCount}`,
    });
  } catch (error) {
    console.error("review-update error:", error);

    return NextResponse.json(
      {
        success: false,
        message: `レビュー更新に失敗しました: ${describeReviewUpdateError(error)}`,
      },
      { status: 500 },
    );
  }
}
