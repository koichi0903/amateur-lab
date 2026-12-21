# HP受け皿・proxy変更 作業レポート (2026-12-21)

## origin/main の取り込み
- `origin/main` を fetch し、最新参照は `cc1edfa2`。
- `codex/hp-receiver-20261221` に `origin/main` を merge。merge commit は `22e6fe3e`。
- 競合なし。HP受け皿コミット `581fdc9f` は履歴に保持。
- 取り込み後のローカルproxy変更コミット: `685c5aeb`。

## main ブランチへの反映
- ローカル `main` へのmerge/commitは未実施。
- `main` は `C:\Users\DELL\AppData\Local\Temp\main-merge-20261214` で別worktreeにcheckout済み。開始時点で `src/app/page.tsx`, `src/lib/admin/updateActressProfiles.ts`, `tsconfig.json`, `codex-offset-actress-fix-report.md` に未コミット変更があり、`codex-console-log-report.md` も未追跡だった。
- 既存変更を損なわないため、このdirtyなmain worktreeには手を加えていない。pushと本番デプロイも未実施。

## proxy許可パス
- 両コピーの `src/proxy.ts` の `LOCAL_UPDATE_API_PATHS` に以下を追加。
  - `/api/admin/fill-sample-movie`
  - `/api/admin/jobs`
- `scheduled-current` のコミット: `ebeeee31` (`Allow loopback sample movie jobs`)。
- scheduled-currentに元からあった未追跡の2スクリプトは保持。

## 検証
- `npx.cmd tsc --noEmit --incremental false`: 成功。
- `NEXT_DIST_DIR=.next-hp-receiver-build npm.cmd run build`: exit 0。Webpack compile、TypeScript、143件の静的ページ生成を完了。
- `.env.local` にSupabase/DMMの必須値がなく、build時にデータ取得不可やsitemap生成失敗のログが出たが、ページfallbackを使ってbuild自体は成功。
- Next.jsがbuild時に `tsconfig.json` へ専用出力先のincludeを一時追加したため、build後に元のtracked内容へ復元済み。

## 状態
- task worktreeはclean。レポートコミットを含め、`codex/hp-receiver-20261221` は `origin/main` より4コミット先行。
- scheduled-currentには上記コミットと元からの未追跡2ファイルのみ。
