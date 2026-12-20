# catalog.xml 修正 v3 レポート

## 結論

catalog XML の生成経路から女優×メーカー hub の列挙を外し、統合女優名の全件走査を名前 RPC に置き換えた。名前 RPC は `text[]` を返すため、REST の行数上限で切れずに全件を取得できる。

## 実装

- `supabase/migrations/20261220130000_add_integrated_actress_names_rpc.sql`
  - `get_integrated_actress_names()` を追加。confirmed かつ `standard_actress_name IS NOT NULL` の DISTINCT 名をソート済み `text[]` で返す。
  - 実測で `SETOF text` は REST から 1,000 件で切れたため、全件を一値で返す配列型にした。
- `src/lib/catalog/integratedActresses.ts`
  - 既存 `unstable_cache` とキー `integrated-actress-standard-names-v1` を維持。
  - RPC を先に呼び、`PGRST202` の場合だけ従来の 1,000 件ページ走査にフォールバック。他の RPC エラーは throw。
- `src/lib/seoSitemap.ts`
  - `getCatalogSitemapEntries()` から女優×メーカー hub の取得と追加を除去。hub 実装自体は変更なし。
  - XML キャッシュキーを `seo-sitemap-rendered-xml-v9` に更新。

## DB 適用と REST 実測

- 適用ファイル: `C:\Users\DELL\AppData\Local\HakkutsuLAB\sql-waves\20261220130000_add_integrated_actress_names_rpc.sql`
- 実行経路: `supabase-readonly-runner\apply-migration.js`
- 適用 runner 出力: `{"applied":"20261220130000_add_integrated_actress_names_rpc.sql"}`
- 適用後 REST RPC 実測: **8,343 件、399 ms**。返却値の要素型は string。
- `SETOF text` の試行は 1,000 件、217 ms であり、全件取得にならなかった。`text[]` へ変更し再適用した後の実測を上記に記録。

## catalog 生成に残る呼び出し

1. `getEntityIndexSummaries(kind)` — 既存 RPC (`get_entity_index_summaries_by_kind`、未適用時は既存 RPC にフォールバック) を利用し、`unstable_cache` でキャッシュ。
2. `getFanzaAmateurTaxonomy(kind)` — 事前計算テーブル `fanza_amateur_taxonomy` の読み取りを `unstable_cache` でキャッシュ。
3. `getIntegratedActressStandardNames()` — 新設の `get_integrated_actress_names` RPC を `unstable_cache` でキャッシュ。

この経路から `getActressMakerHubSitemapEntries()` の呼び出しは除去済み。したがって catalog 生成の残部品は、キャッシュ付き RPC、事前計算テーブル、名前 RPC のみ。

## 検証

- `npm run build`: 成功。
- `npx tsc --noEmit`: 成功。
- `test:*`: package.json にある 15 スクリプトすべて成功。
- 作業ツリーの `node_modules` は別 checkout への Junction で Next.js 内部ファイルが欠けていたため、共有先を変更せず、HEAD の隔離コピーに変更を反映して `npm ci` 後に検証した。
- `git diff --check`: 成功。

## コミット

- migration: `59433ea` (`Add integrated actress names RPC`)
- コード: `abe0c44` (`Lighten catalog sitemap generation`)

## 変更ファイル

- `supabase/migrations/20261220130000_add_integrated_actress_names_rpc.sql`
- `src/lib/catalog/integratedActresses.ts`
- `src/lib/seoSitemap.ts`
- `codex-catalog-fix-v3-report.md`

## 配布

- push: なし
- デプロイ回数: 0
