# 全面監査 一括実装レポート（2026-12-26）

## 実行概要

- 作業ツリー：`F:\HakkutsuLAB\worktrees\fullfix-20261226`
- ブランチ：`codex/fullfix-20261226`
- 起点：`origin/main` / `bd91e40be217c8ad9ef60e1b9403c1cca6145ec1`
- push：0回。デプロイ：0回。
- 撮影・画面QA：未完了。`localhost:3000` は別チェックアウトの PID 1324 が listen 中で、HTTP GET は応答しませんでした。停止許可の返答待ちのため、既存プロセスは維持しています。撮影先は `verify/screenshots/` です。
- 取得識別子 `AIKA` は写真未登録の女優プロフィールから読み取り専用で特定しました（登録作品数記録446件）。DB書き込みは実施していません。

## 項目別結果

| ID | 実施結果 | 変更ファイル | キャプチャ |
|---|---|---|---|
| FA-01 | 実施。女優一覧を窓型ページ送りに変更。ジャンル一覧は既に同じ窓型部品を使用していることを確認。 | `src/app/actress/page.tsx` | `verify/screenshots/actress-pc.png`, `actress-mobile.png` 未撮影 |
| FA-02 | 実施。セール特集の掲載情報を1つのレスポンシブブロックに統合。 | `src/app/sale/value/[slug]/page.tsx` | `sale_value_100yen_2026_first_wave-pc.png`, `...-mobile.png` 未撮影 |
| FA-03 | 実施。終了状態では対象件数行を出さず、取得日時不明の価格取得日行も出さない。開催中は従来どおり表示。 | `src/app/sale/value/[slug]/page.tsx` | 同上、未撮影 |
| FA-04 | 実施。価格インサイトの内部実装メモを説明文へ置換。 | `src/app/price-insights/page.tsx` | `verify/screenshots/price_insights-(pc|mobile).png` 未撮影 |
| FA-05 | 実施。`埋もれ度`・`判断`の数値ラベルを主表示から外し、根拠・価格状況を前に出した。 | `src/app/discovery/page.tsx`, `src/app/price-insights/page.tsx` | `discovery`・`price_insights` のPC/モバイル未撮影 |
| FA-06 | 実施。価格判断スコアの加点幅を縮め、最大値を94に抑えて100張り付きを避ける設計に変更。 | `src/lib/getHomePriceInsights.ts` | `price_insights` のPC/モバイル未撮影 |
| GD-01 | 実施。first-purchase と editorial の6記事をガイド一覧に追加。 | `src/app/guides/page.tsx` | `guides-(pc|mobile).png` 未撮影 |
| GD-02 | 実施。短い6記事は本文2節目に記事関連の実リンクを配置し、関連記事欄は既存データから表示。 | `src/app/guides/[slug]/page.tsx` | 対象6記事のPC/モバイル未撮影 |
| GD-03 | 実施。ガイド詳細の広告表示・開示文を共通化。first-purchase と compare-guide に同じラベルと開示を追加。 | `src/app/guides/[slug]/page.tsx`, `src/app/guide/first-purchase/page.tsx`, `src/app/compare-guide/page.tsx` | 対象ガイドのPC/モバイル未撮影 |
| GD-04 | 実施。短い6記事の二重眉見出しを解消。 | `src/app/guides/[slug]/page.tsx` | 対象ガイドのPC/モバイル未撮影 |
| GD-05 | 実施。比較表をモバイルでは項目別カード、PCでは表として表示。 | `src/app/guides/FanzaSubscriptionGuideBody.tsx` | `guides_fanza_subscription_guide-(pc|mobile).png` 未撮影 |
| GD-06 | 実施。登録記事を「【手順を解説】」へ統一し、「画像付き」を除去。 | `src/lib/analyzerGuideContent.ts`, `src/app/guides/page.tsx`, `src/app/amateur/guides/page.tsx` | 登録記事と一覧のPC/モバイル未撮影 |
| GD-07 | 実施。first-purchase のFANZA TV案内を1か所に統合。live-chat の重複導入を抑止。registration の重複FAQ節を除外。 | `src/app/guide/first-purchase/page.tsx`, `src/app/guides/[slug]/page.tsx` | 対象ページのPC/モバイル未撮影 |
| GD-08 | 実施。集計期間・件数を提示できないため、セール頻度・初回セール時期の断定を削除し個別確認の説明へ変更。 | `src/lib/analyzerGuideContent.ts` | `guides_fanza_sale_timing-(pc|mobile).png` 未撮影 |
| GD-09 | 実施。URLは維持し、single-vs-subscription を単品と定額の早見表として差別化。リダイレクトなし、サイトマップURL変更なし。 | `src/app/guides/[slug]/page.tsx` | `guides_single_vs_subscription-(pc|mobile).png` 未撮影 |
| PH-01 | 実施。APIプロフィール写真がない場合に専用プレースホルダーを出す。名前・プロフィール情報・作品数表示は維持。対象：AIKA。 | `src/app/actress/page.tsx`, `src/components/catalog/ActressDetailPage.tsx` | AIKAプロフィールと女優一覧のPC/モバイル未撮影 |
| IN-01 | 実施。通常/素人の独立ナビを除去し、`/amateur` は統合トップ `/` へリダイレクト。TOPの棚間重複を抑制。`/amateur/<content_id>` 詳細ルートは保持。詳細検索の条件ルールは変更なし。 | `src/components/layout/Header.tsx`, `src/components/catalog/WorkCategorySwitch.tsx`, `src/components/home/HomeWorkCatalog.tsx`, `src/app/page.tsx`, `src/app/amateur/page.tsx`, `src/app/amateur/[contentId]/page.tsx`, `src/lib/seoSitemap.ts` | TOP・素人作品詳細のPC/モバイル未撮影 |
| WD-01 | 実施。メーカー棚は対象8作品・観測6回未満を除外。女優棚は3作品未満の人を除外し、候補が3名未満なら棚全体を非表示。 | `src/components/home/ManufacturerSaleCycleSection.tsx`, `src/components/home/HomeActressSaleSection.tsx` | `top-(pc|mobile).png` 未撮影 |
| WD-02 | 実施。フィード出演者は先頭5名まで表示し、残数を「ほかN名」と表記。 | `src/app/feed/SwipeFeed.tsx` | `feed-(pc|mobile).png` 未撮影 |
| WD-03 | 実施。TOPの通常作品棚と素人作品棚を優先順で重複排除。 | `src/app/page.tsx`, `src/components/home/HomeWorkCatalog.tsx` | `top-(pc|mobile).png` 未撮影 |
| OT-01 | 実施。河北彩花/河北彩伽のカード表示を「河北彩花（河北彩伽）」へ統一。リンク先は元データ名を維持。 | `src/components/catalog/FanzaStyleWorkCard.tsx` | 女優カードのPC/モバイル未撮影 |
| OT-02 | 実施。aboutページの見出し絵文字を除去。 | `src/app/about/page.tsx` | `about-(pc|mobile).png` 未撮影 |
| MF-01 | 実施。収録件数0はプラン表を隠し、注記1行へ置換。件数がある表示は維持。 | `src/app/myfans/creators/[id]/page.tsx` | `myfans`・クリエイター詳細のPC/モバイル未撮影 |
| SM-01 | 実施。指定のsitemap-fix作業ツリーから `src/lib/seoSitemap.ts` を取り込み、実在する作品ID帯・女優/素人作品子マップだけを列挙する実装を反映。IN-01で `/amateur` を静的エントリから除去。実HTTPでの子マップ件数・全件200・URL入り検証は撮影サーバー判断待ちのため未実施。 | `src/lib/seoSitemap.ts` | サイトマップ検証結果は `verify/capture-results.json` に出力予定、未作成 |

