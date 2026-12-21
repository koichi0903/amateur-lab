# 発掘LAB 受け皿HP実装レポート（2026-12-21）

## 結論

差分7項目を反映しました。ローカル型チェックは成功し、本番ビルドはコンパイル成功・TypeScript工程完了・静的ページ143/143生成まで確認しました。本番デプロイとpushは実施していません。

## 項目別

1. **TOP第一画面の作品カード** — 既存のセール棚取得 `saleWorks` を再利用し、Hero内にジャケット・販売価格・OFF率を持つ最大3枚の棚を追加しました。390px/1440px用のレスポンシブ表示です。
2. **作品ページの終了カウントダウン** — `sale_end_at` を渡す共通 `SaleCountdown` が作品ページ価格欄にすでに実装され、`/feed` と同じ「終了まで」の表示形式でした。今回の変更で維持しています。
3. **女優ページの作品棚** — プロフィール直下にセール作品棚を追加し、セール本数と最安価格を表示します。
4. **セール棚カードの価格記録日** — 比較処理が取得済みの `price_history.changed_at` 最新値を比較結果に含め、カードの価格記録日に渡すよう変更しました。
5. **/amateur の統計不一致** — 旧集計はカード棚と別のテーブル経路でした。表示を同一の `sections.campaign` から計算する方式に変更し、掲載本数・最大割引・最安を棚と揃えました。
6. **カード画像の顔側表示** — 展開図画像の表示領域を右半分へ移動し、作品カードで表紙側が見えるようにしました。
7. **0件・未取得時の統計表示** — TOPは値が正の統計項目だけを表示します。/amateurはセールカードがある場合のみ、同一カード集合から集計を出します。

## 変更ファイル

- `src/app/page.tsx`
- `src/app/amateur/page.tsx`
- `src/components/home/hero/Hero.tsx`
- `src/components/catalog/AmateurHomeSections.tsx`
- `src/components/catalog/ActressDetailPage.tsx`
- `src/components/catalog/FanzaStyleWorkCard.tsx`
- `src/lib/saleValuePriceSeries.ts`

DB migrationは不要でした。

## 確認結果

- `tsc --noEmit --pretty false --diagnostics`: 成功（2,371ファイル）
- `npm run build` (`NEXT_DIST_DIR=.next-hp-receiver`): webpackコンパイル成功、Next.js内TypeScript工程完了、静的ページ143/143生成、ルート一覧出力を確認
- ビルド環境にSupabase/DMMの認証情報がなく、データ取得失敗の警告ログが出ました。静的ページ生成は完了しています。認証済みデータを使った表示確認は未実施です。
- 本番デプロイ・push: 未実施

## 未解決点

指定元の共有 checkout は `codex/actress-grid-landing-20261216` 上で多数の既存変更があり、既存 `main` worktree も未コミット変更を含み `origin/main` より54コミット遅れていました。これらを保護するため `origin/main`（`32ddac56b42c9944319e2f49d9f2b63aa0afa23b`）から `codex/hp-receiver-20261221` を作成して作業しています。このため共有 `main` ブランチへの直接コミットは未実施で、専用ブランチにコミットしています。統括側でのmain取り込みとpushが必要です。
