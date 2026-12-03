import { NextResponse } from "next/server";

import { revalidatePublicCacheForTasks } from "@/lib/admin/revalidatePublicCache";
import { blockVercelAdminUpdate } from "@/lib/admin/updateGuard";
import { updateSaleWorks } from "@/lib/admin/updateSaleWorks";
import { updateStatistics } from "@/lib/statistics/updateStatistics";

export async function POST() {
  const blocked = blockVercelAdminUpdate();
  if (blocked) return blocked;

  try {
    console.log("===== セール更新開始 =====");

    const result = await updateSaleWorks();

    await updateStatistics();
    await revalidatePublicCacheForTasks(["sale"], { workIds: result?.workIds });

    const skippedCardCount = result?.cardIssues?.length ?? 0;
    const warning = skippedCardCount > 0
      ? `一覧の${skippedCardCount}カードは再確認後も読めず、次回更新で再取得します。`
      : null;
    if (warning) console.warn(`[SALE_LIST_WARNING] ${warning}`);

    console.log("===== セール更新完了 =====");

    return NextResponse.json({
      success: true,
      message: warning ? `セール更新が完了しました。${warning}` : "セール更新が完了しました",
      ...(warning ? { warning } : {}),
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      {
        success: false,
        message: "セール更新に失敗しました",
      },
      {
        status: 500,
      },
    );
  }
}
