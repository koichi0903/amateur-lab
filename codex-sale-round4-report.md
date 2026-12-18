# 年末セール第4弾切替レポート（2026-12-18）

## 結論

`year-end-2026` を第4弾（50% OFF、2026年12月18日 10:00〜12月21日 9:59 JST）へ切り替えました。DBの `sale_end_at` 完全一致ではなく、開催期間の範囲で対象を選ぶよう変更しました。

## 確認した根拠

- 依頼時に提示されたDMM ItemList APIの2026年12月18日 14時台JSTの確認結果：現行DBの50% OFF対象から `roe00264`、`mfyd00037`、`sone00564` を確認し、いずれもキャンペーン名 `50％OFFキャンペーン`、`date_begin=2026-12-18 10:10:00`、`date_end=2026-12-21 09:59:59`。
- API標本3件と現在のDBの割引50%集団が第4弾の対象であることは、依頼者提供のレーン確認結果に基づきます。公式キャンペーンWebページは再取得していません。
- 表示期間は依頼者提示の2026年12月16日確認済みプレスリリースに基づき、2026年12月18日 10:00〜2026年12月21日 9:59 JSTとしました。DBの保存時刻を表示期間の根拠にはしていません。

## 選定条件と件数

- 旧条件は `sale_end_at = saleEndAtStored` の完全一致でした。今期の555作品は `sale_end_at=2026-12-20T15:59:00Z` にまとまっており、この値は真の終了時刻と一致しないため、正しい終了時刻を `saleEndAtStored` に置いて完全一致させる方式では対象を取得できません。
- 第4弾のdiscount-rate-wave条件を `is_on_sale=true`、`discount_rate=50`、`sale_end_at > startsAt`、`sale_end_at <= endsAt` に変更しました。`sale_price` 非nullかつ正数、画像あり、アフィリエイトURLあり、価格整合性の既存絞り込みは維持しています。
- 本番Supabaseへの読み取り専用確認（2026-12-18 14:03 JST）：指定期間境界を含むPostgREST countは555件。ページ実装と同じ価格・画像・URL条件で取得した件数は555件、アプリ側の既存価格整合性条件適用後も555件でした。

## 変更ファイル

- `src/lib/saleValueCampaigns.ts`: 第4弾の日付、表示文言、終了時刻の記録値、説明を更新。
- `src/app/sale/value/[slug]/page.tsx`: 期間範囲による選定へ変更し、見出しを第4弾開催中に更新。

## コミット・本番検証

- 変更コミット: `aa39c8dd184c7571d1d9991dcc0844619c87834b`（2026-12-18）。mainへpush済み。
- Production deployment: `dpl_B27QMef2gttGFH2Z5xUuiPRVjQHw`、READY、main commit `aa39c8dd184c7571d1d9991dcc0844619c87834b`。Vercelプロジェクトのlatest deploymentとdeployment alias一覧で、`hakkutsu-lab.com` がこのdeploymentに割り当てられたことを確認しました。追加のCLI deploymentは行っていません。
- 本番ページ `https://hakkutsu-lab.com/sale/value/year-end-2026` を2026-12-18 14:13 JSTにGETし、HTTP 200、応答423,571 bytesを確認。
- 本番HTMLでは「第4弾」18箇所、「第3弾」0箇所。掲載内容欄には `2026年12月18日（第4弾開催中）〜2026年12月21日 9:59（日本時間）`、対象件数は555作品と表示されていました。
- 先頭ページの購入先リンク24件はすべて `af_id=koichi1928-026`。異なるaf_idと `koichi1928-990` は0件。
- 変更コミットに含まれるWIPファイルはありません。レポートの本番確認値を追記したコミットは、ページ実装への変更を含まないレポートのみのコミットとしてmainへpushします。

