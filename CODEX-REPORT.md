# 発掘LAB 納品監査DA束 修正レポート

実施日: 2026-12-26（JST）  
基点: `origin/main` / `e13700330f14a388c1c78abd54dd2690ac2c5724`  
作業ブランチ: `codex/hp-audit-fix-20261226`  
デプロイ回数: **0**（ローカルビルド・ローカル撮影のみ）  
push: **0**

## DA-01 クライアントエラー画面

- 対応: `src/app/error.tsx` にサイト体裁の日本語復帰画面を追加。`src/app/global-error.tsx` のNext既定英語表示も日本語UIへ置換し、両方に再読み込みとTOPリンクを実装。
- 原因調査: `/new`・`/sale`・`/deals` はサーバー側ページで、3ページに共通するクライアントデータ取得競合や古いチャンク参照をコードから特定できなかった。報告されたISR再生成窓はこのローカル環境では再現していない。従って旧チャンク・hydration等を根本原因と断定していない。以前の `global-error.tsx` がNextの `NextError` を表示していたため、発生時に既定英語文が出る経路は確認できた。
- 検証: ローカル専用の一時例外ページでReact render例外を発生させ、境界UIの見出し・再読み込み・TOPリンクを確認してからページを削除。
- 撮影: `artifacts/delivery-audit/audit_error_test-1440x1100.png`。
- 自己確認: 対象3ページは本番ビルド起動後にHTTP 200、`pageErrors: []`。既定英語エラー文なし。
- 変更ファイル: `src/app/error.tsx`, `src/app/global-error.tsx`, `scripts/delivery-audit-capture.mjs`。

## DA-02 素人掲載件数

- 対応: 素人一覧データ取得に `is_listed = true` を追加。ジャンル・メーカー件数は掲載作品をページング取得し、`content_id` を重複排除して分類別集計する。ジャンル・メーカー詳細の作品ID取得も掲載作品の `iteminfo` を同じ分類条件で集計する。女優索引の既存SQLは `w.is_listed = true` で絞られていることを確認。
- 確認面: `/amateur/genre/[name]`、`/amateur/maker`、`/amateur/maker/[name]`、`/amateur/actress`、`/actress/amateur/[name]`。一覧・詳細の件数経路を確認し、一覧と詳細の代表面をPC・モバイル撮影。
- 自己確認: ローカル `/amateur/genre/中出し` は「全3,376作品」と表示。掲載素人作品の集計対象は5,014件。未掲載母集団数は掲載件数に混ぜない。
- 撮影: `amateur_genre-`, `amateur_maker-`, `amateur_actress-`, `amateur_maker_E4_BF_BA_E3_81_AE_E7_B4_A0_E4_BA_BA_Z-`, `actress_amateur_E8_99_B9_E6_9D_91_E3_82_86_E3_81_BF-` の各 `-1440x1100.png` と `-390x844.png`。
- 変更ファイル: `src/lib/dmm/fanzaAmateurCatalog.ts`。

## DA-03 終了済みセール

- 対応: 共通 `CampaignStatus` が対象期間から終了を判定し、「このセールは終了しました」と開始・終了日時を表示。終了済みかつ価格比較データなしの場合も「これからデータがそろう」文面を出さず、終了と期間を表示。
- 自己確認: `100yen-2026-first-wave` は2026-11-27〜29の終了表示。`year-end-2026` は2026-12-25〜28の開催中表示を維持。
- 撮影: `sale_value_100yen_2026_first_wave-` と `sale_value_year_end_2026-` の各 `-1440x1100.png` と `-390x844.png`。
- 変更ファイル: `src/app/sale/value/[slug]/CampaignStatus.tsx`, `src/app/sale/value/[slug]/page.tsx`。

## DA-04 説明のないスコア

