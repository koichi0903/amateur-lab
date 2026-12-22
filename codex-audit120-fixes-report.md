# 120点再監査 修正レポート（2026-12-22）

## 検証条件

- worktree: `F:\HakkutsuLAB\worktrees\hp-receiver-20261221` / branch `codex/hp-receiver-20261221`
- `npx tsc --noEmit` と `next build --webpack` を実行。
- ローカル本番ビルドを `http://localhost:3100` で確認。PC は 1440×900、モバイルは 390×844。
- キャプチャ: `verify/audit120-fixes/`。TOP、女優、作品、sale、amateur、feed のPC/モバイル計12枚。feed 2・3件目は要素単位のPCキャプチャも保存。
- DB migration は追加していない。

## 1. 価格記録日の引き当てを全棚で統一

- **対応内容:** 共通の `buildInsightsForWorks` が作る作品ID別インサイトを、女優ページのセール・高コスパ・出演・統合出演棚と、作品ページの関連作品カードへ渡すようにした。共通カードがそのインサイトから価格記録日を表示する。
- **変更ファイル:** `src/components/catalog/ActressDetailPage.tsx`, `src/components/catalog/IntegratedActressWorksSection.tsx`, `src/app/works/[id]/page.tsx`, `src/app/components/RelatedWorks.tsx`, `src/components/catalog/FanzaStyleWorkCard.tsx`
- **確認方法と結果:** ローカル描画DOMで女優の「セール中の出演作品」4カードすべてに価格記録日があり、「未確認」は0件。作品の「関連作品」11カードも全件に記録日があり、「未確認」は0件。`actress-mobile.png`, `work-pc.png` を保存。

## 2. TOP第一画面の再設計

- **対応内容:** モバイルでは見出し、セール入口、作品カードの順に並べ、作品画像を高さ170pxで表示。開催中キャンペーン名と終了カウントダウンを入口に表示。価格履歴インサイトが取得できない場合も、ランキング・セール・新着・VR候補から画像付き作品を選ぶフォールバックを追加。
- **変更ファイル:** `src/app/page.tsx`, `src/components/home/hero/Hero.tsx`
- **確認方法と結果:** `top-mobile.png` で390px幅の初期画面内に作品画と「SALE ENDS」カウントダウンを確認。`top-pc.png` でもキャンペーン入口と作品画を確認。本番でバナーが見えなかった理由は、当時のTOP Hero がキャンペーン情報を受け取らず、セール作品プレビューだけを条件表示していた実装差。ローカルの既存入口は本番側に反映されていなかった。

## 3. カード画の器を /amateur 方式に統一

- **対応内容:** 通常作品カードの画像を器全体に `object-cover` で表示し、被写体の見える位置を `75% center` に調整。TOPのメイン作品画も同じ表示にした。
- **変更ファイル:** `src/components/catalog/FanzaStyleWorkCard.tsx`, `src/components/home/hero/Hero.tsx`
- **確認方法と結果:** `sale-pc.png`, `actress-mobile.png`, `work-pc.png` で横長の灰色余白がないことを確認。

## 4. 薄い履歴カードの表示ルール

- **対応内容:** 価格履歴が2点未満の場合、判断チャート、履歴要約、記録最安値表示を出さない。選択肢のうち「何も出さない」を採用。割引率が正の場合のみ `n%OFF` を表示する。
- **変更ファイル:** `src/components/catalog/FanzaStyleWorkCard.tsx`
- **確認方法と結果:** 条件分岐を確認。1点履歴は `recordedHistoryCount >= 2` を満たさず、チャート・記録最安値表示が出ない。0% OFF は既存の正数条件で抑止される。

## 5. チャート描画の修正

- **対応内容:** チャート点は有限の正価格だけを採用し、0円や欠損値を点として描かない。数値の価格軸は存在せず、右端ラベルは「今日」。最下部へ落ちて見える原因になっていた、線の終点からチャート底へ閉じる半透明の面塗りを削除し、価格線だけを表示。
- **変更ファイル:** `src/lib/miniPriceChart.ts`, `src/components/home/MiniPriceHistoryChart.tsx`
- **確認方法と結果:** `sale-pc.png` の履歴チャートで右端の価格0表示と底へ落ちる面塗りがないことを確認。価格線は実価格点の範囲に表示。

## 6. TOPの劣化モード対策

