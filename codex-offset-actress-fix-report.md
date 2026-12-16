# ActressSearch offset cap fix report

作成日: 2026-12-16 (Asia/Tokyo)

## 結論

ActressSearch の全件数は **60,890件** で、2026-12-21 12:00 JST に予定されている offset 上限 5,000 の変更後は、無条件の全件走査を完了できないリスクが実在する。全件を保証できる条件分割を確認できなかったため、offset を 5,000 以下に強制し、到達範囲を処理した場合は部分取得と明示する方式を採用した。

## 実測と分割条件の確認

- 2026-12-16 に DMM Affiliate API の ActressSearch を1回、hits=1&offset=1 で実行。HTTP 200、result.total_count=60890、プロフィール1件を確認。
- initial は有効な絞り込みだが、50音の初期区分を照会したところ「あ」だけで 5,999件。単一区分を offset 5,000 以下で完走できない。
- ひらがな46区分の件数合計は59,620件。濁音・半濁音等23区分は1,266件。合計は60,886件で、全体より4件少なく、確認した文字区分だけで全件網羅とは判断できない。
- keyword=あい 単独では2,234件。initial=あ と keyword=あい の同時指定は5,999件のままで分割されなかった。API応答上、併用条件で「あ」区分を狭められなかった。keyword単独条件は重複し、網羅的な相互排他区分になることを確認できない。
- よって initial/keyword による全件を保証する分割は採用しなかった。DMM の公式APIリファレンス (https://affiliate.dmm.com/api/) はこの環境から地域制限ページへ転送され直接確認できず、条件の挙動は上記の実API応答で確認した。補助資料: https://adafi-tips.com/posts/00012/

## 実装

- DMM リクエストに使う offset を 1〜5,000 にクランプ。既存の ?offset=<number> POST URL 形式を維持し、古い/不正な大きい再開 offset も 5,000 に丸める。
- 続きの offset は上限内かつ全体件数内の場合だけ返す。API上限に達して走査が止まった場合は coverageLimited=true を返し、route 応答と管理画面の完了 alert で部分取得と残件を明示する。上限で止まった場合は completed=false とし、全件完了の意味で返さない。
- 全件を埋める別データ源は、このAPIの offset ページングだけではない、権利・利用条件を満たす DMM/FANZA の完全な女優ディレクトリ取得元または変更前に保存した完全スナップショットが必要。作品の ItemList に含まれる女優IDや actress_id 単体検索は、その作品に登場するIDのプロフィール補完には使えるが、全女優の発見元にはならない。
- resume token / URL 形式の移行なし。DB migration なし。全件取得は保証されず、後続約55,890件は未取得になり得る（offset 5,000 でのページ境界・返却内容により正確な欠損数は変わり得る）。

## 変更ファイル

- src/lib/admin/updateActressProfiles.ts
- src/app/api/actress-profile-update/route.ts
- src/app/admin/update/page.tsx
- codex-offset-actress-fix-report.md (本レポート)

## 検証

- 型チェック: npx.cmd tsc --noEmit --incremental false 成功。
- Production build: npm.cmd run build 成功。環境変数を持たない clean main worktree で実施したため、静的生成時に DB/API 環境不足の警告が出たが、コンパイル、TypeScript、全ページ生成、build は成功。
- route handler をローカルで直接実行し、実 DMM API に対して offset=999999 を指定。応答は HTTP 200、offset=5000、processedCount=100、totalCount=60890、nextOffset=null、coverageLimited=true。100件の小さな upsert を実施。全件の production profile pass は行っていない。
- git diff --check 成功。
- DMM offset のリクエスト値をコードでクランプしていること、および上記 local route 応答で 5,000 を超える再開 offset が 5,000 に収まることを確認。

## Commit / deployment

- Code commits: 4c3308173a4baded880b21e58a17fb2e341e6c96, 57a0e5c542f9f253537dd02132acda97e1267579
- Deployment ID: dpl_7sHsdGKAAAUi3aPMVqzJQhCeGXBD (READY, final code commit 57a0e5c)
- Production alias: hakkutsu-lab.com が上記 deployment を指すことを確認 (2026-12-16)
- GitHub Production build run 49732766793: success。Vercel main pipeline: READY、production alias 更新を確認。

## 注意点

この変更は API エラーを防ぎ、部分取得を明示するが、60,890件全体の profile pass は完成しない。完全網羅が必要なら、完全な公式ディレクトリ取得元または offset 変更前の完全スナップショットを確保して別途取り込む必要がある。