## 検証

- `npx tsc --noEmit`：成功。
- `next build --webpack`：成功。143ページを生成。
- `git -c core.whitespace=cr-at-eol diff --check`：成功。
- PC 1440px＋モバイル390pxのキャプチャ、購入URLの `af_id=koichi1928-026` 標本確認、サイトマップ子マップ全件HTTP検査：未実施（`localhost:3000` の別チェックアウトPID 1324の扱いについて返答待ち）。

## サイトマップへの影響の有無と、その手当て

- IN-01：`/amateur` は `/` へ統合するため静的サイトマップから除外。`/amateur/<content_id>` は従来どおり作品詳細URLとして残す。
- GD-09：記事URLを維持したため変更なし。
- SM-01：子マップを疎なID帯から実在するシャードだけ列挙する修正を取り込んだ。ソース実装の反映とビルドは完了。実際のインデックス列挙数、子マップ全件HTTP 200、各子マップのURL有無は未検証。

## 検証継続（2026-12-26）

- 作業ツリー：`F:\HakkutsuLAB\worktrees\fullfix-20261226`。ビルド成果物がなかったため `next build --webpack` を実行し、成功（143ページ生成）。本番モードの `next start -p 3100` で検証した。PID 1324およびポート3000には触れていない。
- 撮影ブラウザーは最初のページ移動前に `GET` 以外をabortする設定。DB書き込みを行う操作はしていない。
- PC 1440px／モバイル390pxの画像64枚を `verify/screenshots/` に保存。各stemの `-pc.png`／`-mobile.png`：`top`, `guides`, `guides_fanza_live_chat`, `guides_fanza_sale_timing`, `guides_fanza_registration`, `guides_fanza_subscription_guide`, `guides_fanza_vr_guide`, `guides_fanza_beginner`, `guides_choosing_works`, `guides_sale_buying_guide`, `guides_ranking_guide`, `guides_single_vs_subscription`, `guides_viewing_formats`, `guide_first_purchase`, `compare_guide`, `actress`, `actress_AIKA`, `genre`, `price_insights`, `discovery`, `sale`, `sale_value_100yen_2026_first_wave`, `sale_value_year_end_2026`, `feed`, `about`, `amateur`, `amateur_actress`, `amateur_genre`, `amateur_maker`, `amateur_nekr001`, `myfans`, `myfans_creator_airi_yanooo`。
- 画面キャプチャ対象のHTTP応答は200。`/sale/value/100yen-2026-first-wave` は掲載期間が2026-11-27〜2026-11-29 23:59の終了済みページであることを画面で確認。`/guides/fanza-subscription-guide` のモバイル画像では比較内容が項目別カードに収まり、横幅のはみ出しは見られなかった。
- **GD-01件数照合：12カード／期待14カード。** `first-purchase` と監査で未掲載だった7本（`fanza-beginner`, `choosing-works`, `sale-buying-guide`, `ranking-guide`, `single-vs-subscription`, `viewing-formats` を含む6記事と、first-purchase）は一覧に存在する。一方、実カード総数は14に届かない。残る2本の対象記事名・URLをこの指示と既存コードから特定できないため、内容を推測して追加していない。GD-01の件数条件は未達として残す。
- **IN-01素人索引：** `/amateur/actress`、`/amateur/genre`、`/amateur/maker` はそれぞれHTTP 200で同一URLのまま表示され、リダイレクトなし。`/amateur` はHTTP 200で `/` に遷移。保持対象の作品詳細 `/amateur/nekr001` はPC・モバイルともHTTP 200。
- **af_id標本：** TOP、女優AIKA詳細、価格インサイト、セール、ガイド内購入リンク、素人作品詳細など取得できた購入リンクの `af_id` はすべて `koichi1928-026`。別値は検出しなかった。
- **SM-01サイトマップHTTP検証：** `/sitemap.xml` HTTP 200、子マップ列挙149件、子マップHTTP失敗0件、URLエントリなし0件。各子URLはローカルの3100へマップして検証した。詳細は `verify/capture-results.json`。
- **MyFans制約：** 通常のDB連動 `/myfans` はPC・モバイルともSupabase記録取得時にHTTP 500となった。ローカルQAプレビューを有効にして `/myfans?__localPreview=1` と `/myfans/creators/airi_yanooo?__localPreview=1` をPC・モバイルで追加撮影し、4件ともHTTP 200。これらはDB連動表示の実測ではない。
- 検証で見つけたアプリ本体の欠陥に対する最小修正：なし。検証用キャプチャスクリプトのみを追加・調整。GD-01の12/14件差と、通常MyFansのSupabase取得失敗は修正していない。
- push：0回。デプロイ：0回。