- **対応内容:** TOPの価格履歴、素人棚、セール、新着、ランキング、VR棚の取得失敗を追跡し、該当する価格インサイトまたは作品棚の近くに再確認を案内する。履歴データが無いときも作品画像は別候補から補う。
- **変更ファイル:** `src/app/page.tsx`, `src/components/home/PriceInsightSections.tsx`, `src/components/home/HomeWorkCatalog.tsx`
- **確認方法と結果:** timeout/error 時に fallback 値を返す分岐と `role="status"` 表示をコードで確認。timeout の人工再現キャプチャは未取得。通常時はTOPのPC/モバイル描画を確認。

## 7. 運営側文言の排除

- **対応内容:** /sale の並び順説明から乖離率の計算式を外し、購入者向けの説明へ変更。作品ページのクーポン注記をサイト側で確認できる範囲に限定。
- **変更ファイル:** `src/app/sale/value/[slug]/page.tsx`, `src/app/components/BuyerFirstPurchaseNote.tsx`
- **確認方法と結果:** 文言の差分を確認し、`sale-pc.png` と `work-pc.png` で表示を確認。
- **変更前後:**
  - 並び順: 乖離率の計算式説明 → 「記録最安値に近い作品から表示します。同じ販売形式・視聴期間の過去90日間の記録を比べ、履歴が確認できない作品は後半に表示します。価格は取得時点の記録です。」
  - クーポン: 「初めての方は500円OFFクーポンが使える場合があります。対象作品・利用条件・配布状況はFANZA公式ページでご確認ください。」 → 「初めての方向けの割引は、対象作品・利用条件・配布状況によって異なります。」

## 8. 女優モバイルのチップ壁

- **対応内容:** モバイルではメーカーを8件表示し、「すべて見る」で残りを展開。PCは全件表示を維持。
- **変更ファイル:** `src/components/catalog/ActressMakerChips.tsx`, `src/components/catalog/ActressMakerHubLinks.tsx`
- **確認方法と結果:** 8件表示・展開ボタンの分岐とPC向けCSSを確認。女優ページのPC/モバイルキャプチャを保存。

## 9. 作品ページPC左カラムの空白とPRバナー

- **対応内容:** PCヒーローの左メディア列の行スパンを3から2へ変更。FANZA TVバナーは公式ウィジェットJSから画像を取得し、5秒内に画像が生成されない、画像読込に失敗する、またはスクリプトが失敗した場合はバナー枠ごと表示しない。
- **変更ファイル:** `src/app/components/WorkDetailHero.tsx`, `src/app/components/FanzaTvTrialAffiliateCta.tsx`, `src/app/guides/DmmAffiliateBanner.tsx`
- **確認方法と結果:** PC作品描画で左カラムのヒーロー高さを確認。モバイル作品画面に空のバナー枠が残らない実装を確認。今回の初期画面キャプチャ位置ではバナー領域までスクロールしていないため、画像取得成功状態の目視確認は未実施。画像URLは第三者ウィジェットが実行時生成し、固定URLとしては確認できなかったため、非表示フォールバックを採用。

## 10. /feed の検証手段と表示改善

- **対応内容:** 再生開始前に動画要素が黒く表示されるカードへ、作品ジャケットをポスターとして重ねる。再生開始後は動画表示へ切り替える。動画外周にはジャケット由来のぼかし背景を出す。元ジャケットが展開図の作品は入力画像自体に裏表紙・バーコードが含まれるため、別画像素材の差し替えはできない。
- **変更ファイル:** `src/app/feed/SwipeFeed.tsx`, `src/app/feed/feed.module.css`
- **確認方法と結果:** ページ全体のスクロールキャプチャはカードが変わらないことがあったため、Playwrightで `[data-feed-index="1"]` と `[data-feed-index="2"]` をそれぞれ要素単位で撮影。手順: `/feed` を開く → `locator('[data-feed-index="1"]').screenshot(...)` と index 2 を別々に実行。`feed-card-2-pc.png`, `feed-card-3-pc.png` を保存。ヘッドレス環境では再生開始直後の黒い動画フレームがポスターを覆うケースが残り、キャプチャでも一部の映像領域は黒い。実ブラウザー再生時の黒さが動画素材由来かはこのキャプチャだけでは判定できない。

## ビルド・成果物

- `npx tsc --noEmit`: 成功（最終変更のビルド内TypeScript確認も成功）。
- `next build --webpack`: 成功、143ページ生成。
- 全6面×PC/モバイルのローカル画面: 各HTTP 200。キャプチャは `verify/audit120-fixes/`。
- commit: 作成後にハッシュを追記。
- push / deploy: 実施していない。
