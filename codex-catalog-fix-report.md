# catalog.xml ハング修正レポート

## 結論

カタログ lastmod 集計を Postgres RPC `get_catalog_entity_lastmod()` に移し、`seoSitemap.ts` は RPC を優先するよう変更しました。RPC 未適用時または返却形式が不正な場合は既存走査へ戻り、素人作品の走査列は `raw_item` から `iteminfo` に絞っています。

## 事前確認

- 開始時 HEAD: `e556b132527b655525468087117d59433aa6f457`。開始時 `git status --short --branch` は `## HEAD (no branch)` のみで、変更なし。
- `fanza_amateur_works.iteminfo` の最新5件（`hdsn102`, `hhl165`, `smub108`, `mrs0111`, `snp014`）を read-only SQL runner で照合。
- 5件すべてで `iteminfo` は object、`genre` と `maker` は array、`iteminfo = raw_item->'iteminfo'` は true。

## マイグレーション

- ファイル: `supabase/migrations/20261220120000_add_catalog_entity_lastmod_rpc.sql`
- 適用用コピー: `C:\Users\DELL\AppData\Local\HakkutsuLAB\sql-waves\20261220120000_add_catalog_entity_lastmod_rpc.sql`
- `apply-migration.js` の適用結果: `{"applied":"20261220120000_add_catalog_entity_lastmod_rpc.sql"}`
- RPC 実測は Supabase REST 経由で1回実行。所要 `6912 ms`、JSON 応答 `3,873,103 bytes`。
- キー数: actress `60,955`; genre `282`; maker `619`; series `10,189`; amateurGenre `232`; amateurMaker `657`。
- `波多野結衣` が actress に存在し、値 `2026-12-20T02:24:02.236+00:00` は `Date.parse` 可能。
- マイグレーションファイルと適用用コピーの SHA-256 は一致（`CE2CB2A41B17082AD1C3F60726D6FC7869D595373617B873E72416EFAF855B84`）。

## 検証

- `npm run build`: 成功。ビルド中にホーム用データ取得2件が timeout した旨の警告がありましたが、最適化ビルドと143ページ生成は完了。
- `npx tsc --noEmit`: 成功。
- package.json に登録された `test:*` スクリプト15件: 15件成功、失敗0件。
- `git diff --check`: 成功。

## コミットと範囲

- マイグレーション: `2f234c4e87517b8d31436e49e4c01e02388dcbc6`
- TS 実装: `202aa065ba19523cf715996dbe1242f44f9cf004`
- 変更ファイル: `supabase/migrations/20261220120000_add_catalog_entity_lastmod_rpc.sql`, `src/lib/seoSitemap.ts`, `codex-catalog-fix-report.md`
- デプロイ回数: 0
- push: なし
