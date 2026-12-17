import { NextResponse } from "next/server";

import { revalidatePublicCacheForTasks } from "@/lib/admin/revalidatePublicCache";
import { blockVercelAdminUpdate } from "@/lib/admin/updateGuard";
import {
  NewWorkPartialUpdateError,
  updateNewWorks,
} from "@/lib/admin/updateNewWorks";

export async function POST() {
  const blocked = blockVercelAdminUpdate();
  if (blocked) return blocked;

  try {
    const result = await updateNewWorks();
    await revalidatePublicCacheForTasks(["new"], { workIds: result?.workIds });

    return NextResponse.json({
      success: true,
      productIds: result?.workIds ?? [],
      message: result?.warning
        ? `新作更新が完了しました。${result.warning}`
        : "新作更新が完了しました",
      ...(result?.warning ? { warning: result.warning } : {}),
    });
  } catch (error) {
    console.error(error);

    if (error instanceof NewWorkPartialUpdateError) {
      let message = error.message;
      try {
        await revalidatePublicCacheForTasks(["new"], { workIds: error.workIds });
      } catch (cacheError) {
        console.error("新作の部分更新後に公開キャッシュを更新できませんでした:", cacheError);
        message += " 公開ページのキャッシュ更新にも失敗しました。";
      }

      return NextResponse.json(
        { success: false, message },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "新作更新に失敗しました",
      },
      {
        status: 500,
      }
    );
  }
}
