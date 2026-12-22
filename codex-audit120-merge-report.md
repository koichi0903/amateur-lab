# 監査直し main 取り込み・残件修正レポート（2026-12-22）

## 結論

- `origin/main`（取り込み時点 `39cd436b`）をブランチ `codex/hp-receiver-20261221` に `--no-ff` でマージし、merge commit `f79e06f7` を作成した。
- 追加修正を6ファイルに行い、型チェックと本番ビルドは成功した。
- 指定6ページのPC 1440px／モバイル390pxキャプチャ計12枚を `verify/audit120-merge/` に保存した。各ページのHTTP応答は200、DOM本文の「未確認」件数はすべて0。
- push・本番デプロイは行っていない（デプロイ回数 0回）。

## 作業1：マージ結果

- 作業前のHEADは `a40748cf`、ブランチは `codex/hp-receiver-20261221`。`git fetch origin` 後に `origin/main` を `git merge --no-ff origin/main` で取り込んだ。
- Gitの自動マージで競合は発生しなかった。したがって競合解消操作はなし。myfans側のmain変更と監査直し側の発掘LAB変更は双方そのまま保持された。
- main側から入ったファイルは以下の12件。
  - myfans: `src/app/myfans/ChristmasSaleShelf.test.tsx`, `src/app/myfans/ChristmasSaleShelf.tsx`, `src/app/myfans/creators/[id]/page.tsx`, `src/app/myfans/myfans.module.css`, `src/app/myfans/page.tsx`, `src/lib/myfansKnownPlanTiers.ts`, `src/lib/myfansLocalPreview.ts`, `src/lib/myfansPublic.test.ts`, `src/lib/myfansPublic.ts`
  - その他: `scripts/capture-myfans-receiver-fixes.mjs`, `src/app/local-preview/yano-hero/route.ts`, `src/components/layout/Footer.tsx`
- merge commitの親は監査直し `a40748cf` と `origin/main`先端 `39cd436b`。

### 作業1-3：指定機能の実測確認

- `src/app/sale/value/[slug]/page.tsx` に文言「記録最安値に近い作品から表示します」がある。
- 女優ページは `ActressDetailPage` から `priceInsightsByWorkId` を `IntegratedActressWorksSection` に渡し、作品カードに個別insightを渡す。作品ページは `relatedInsightsByWorkId` を作り、`RelatedWorks` に渡す。
- カード画像は `FanzaStyleWorkCard`／`FanzaAmateurTopCard` 等で `object-cover`。監査直しの `MiniPriceHistoryChart` 修正も残っており、価格履歴の点・窓・最安・現在価格を使った描画と、履歴シグナルに応じたチャート／要約表示がある。

## 作業2：追加修正

- `src/components/catalog/FanzaStyleWorkCard.tsx`: 記録日を整形できたときだけ行を描画。
- `src/components/catalog/FanzaAmateurTopCard.tsx`: 記録日時がない場合は日付をnullとし、行を描画しない。
- `src/components/deals/DealWorkCard.tsx`: 固定文言「価格記録日：未確認」の行を削除。
- `src/components/catalog/ActressDetailPage.tsx`: 履歴日がない場合は日付部分を省略し、価格と最安情報は維持。
- `src/app/components/WorkDetailHero.tsx`: 記録日がない場合は価格欄と作品要約から日付行を省略。
- `src/app/components/FanzaTvTrialAffiliateCta.tsx`: 丸投げ文を、初回登録条件付きの14日無料体験、対象外となる場合、自動更新と継続時の月額発生、対象作品に関する説明へ置換。14日と条件の記述は既存の `FanzaSubscriptionGuideBody` の説明に合わせ、全員が対象とは断定していない。

日付なし時に「未確認」を描画しないコード経路を確認した。特にinsightsが空なら、`FanzaStyleWorkCard` の `latestPriceRecordAt` はnull、`priceRecordDate` もnullになり、価格記録日行が描画されない。実データまたはローカルfixtureが空になる場合も同じ条件分岐となる。

## 検証

- `npx.cmd tsc --noEmit`: 成功（終了コード0）。
- `NEXT_DIST_DIR=.next-audit120-build npx.cmd next build --webpack`: 成功（終了コード0、Next.js 16.2.9）。ビルドログにSentry import deprecation warningとデータ取得timeoutの警告はあったが、ビルド自体は完了した。
- ビルド／devが自動追加した `tsconfig.json` のNext生成型パスは元に戻した。
- ローカルビルドを3122番ポートで起動し、取得後に停止。既存の3000番ポートプロセスには触れていない。
- 6ページ×2幅すべてHTTP 200。「未確認」件数は各DOM本文0件。実測一覧は `verify/audit120-merge/capture-results.json`。
- このローカル環境ではTOP等の一部データ取得がtimeoutし、空データ用の表示経路になった。したがってキャプチャはその時点のローカル表示の実測であり、データが揃った場合の本番表示を示すものではない。空insightsで日付行を省く条件分岐もコードで確認した。
- キャプチャ: `verify/audit120-merge/` に `top`, `sale-year-end-2026`, `amateur`, `actress-tenma-yui`, `work-471273`, `feed` の各PC／mobile PNG、計12枚。
- デプロイ回数: 0回。pushも未実施。

## 作業ツリー

- 追加修正、キャプチャ、検証スクリプトは未コミット。
- 作業開始時から存在した未追跡 `audit-caps/` は変更していない。
