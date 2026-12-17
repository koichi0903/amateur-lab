import { NextResponse } from "next/server";

import { revalidatePublicCacheForTasks } from "@/lib/admin/revalidatePublicCache";
import { blockVercelAdminUpdate } from "@/lib/admin/updateGuard";
import { fillSampleMovieUrls, type SampleMovieFillMode } from "@/lib/admin/fillSampleMovieUrls";
import { formatUnknownError } from "@/lib/errorMessage";

export const runtime = "nodejs";
export const maxDuration = 300;

const requestState = globalThis as typeof globalThis & {
  __sampleMovieFillRequestActive?: boolean;
};

async function revalidateProductionWorkBatch(productIds: string[]) {
  const token = process.env.REVALIDATE_SECRET?.trim();
  if (productIds.length === 0) return;
  if (!token) {
    console.warn("[fill-sample-movie] REVALIDATE_SECRET is not configured; remote revalidation skipped");
    return;
  }

  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  const siteUrls = configuredUrl
    ? [configuredUrl]
    : ["https://hakkutsu-lab.com", "https://amateur-lab.vercel.app"];
  const failures: string[] = [];
  for (const siteUrl of siteUrls) {
    try {
      const endpoint = new URL("/api/revalidate", siteUrl);
      if (["localhost", "127.0.0.1"].includes(endpoint.hostname)) throw new Error("production URL required");
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ productIds: [...new Set(productIds)] }),
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return;
    } catch (error) {
      failures.push(`${siteUrl}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  console.warn(`[fill-sample-movie] remote revalidation failed; batch remains successful: ${failures.join(" / ")}`);
}

async function runSampleMovieWorker(mode: SampleMovieFillMode) {
  try {
    let completed = false;
    const updatedProductIds = new Set<string>();

    while (!completed) {
      const result = await fillSampleMovieUrls(mode);
      completed = result.completed;
      for (const productId of result.workIds ?? []) updatedProductIds.add(productId);

      try {
        await revalidatePublicCacheForTasks(["sample-movie"], {
          workIds: result.workIds,
        });
      } catch (error) {
        console.warn("[fill-sample-movie] 公開キャッシュの更新に失敗しました", error);
      }
    }
    await revalidateProductionWorkBatch([...updatedProductIds]);
  } catch (error) {
    const message = formatUnknownError(error);
    console.error(`[fill-sample-movie] ${message}`, error);
  } finally {
    requestState.__sampleMovieFillRequestActive = false;
  }
}

export async function POST(request: Request) {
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

  const mode: SampleMovieFillMode = new URL(request.url).searchParams.get("mode") === "retry" ? "retry" : "all";
  requestState.__sampleMovieFillRequestActive = true;
  void runSampleMovieWorker(mode);

  return NextResponse.json(
    {
      success: true,
      completed: false,
      message: "サンプル動画補完をサーバー側で開始しました。画面を閉じても処理は続きます。",
    },
    { status: 202 },
  );
}
