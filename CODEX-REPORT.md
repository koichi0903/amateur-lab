# MyFans 納品監査修正レポート

実施日: 2026-12-26

対象 worktree: `F:\HakkutsuLAB\worktrees\mf-audit-fix-20261226`

ブランチ: `codex/mf-audit-fix-20261226`

起点: 更新後の `origin/main` (`e13700330f14a388c1c78abd54dd2690ac2c5724`)

実装コミット: `3e19c803145fbd95ac98b198f79596b5cd798e96`
デプロイ回数: **0**（push も未実施）

## 実施結果

|項目|対応・自己確認|主な変更ファイル|
|---|---|---|
|R-1 棚の重複|TOPの棚で先行棚の作品キーを除外し、同一作品を複数棚へ出さないようにした。割引棚はセール表示に加えて価格履歴上の以前の価格が確認できる作品から選択。後段の「記録で確認できたセール・値下がり」は過去価格より現在価格が下がった記録がある作品だけを選び、先行棚およびキャンペーン棚と重複するキーを除外する。候補不足時は追加せず棚の件数を減らす。単品棚も既使用作品を除外する。|`src/app/myfans/page.tsx`, `src/lib/myfansPublic.ts`, `src/lib/myfansPublic.test.ts`|
|R-2 プラン価格|期間ごとに金額を一つに整理。実質月額記録があればその値を優先し、実測値がない期間のみ手数料込み月額を「概算」として表示する。従来の重複表示となる別金額行を除去。|`src/app/myfans/creators/[id]/page.tsx`|
|R-3 収録マトリクス|観測ログ表現を利用者向けの説明に変更。作品・プランごとに最新の確認済み状態を1セルにまとめ、記録のない作品は行ごと表示しない。大量の「未観測」セルを表示しない。|`src/app/myfans/creators/[id]/page.tsx`, `src/lib/myfansPublic.ts`, `src/lib/myfansPublic.test.ts`|
|R-4 無料プラン|価格履歴の表示対象から¥0プランを除外。プラン紹介自体は変更していない。指定4ページの撮影結果では無料プランの「¥0 → ¥0/月」表示を確認しなかった（`zeroFreePriceInHistory=false`）。|`src/lib/myfansPublic.ts`, `src/lib/myfansPublic.test.ts`|
|R-5 相対日付|0日前を「本日」、1日前を「昨日」、2日以上を「n日前」に統一。TOPのPICK UPとクリエイター詳細の最終記録日表示に適用。日付境界はAsia/Tokyo基準。|`src/lib/myfansPublic.ts`, `src/app/myfans/page.tsx`, `src/app/myfans/creators/[id]/page.tsx`, `src/lib/myfansPublic.test.ts`|
|束A null価格|最新の行がnull価格でも、同一作品の最新のnullでない価格記録を棚の価格判定・表示に利用。作品の最新キャプチャ所属は維持する。価格履歴側もnull行で直近の有効価格が失われないようにした。|`src/lib/myfansPublic.ts`, `src/lib/myfansPublic.test.ts`|
|束B サイトマップ|クリエイター個別URL 19件を静的子サイトマップに追加。ローカル `GET /sitemaps/static.xml` はHTTP 200。レスポンス中の `/myfans/creators/` は**19件**。|`src/lib/seoSitemap.ts`|

### 変更ファイル一覧

- `src/lib/myfansPublic.ts`
- `src/lib/myfansPublic.test.ts`
- `src/lib/seoSitemap.ts`
- `src/app/myfans/page.tsx`
- `src/app/myfans/creators/[id]/page.tsx`
- `scripts/test-myfans-public-display-contract.mjs`
- `scripts/capture-myfans-audit-fix.mjs`
- `qa-captures-mf-audit-fix-live-20261226/`（14画像と `capture-results.json`）

## ローカル確認

- `npm.cmd run build`（`NEXT_DIST_DIR=.next-mf-audit-fix-20261226`）: 成功。全144ページを生成。
- 既存MyFansテスト: 26件成功（`myfansPublic.test.ts` 23件、`myfansPlanPrice.test.ts` 3件）。
- `node scripts/test-myfans-public-display-contract.mjs`: 成功。
- `npx.cmd tsc --noEmit`: 終了コード0。
- `git diff --check` およびコミット前の `git diff --cached --check`: 成功。
- ローカル撮影: 7ルート × PC 1440px / モバイル390px = 14枚。全件HTTP 200。
- 撮影スクリプトは最初の `page.goto` より前にブラウザ側のrouteを設定し、GET/HEAD以外をabortする。`capture-results.json` 上、遮断された非GET/HEADリクエストは全撮影で0件。
- 撮影はローカルアプリから読み取り専用の現行記録を取得するモードで実施（`__localPreview=0`）。ページへの更新操作は行っていない。

### 撮影ファイル名

保存先: `qa-captures-mf-audit-fix-live-20261226/`

- TOP: `top-pc1440.png`, `top-mobile390.png`
- やのあいり: `yano-pc1440.png`, `yano-mobile390.png`
- まい: `mai-pc1440.png`, `mai-mobile390.png`
- アラン: `alain-pc1440.png`, `alain-mobile390.png`
- 手コキ搾精女子: `tekoki-pc1440.png`, `tekoki-mobile390.png`
- みとあかね: `mito-pc1440.png`, `mito-mobile390.png`
- ミル: `mil-pc1440.png`, `mil-mobile390.png`

## 未解決事項

- 修正対象の正本として案内された `reaudit-defect-list-2026-12-26.md` はこの作業中のローカル検索で見つからなかったため、依頼文に記載されたR-1〜R-5と棚／サイトマップの既決条件を正本として実装した。
- 追加のコード上の未解決事項は確認していない。サイトマップの19件は本修正で定義した対象URLをローカル生成物上で数えた結果であり、Productionの現在の登録人数を意味しない。

## コミットと公開操作

- 実装・撮影コミット: `3e19c803145fbd95ac98b198f79596b5cd798e96`
- 本レポートは後続のローカルコミットに含める。
- push: 0回。デプロイ: 0回。
