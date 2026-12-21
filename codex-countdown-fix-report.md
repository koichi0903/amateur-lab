# 作品ページの終了カウントダウン修正レポート

作業日: 2026-12-21
対象: `/works/471273`
ブランチ: `codex/hp-receiver-20261221`

## 原因

作品詳細の取得列 `WORK_DETAIL_COLUMNS` には `sale_end_at` が含まれており、`WorkDetailHero` に `work` として渡されていました。データ取得漏れではありません。

表示箇所が価格履歴カードの中にあり、さらに `selectedPriceSummary.latest.isSale && work.sale_end_at` の両方を条件にしていました。`selectedPriceSummary.latest.isSale` は現在の作品行ではなく、選択中の価格履歴系列の最新行から計算されます。そのため、作品行がセール中でも価格履歴側の選択系列・最新記録がセール扱いでなければ、終了日時が存在してもカウントダウンが描画されません。

## 修正

- カウントダウンを価格・購入CTAの近くへ移動しました。
- 表示条件を、詳細ページが選んだ現在表示価格に割引があり、作品行に `sale_end_at` があることに変更しました。
- `/feed` と同じ `SaleCountdown` を再利用しています。日時の解析と残り日数・時間の計算も共通です。

## 検証

- `npm.cmd run build`: 成功。webpack compile 11.1分、Next.js TypeScript工程を含む。
- `npx.cmd tsc --noEmit`: 成功。
- ローカルのビルド済みアプリを `127.0.0.1:3122` で起動し、ローカルPostgRESTスタブからID `471273`、80%OFF、将来の `sale_end_at` を返して描画確認。
- hydration後に「終了まで 1日16時間」を検出し、[検証キャプチャ](verify/work-471273-countdown.png)を保存。

## 確認範囲と注意

この検証はローカルの合成データを使っており、本番DBのID `471273` を読み直したものではありません。コード上の原因と修正後のUI描画は確認しましたが、本番値での再確認は未実施です。

`SaleCountdown` は既存どおりクライアント側の `useEffect` で残り時間を設定します。そのため、JavaScript実行前の初期HTMLには「終了まで」は含まれず、hydration後の表示で確認しています。

本番へのpush・デプロイは行っていません。
