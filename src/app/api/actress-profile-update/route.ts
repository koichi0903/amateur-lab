import { NextRequest, NextResponse } from "next/server";
import { blockVercelAdminUpdate } from "@/lib/admin/updateGuard";
import { updateActressProfiles } from "@/lib/admin/updateActressProfiles";

export async function POST(request: NextRequest) {
  const blocked = blockVercelAdminUpdate({ allowActressProfileGrid: true });
  if (blocked) return blocked;

  const actressId = request.nextUrl.searchParams.get("actress_id");
  try {
    const result = await updateActressProfiles({ actressId });
    const message = result.mode === "actress_id"
      ? `女優ID ${actressId} のプロフィールを確認しました（${result.processedCount}/${result.totalCount}件）。`
      : result.mode === "grid_page"
        ? `女優プロフィールグリッドを処理中です（${result.cellKey} offset=${result.offset}、今回${result.processedCount}件）。`
        : result.coverageLimited
          ? `女優プロフィールグリッド走査は終了しましたが、未解決残差 ${result.residualCount} 件のため coverageLimited=true です。`
          : "女優プロフィールグリッド走査が完了し、無条件countとの差は0件です。";
    return NextResponse.json({ success: true, ...result, message });
  } catch (error) {
    console.error("[actress-profile-update]", error);
    const message = error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String(error.message)
        : "女優プロフィール補完に失敗しました。";
    const isInvalidRequest = typeof error === "object" && error !== null && "apiIdInvalid" in error && error.apiIdInvalid === true;
    return NextResponse.json({ success: false, message, apiError: message, resumeStatePreserved: true }, { status: isInvalidRequest ? 502 : 500 });
  }
}