- 対応: `/price-insights` の「価格の目安 n/100」を削除し、価格・価格履歴の表示は維持。Discovery理由文から発掘スコア・買い時スコア数値を削除。`/search` 初期棚を「発掘LABのおすすめ順」に変更。
- 並び基準: `/search` は `getDiscoveryWorks()` の `score` 降順（nullは後ろ）で並べ、8件に制限。見出しは複合発掘条件に基づくおすすめ順を平易に示す。
- 撮影: `price_insights-`, `discovery-`, `search-` の各 `-1440x1100.png` と `-390x844.png`。
- 変更ファイル: `src/app/price-insights/page.tsx`, `src/lib/discoveryScore.ts`, `src/app/search/page.tsx`。

## DA-05 TOP全棚の重複

- 対応: WD-03の優先順（今日の買い時→価格急落→過去最安値更新→後続カタログ棚）を維持し、各価格棚で予約済み作品を再利用しない。価格棚に選ばれた素人作品IDも後続のセール・新着・ランキング棚から除外。候補不足時は棚の表示件数を減らす。
- 自己確認: 本番ビルドを起動したローカルDOM監査で、PC 1440px・モバイル390pxとも8棚、作品URL重複 **0件**。監査時の非GET遮断数は0。`scripts/delivery-audit-home-shelves.mjs` で再実行可能。
- 撮影: `home-1440x1100.png`, `home-390x844.png`。
- 変更ファイル: `src/app/page.tsx`, `src/components/home/PriceInsightTabSections.tsx`, `src/components/home/HomeWorkCatalog.tsx`, `src/lib/homeAmateurPriceInsightIds.ts`, `scripts/delivery-audit-home-shelves.mjs`。

## DA-06 ガイド開示文

- 対応: `src/lib/affiliateDisclosure.ts` に既存全文を一元化し、ガイド詳細の共通描画に適用。初回購入、比較ガイド、通常・素人ガイド一覧にも同文を同じラベル直下の小文字体裁で追加。
- 対象: 既存の全ガイド詳細ページ（通常・素人パスを含む）と、確認できたガイド一覧・比較ガイド面。旧ラベルのみだった詳細ページから2件を撮影。
- 撮影: `/guides/fanza-registration` と `/guides/fanza-sale-timing` の `guides_fanza_registration-` / `guides_fanza_sale_timing-`、各 `-1440x1100.png` と `-390x844.png`。
- 変更ファイル: `src/lib/affiliateDisclosure.ts`, `src/app/guides/[slug]/page.tsx`, `src/app/guides/page.tsx`, `src/app/amateur/guides/page.tsx`, `src/app/guide/first-purchase/page.tsx`, `src/app/compare-guide/page.tsx`。

## ビルド・テスト・撮影

- ローカルビルド: `NEXT_DIST_DIR=.next-delivery-audit-20261226 npm.cmd run build` 成功（Next.js 16.2.9、144静的ページ生成）。
- 型検査: ビルド内TypeScript検査成功。独立 `npx.cmd tsc --noEmit` も成功。
- 既存テスト: package.json にある15本の `test:*` スクリプトをすべて実行し、すべて成功。
- 撮影: `scripts/delivery-audit-capture.mjs` は初回ページ遷移前にブラウザーの全リクエストを検査し、GET以外を遮断する。全対象ページはHTTP 200、`pageErrors: []`、遮断非GET 0件。影響ページとDA-02同型面の撮影は各PC 1440×1100・モバイル390×844。
- 補足: 初回調査中の開発サーバー撮影 `amateur_genre_E4_B8_AD_E5_87_BA_E3_81_97-1440x1100.png` は暫定値を含むため、最終確認には使わない。最終版は `amateur_genre-1440x1100.png`。暫定画像は作業ディレクトリに残しているが、コミット対象外。

## 未解決事項

- DA-01のISR再生成時の元例外はローカルで再現せず、コードから特定できていない。表示受け皿の検証は完了。
- 最終ローカル確認時、`/deals` の4種類のキャッシュ再検証がサーバーログに `Failed to load deal works` と記録された。ページ遷移自体はHTTP 200でクライアント例外はなかったが、当該キャッシュ更新の成否はこの監査では解消していない。

## コミット

- 実装修正コミット: `3f512ed6273b9fab0d4c9526144c68d74952bdc3`
