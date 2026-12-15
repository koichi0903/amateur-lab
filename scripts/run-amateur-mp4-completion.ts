import "server-only";

import {
  continueFanzaAmateurMp4Run,
  getActiveFanzaAmateurMp4Run,
  startFanzaAmateurMp4Run,
} from "@/lib/dmm/fanzaAmateurMp4Completion";
import type { FanzaAmateurMp4Run } from "@/lib/dmm/fanzaAmateurMp4Completion";

async function main() {
  const resumeRunId = process.argv[2];
  let run: FanzaAmateurMp4Run;
  if (resumeRunId) {
    const activeRun = await getActiveFanzaAmateurMp4Run();
    if (!activeRun || activeRun.id !== resumeRunId) {
      throw new Error(`指定runは再開可能なrunning状態ではありません (run ${resumeRunId})。`);
    }
    run = activeRun;
    console.log(`[再開] MP4補完 run=${run.id} 進捗=${run.processed_count}/${run.target_count}件`);
  } else {
    const activeRun = await getActiveFanzaAmateurMp4Run();
    if (activeRun) {
      throw new Error(`別のMP4補完が実行中です。重複を避けるため停止しました (run ${activeRun.id})。`);
    }

    run = await startFanzaAmateurMp4Run("daily_incremental");
    console.log(`[開始] MP4補完 run=${run.id} 対象=${run.target_count}件`);
  }

  let batches = 0;
  while (run.status === "running") {
    if (batches >= 1_000) throw new Error(`1,000バッチを超えました。run ${run.id} は再開できます。`);
    run = await continueFanzaAmateurMp4Run(run.id);
    batches += 1;
    console.log(`[進捗] ${run.processed_count}/${run.target_count}件 · MP4取得 ${run.found_count}件`);
  }

  if (run.status !== "completed") throw new Error(`MP4補完が完了状態ではありません (${run.status}, run ${run.id})`);
  console.log(`[完了] run=${run.id} 状態=${run.status} 対象=${run.target_count}件 / 処理=${run.processed_count}件 / 取得=${run.found_count}件 / 動画なし=${run.no_video_count}件 / 失敗試行=${run.failed_attempt_count}件`);
}

main().catch((error: unknown) => {
  console.error(`[失敗] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
