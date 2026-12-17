import { blockVercelAdminUpdate } from "@/lib/admin/updateGuard";
import { revalidatePublicCacheForTasks } from "@/lib/admin/revalidatePublicCache";
import { updateRanking } from "@/lib/admin/updateRanking";

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  return String(error);
}

export async function POST() {
  const blocked = blockVercelAdminUpdate();
  if (blocked) return blocked;

  try {
    const ranking = await updateRanking();
    await revalidatePublicCacheForTasks(["ranking"], { workIds: ranking.workIds });

    return Response.json({
      ...ranking,
      productIds: ranking.workIds,
      message: "ランキング更新が完了しました。",
    });
  } catch (error) {
    console.error("dmm-ranking error:", error);

    return Response.json(
      {
        success: false,
        message: `ランキング更新に失敗しました: ${errorMessage(error)}`,
      },
      { status: 500 },
    );
  }
}