## 残件解消（2026-12-26）

### GD-01：ガイド一覧のカード数
- `/guides` に `/compare-guide` のカードを追加。PC 1440px・モバイル390pxの両方でHTTP 200を確認し、DOM上のカードを数えて各13件、href一覧にも `/compare-guide` が含まれることを確認。
- キャプチャ：`verify/screenshots/guides-pc.png`、`verify/screenshots/guides-mobile.png`。

### /myfans：ローカル500の原因と対処
- 通常モードの `/myfans` で再現したサーバーログは `myfans作品記録を読み込めません: TypeError: fetch failed`。環境変数のURL・Service Roleキーは設定済みで、同じ認証情報による基本REST GETと通常の作品記録クエリは成功したため、環境未設定ではない。
- 切り分けでは、セール掲載用にアフィリエイトリンク500件のIDを1回の `.in("external_work_key", postIds)` に渡したクエリだけが `fetch failed`。IDを50件ずつ10回に分ける同一読み取りは全て成功し、各バッチ649〜796行を返した。観測上の原因はこの大きな一括クエリ。Node fetchの例外詳細は `fetch failed` までで、下位の通信エラーコードは取得できていないため、URL長制限などの機序までは断定しない。
- `src/lib/myfansPublic.ts` を50件単位の読み取りに変更。通常のDB連動表示で `/myfans` と `/myfans/creators/airi_yanooo` がPC・モバイルともHTTP 200となり、プレビュークエリなしで撮影。
- 掲載対象19クリエイターの現在のDB記録を数えた結果、収録作品記録0件のクリエイターはいなかった。よって詳細キャプチャは `airi_yanooo`。MF-01の0件判定を保持できるよう `planIncludedCount` は0を有効値として扱う修正を加えたが、0件注記そのものの実データ表示は確認対象が存在せず未確認。
- キャプチャ：`verify/screenshots/myfans-pc.png`、`verify/screenshots/myfans-mobile.png`、`verify/screenshots/myfans_creator_airi_yanooo-pc.png`、`verify/screenshots/myfans_creator_airi_yanooo-mobile.png`。結果記録：`verify/fullfix-remaining-results.json`。

### 実行記録
- `npm.cmd run build` 成功。
- push 0回・デプロイ 0回。
