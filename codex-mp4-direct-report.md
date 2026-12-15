# amateur-mp4-completion 直接実行の変更報告

## 結論

定期ランナーの経路を、管理 HTTP エンドポイントからローカル Node プロセス内で実処理関数を呼ぶ方式に変更しました。直接経路は実装でき、関数のロードまで確認しました。ただし、今回の daily run は開始できていません。既存の weekly run が `running` のまま残り、新規 run の開始をブロックしたためです。

## 切り替え方式

- `scripts/local-admin-update.mjs` から `ADMIN_USERNAME` / `ADMIN_PASSWORD` の参照と認証ヘッダー生成を削除しました。
- MP4 専用の TypeScript runner を追加し、`startFanzaAmateurMp4Run("daily_incremental")` と `continueFanzaAmateurMp4Run(run.id)` をローカルで直接実行するようにしました。
- Node からの直接起動に必要な TSX 読み込みを設定しました。Next.js 内蔵の `server-only` マーカーと `@/` TypeScript エイリアスは、ローカル runner 内だけで解決します。
- MP4 工程は runner の自動再試行対象から外し、失敗時に二重起動しないようにしました。スケジューララッパーから単一工程を起動できるようにしました。
- `daily-0030` の工程配列には `amateur-mp4-completion` が残っており、次回もこの直接実行経路を呼びます。
- 管理 API の `isAdminRequest` と `blockVercelAdminUpdate()` は変更していません。本番デプロイはしていません。

## 実行確認

直接実行の起動確認中、Next.js/tsx の Windows モジュール解決差異を修正しました。修正後は実処理モジュールをロードできました。単独工程の最後の起動は既存 run を検出して停止し、重複 run は作成していません。

確認できた既存記録:

- run ID: `5d82afda-8c15-487b-bdce-3405f01520d9`
- 種別・状態: `weekly_full` / `running`
- 対象・処理: 114件中30件
- MP4取得: 18件
- 動画なし確定: 0件
- 失敗試行: 12件
- 最終更新: 2026-12-11 06:11:16 UTC

daily incremental run は未作成のため、daily run の処理件数・所要時間・成否は未確認です。最後のスケジューラ単独起動は約10.4秒で、既存 weekly run により開始前に失敗しました。最初の起動では Next.js ビルドを含めて約8分23秒後に実行時モジュール解決エラーとなりましたが、MP4 run の作成前でした。

既存 weekly run の再開は、daily incremental run の開始条件を解消する一方、残り最大84件の追加取得と記録更新を伴います。この既存 run を再開するかは未承認のため、変更していません。

実行ログ: `F:\HakkutsuLAB\workspace\Users\DELL\AppData\Local\HakkutsuLAB\scheduled-update-logs\20261216-040815-daily-0030-task-amateur-mp4-completion.log`

## 変更ファイル

- `scripts/local-admin-update.mjs`
- `scripts/local-admin-update-helpers.mjs`
- `scripts/run-scheduled-update.ps1`
- `scripts/run-amateur-mp4-completion.ts`
- `scripts/register-next-server-only.mjs`
- `codex-mp4-direct-report.md`

コード変更コミット: `a09f4707` (`main`)
