import { revalidatePublicCacheForTasks } from "@/lib/admin/revalidatePublicCache";
import { blockVercelAdminUpdate } from "@/lib/admin/updateGuard";
import { updateReserveWorks } from "@/lib/admin/updateReserveWorks";

export async function POST(request: Request) {
  const blocked = blockVercelAdminUpdate();
  if (blocked) return blocked;

  const mode = new URL(request.url).searchParams.get("mode") === "full" ? "full" : "daily";
  const result = await updateReserveWorks({ mode });
  await revalidatePublicCacheForTasks(["reserve"], { workIds: result?.workIds });

  return Response.json({
    productIds: result?.workIds ?? [],
    message: "予約作品更新完了",
  });
}
