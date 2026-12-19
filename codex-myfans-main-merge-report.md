# MyFans 再監査 main 取り込みレポート

作業日: 2026-12-20（JST）

## 到達点

- 作業ツリー: `C:\Users\DELL\AppData\Local\Temp\bundle-myfans-fix-20261220`
- 基点: `origin/main` / `b1fb57f1c3969c0cd6779f50d2a8edb3b515331b`
- 統合実装コミット（レポート作成直前の HEAD）: `e4fe2f16e38bb4dd9495fd741a6eb0a22e8cccd7`
- 指定6コミットは個別コミットとして取り込み、その後に競合解消と検証キャプチャを `e4fe2f16` に記録。
- 本番デプロイ回数: 0。push: なし。

## 競合解消

### `src/app/myfans/creators/[id]/page.tsx`

- main の v4 ページ構成を土台にし、included count、単品販売件数、ガチャ、価格記録、購入前の注意事項を維持。
- 再監査側の `myfansPlanPriceRecord` を使い、`plans[].displayed_price` と記録日をヒーローに1回表示。価格履歴・価格ファクト欄・参加方法欄での重複表示は除去。
- 作品カードからいいね数、未確認の公開日、素材なしの空サムネイルを除去。単品価格を出し、作品一覧の空セクションは描画しない。代表動画とテキスト作品一覧を分けている。
- main のページ骨格を優先したため、再監査側の旧 `CreatorHeader` にあったフォロワー数・公開投稿数の個別表示は採用していない。価格・単品件数・収録本数など、main側にある購入判断用の記録は残した。

### `src/app/myfans/page.tsx`

- main の v4 トップを維持し、クリスマス100円棚、単品棚、価格帯、購入シグナル、対象クリエイター数を残した。
- PICK UP とクリエイター一覧の価格は `myfansPlanPriceRecord` から取得し、記録日を併記。動画ポスターも表示する。
- 再監査側の旧カード一覧と RECENT POSTS 構成は採用していない。main側の棚・価格帯・購入シグナルを同じページで維持するため。

### `src/lib/myfansPublic.ts`

- main の購入シグナル・作品価格処理とクリエイター別の最新記録選択を維持。
- 再監査側から nested `plans[].displayed_price` と included count の読み取り、指定動画のローカルポスター対応を統合。ポスター画像が作品素材一覧へ混入しないよう除外。
- `src/app/myfans/myfans.module.css` にはヒーロー動画を `contain` 表示する指定を追加。

## 検証

- `npm run build`: 成功。最終ビルドは `✓ Compiled successfully`、TypeScript、143静的ページ生成、build trace まで完了。
- `npx tsc --noEmit`: 成功。
- `src/lib/myfansPlanPrice.test.ts` と `src/lib/myfansPublic.test.ts`: 4件成功。
- `scripts/test-myfans-public-display-contract.mjs`: PASS。
- 初回buildは別ドライブの `node_modules` junction をwebpackが解決できず失敗。Next.js本体をworktreeに置き、その他依存を個別リンクする形へ変更後、最終buildに成功。

## 描画キャプチャ

390×844で撮影し、全画像を開いて目視確認した。保存先は `main-merge-shots/`。

- `/myfans`: `myfans-viewport.png`, `myfans-full.png` — HTTP 500。サーバーログにMyFansデータ取得時の `TypeError: fetch failed` が記録された。画面はclient-side exceptionとなり、クリスマス100円棚を描画・目視確認できていない。失敗画面を証跡として保存。
- `/myfans/creators/hentaicouplejp`: `hentaicouplejp-viewport.png`, `hentaicouplejp-full.png` — HTTP 200。`¥3,588〜/月` と記録日 `2026/12/19` を確認。画面内のプラン価格表示は1回。
- `/myfans/creators/alain`: `alain-viewport.png` — HTTP 200。`¥2,988〜/月` と記録日 `2026/12/19` を確認。
- `/myfans/creators/airi_yanooo`: `airi_yanooo-viewport.png` — HTTP 200。
- 撮影サーバー PID `11456` は停止済み。port 3100 は終了時に待受なし。

## 残件

`/myfans` の実行時データ取得失敗の原因となった個別リクエストは特定できていない。クリスマス100円棚の表示継続はソース上に残っているが、今回の実行環境では画面上の確認が未完了。Supabaseへのローカル接続が回復した状態で `/myfans` の再撮影と棚の目視確認が必要。
