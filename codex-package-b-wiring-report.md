# パッケージB配線レポート

実施日：2026-12-20 JST  
作業ツリー：`C:\Users\DELL\AppData\Local\Temp\bundle-packageb-20261220`（detached、開始時HEAD `4641b7107122809d40aba25a7635a1b297d729e7`）

## 結論

変更駆動の再検証を追加し、指定ページと子サイトマップをオンデマンド失効へ切り替えた。セール用・MyFans用の呼び出し、27許可パスを一括失効する週次安全網を実装し、Task Schedulerへ登録した。本番デプロイは0回。

| 変更対象 | 変更前 | 変更後 |
| --- | ---: | ---: |
| `/actress` | 43,200秒 | `false` |
| `/amateur` | 10,800秒 | `false` |
| `/amateur/actress` | 300秒 | `false` |
| `/new` | 1,800秒 | `false` |
| `/ranking` | 86,400秒 | `false` |
| `/sale` | 86,400秒 | `false` |
| `/sitemap.xml` | 86,400秒 | `false` |
| `/api/amateur` | 86,400秒 | `false` |
| `/myfans/creators/[id]` | 300秒 | `false` |
| `/sitemaps/[name]` | 21,600秒 | `false` |

ビルド表の再検査で、対象ルートは上記タイマーを表示しなくなった。Next.jsが対象ページを静的生成（`○`）または要求時描画（`ƒ`）し、再検証APIから失効できる状態を確認した。`/amateur` の15分・3時間キャッシュ、`/api/amateur` の1日レスポンスヘッダー、サイトマップの6時間キャッシュも内側に残っていたため、タグ失効と両立する無期限キャッシュに変更した。`/myfans`、`/`、`/deals` など `force-dynamic` 指定のページは触れていない。

## 許可パスとタスク別配線

`src/app/api/revalidate/route.ts` の `ALLOWED_PATHS` は21件から27件へ増加。追加は `/actress/[name]`、`/amateur/actress`、`/sale/value/[slug]`、`/sitemaps/[name]`、`/myfans`、`/myfans/creators/[id]`。ルートパターンは `revalidatePath(pattern, "page")` で失効する。`full: true` は入力配列を信用せず、サーバー側許可リスト全体を対象にする。

`REVALIDATION_PATHS_BY_TASK` の割当：

- 0030価格・作品更新（reserve/new/old等）：`/new`、`/ranking`、`/actress`、/amateur系ハブ、`/api/amateur`、`/sitemap.xml`、`/sitemaps/[name]`。販売価格変化が各一覧・価格APIと作品サイトマップへ及ぶため。
- 1030価格・販売更新（sale/ended-sale/ranking/score等）：上記の対応ハブに加え `/sale`、`/sale/value/[slug]`、`/deals`、`/feed`。セール・値下げ内容を表示する対象に限定。
- amateur APIカタログ・期間限定セール処理：`/amateur`、`/amateur/actress`、`/api/amateur`、`/amateur/sale`、両サイトマップ。カタログとタクソノミーを再構築。
- `/myfans` と `/myfans/creators/[id]` は価格バッチではなく、日次MyFans収集完了後に個別配送。
- `/sitemap.xml` と `/sitemaps/[name]` は変更対象となる各日次価格・カタログ処理に割当。サイトマップ内のキャッシュも `seo-sitemap-rendered` タグで同時失効。

## セール切替

`scripts/revalidate-package-b.mjs sale` を追加。PCの `.env.local` から実行時に `REVALIDATE_SECRET` を読み、値をログへ出さず本番 `/api/revalidate` に送る。対象は `/`、`/sale`、`/sale/value/[slug]`、`/deals`、`/ranking`、`/new`、`/actress`、amateur系ハブとAPI、サイトマップ。ローカルでHTTP 200、13パス失効を確認。

切替テンプレート自体はこのレーンの変更対象外。標準手順では「切替成功後、公開ページ確認の前」に本スクリプト実行と成功ログ確認を追加する案を統括へ提示する。

## MyFans日次収集

ホスト経路 `F:\HakkutsuLAB\migration\scripts\run-myfans-public-daily-capture-host.ps1` を更新した。収集成功後に限って `scripts/revalidate-package-b.mjs myfans` を呼び、`/myfans` と `/myfans/creators/[id]` を配送する。収集失敗時は呼ばない。配送の成否は同じ収集ログへ記録する。配送失敗時は収集完了をログに残したうえでタスクを失敗終了させる。未デプロイの期間に補助スクリプトが存在しなくても、収集開始前に止めず、完了後の配送失敗として記録する。

ビルド済みローカルサーバーで `myfans` モードを実行し、HTTP 200・2パス失効を確認。ホストの収集自体は実行していない。

## 週次全量安全網

`full: true` はAPI側で許可パス27件すべてを展開し、サイトマップ・FANZAカタログ関連タグも失効する。全件事前生成はしない。

- タスク名：`HakkutsuLAB-PackageB-Weekly-Revalidate`
- 周期：毎週日曜15:30（Asia/Tokyo）
- 初回：2026-12-27 15:30。まだ本番デプロイ前のため登録当日には走らせない。
- ログ：`F:\HakkutsuLAB\workspace\Users\DELL\AppData\Local\HakkutsuLAB\scheduled-update-logs`
- 読み戻した Task Scheduler `/tr`（`Task To Run`）：`C:\WINDOWS\System32\wscript.exe C:\Users\DELL\run-hidden.vbs F:\HakkutsuLAB\migration\scripts\run-weekly-package-b-revalidate.cmd`

週次スクリプトをビルド済みローカルサーバーへ手動実行し、HTTP 200・27パス失効を確認。セール・MyFans各モードも同サーバーで成功（13件、2件）。Task Scheduler本体は未実行で、読み戻し状態は `Ready`。本番APIに対する事前実行・本番デプロイはしていない。

## サイトマップ

`src/app/sitemap.xml/route.ts` はビルド出力で静的生成（`○`）。子の `src/app/sitemaps/[name]/route.ts` は動的Route Handler（`ƒ`）で、`seoSitemap.ts` からDBに基づくindex・catalog・works等を生成する。子サイトマップのXML本体とwork shard/index-pathsキャッシュに `seo-sitemap-rendered` タグを付け、`/sitemap.xml` または `/sitemaps/[name]` の要求時に失効する。固定6時間のHTTPキャッシュヘッダーは除去した。

## 検証・コミット

- `npm.cmd run build`：成功。最終ビルドでTypeScript検査も成功、143静的ページ生成。ビルド中にホームの価格履歴取得がタイムアウトしてフォールバックした警告が1件あったが、ビルドは成功。
- `npx.cmd tsc --noEmit`：成功（個別実行）。最終ビルド内のTypeScript検査も成功。
- `npm.cmd run test:scheduled-update`：41件成功、失敗0件。
- ESLint：変更対象の検査でエラー0件。`seoSitemap.ts` に既存未使用定数 `AMATEUR_ACTRESS_PAGE_SIZE` の警告1件。
- ローカルAPI：`full` 27、`sale` 13、`myfans` 2パス、全てHTTP 200。
- 実装コミット：`1fba887f80402313e9456012d9e54b211781fb6b`。
- 初回実行を次週へ延期するTask Scheduler設定コミット：`55b508ca20c60f46a7e0642e28cc9b9db98affdf`。
- 本番デプロイ回数：0。DB変更：0。

コスト効果 `-$0.35〜0.5/日` は起案側の推定であり、この作業では請求額や実削減量を計測していない。統括再検品と同梱デプロイ後に、最初のTask Scheduler実行・MyFans配送の実ログを確認する。
