import { revalidatePublicCacheForTasks } from "@/lib/admin/revalidatePublicCache";
import { blockVercelAdminUpdate } from "@/lib/admin/updateGuard";
import { updateMissingPrices } from "@/lib/admin/updateMissingPrices";

export async function POST() {
  const blocked = blockVercelAdminUpdate();
  if (blocked) return blocked;

  try {
    const result = await updateMissingPrices();
    await revalidatePublicCacheForTasks(["missing-prices"], { workIds: result.workIds });

    return Response.json({
      success: true,
      productIds: result.workIds,
      ...result,
      message: "価格補完完了",
    });
  } catch (error) {
    console.error("[update-missing-prices]", error);
    return Response.json(
      {
        success: false,
        message:
          error instanceof Error ? error.message : "価格補完に失敗しました",
      },
      { status: 500 }
    );
  }
}
