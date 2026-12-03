import { NextResponse } from "next/server";

import { revalidatePublicCacheForTasks } from "@/lib/admin/revalidatePublicCache";
import { blockVercelAdminUpdate } from "@/lib/admin/updateGuard";
import { fillSampleMovieUrls } from "@/lib/admin/fillSampleMovieUrls";
import { formatUnknownError } from "@/lib/errorMessage";

export const runtime = "nodejs";
export const maxDuration = 300;

const requestState = globalThis as typeof globalThis & {
  __sampleMovieFillRequestActive?: boolean;
};

async function runSampleMovieWorker() {
  try {
    let completed = false;

    while (!completed) {
      const result = await fillSampleMovieUrls();
      completed = result.completed;

      try {
        await revalidatePublicCacheForTasks(["sample-movie"], {
          workIds: result.workIds,
        });
      } catch (error) {
        console.warn("[fill-sample-movie] 公開キャッシュの更新に失敗しました", error);
      }
    }
  } catch (error) {
    const message = formatUnknownError(error);
    console.error(`[fill-sample-movie] ${message}`, error);
  } finally {
    requestState.__sampleMovieFillRequestActive = false;
  }
}

export async function POST() {
  const blocked = blockVercelAdminUpdate();
  if (blocked) return blocked;

  if (requestState.__sampleMovieFillRequestActive) {
    return NextResponse.json(
      {
        success: false,
        completed: false,
        message: "サンプル動画補完はすでに処理中です。現在の進捗を確認してください。",
      },
      { status: 409 },
    );
  }

  requestState.__sampleMovieFillRequestActive = true;
  void runSampleMovieWorker();

  return NextResponse.json(
    {
      success: true,
      completed: false,
      message: "サンプル動画補完をサーバー側で開始しました。画面を閉じても処理は続きます。",
    },
    { status: 202 },
  );
}
