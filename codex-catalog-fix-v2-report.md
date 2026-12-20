# catalog.xml 修正 v2 レポート

## 変更

- `src/lib/seoSitemap.ts`
  - `getCatalogSitemapEntries()` から catalog lastmod RPC とフォールバック全件走査を削除。
  - 通常4種、素人 genre/maker、統合女優の各 URL に `lastModified` を付けない。
  - catalog lastmod 専用の `CatalogLastModified`、検証関数、`splitEntityNames` と取得処理を削除。
  - `laterTimestamp` は素人女優 sitemap の処理で使うため残した。
  - rendered XML キャッシュキーを `seo-sitemap-rendered-xml-v8` に更新。
- `src/lib/catalog/integratedActresses.ts`
  - `getIntegratedActressStandardNames()` を `unstable_cache` で包んだ。
  - キー `integrated-actress-standard-names-v1`、revalidate `21600` 秒、tag `integrated-actress`。
  - 公開関数の返却形と呼び出し方法は維持。

## 検証

- 開始時 HEAD: `020fd24bfaebebac314ca59266fe7aa606a95295`。開始時の作業ツリーはクリーン。
- `npm run build`: 成功。Next.js は 143 static pages を生成した。生成中にホーム用 catalog price histories の一時 timeout ログが1件あったが、ビルドは完了した。
- `npx tsc --noEmit`: 成功。
- package.json の `test:*` 15項目: 全件成功、失敗0件。
- `git diff --check`: 成功。

## catalog.xml のローカル生成見込み

catalog の生成経路では、lastmod RPC と lastmod 用の全テーブル走査は呼ばれなくなった。残る呼び出しは、既存のキャッシュ付き `getEntityIndexSummaries()`（既存 RPC 群）、キャッシュ付き `getFanzaAmateurTaxonomy()`、今回キャッシュ化した統合女優名取得、既存キャッシュ付き女優×メーカー hub 取得である。これらは既存のページ用データ経路またはキャッシュ経路を利用しているため、lastmod 計算が引き起こしていた追加負荷・約3.3 MB のキャッシュ対象は除去された。

ただし `/sitemaps/catalog.xml` は動的ルートであり、このローカル build は catalog.xml を実 DB に対して直接生成する試験ではない。したがって本番同等の応答時間や無障害性は未確認である。

## コミット・配布

- コミットハッシュ: `59b449e`（`Remove catalog sitemap lastmod calculation`）。
- デプロイ回数: 0。
- push: なし。
