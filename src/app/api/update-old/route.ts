import { NextResponse } from "next/server";

import { revalidatePublicCacheForTasks } from "@/lib/admin/revalidatePublicCache";
import { blockVercelAdminUpdate } from "@/lib/admin/updateGuard";
import { updateOldWorks } from "@/lib/admin/updateOldWorks";

export async function POST() {
  const blocked = blockVercelAdminUpdate();
  if (blocked) return blocked;

  try {
    const result = await updateOldWorks();
    await revalidatePublicCacheForTasks(["old"], { workIds: result?.workIds });

    return NextResponse.json({
      success: true,
      productIds: result?.workIds ?? [],
      message: result.warning
        ? `旧作更新が完了しました。${result.warning}`
        : "旧作更新が完了しました。",
      ...(result.warning ? { warning: result.warning } : {}),
    });
  } catch (error) {
    console.error("update-old error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "旧作更新に失敗しました。",
      },
      {
        status: 500,
      }
    );
  }
}
