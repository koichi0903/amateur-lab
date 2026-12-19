# myfans再監査 fix2 実施レポート

実施日：2026-12-20 | 正本チェックアウト：`F:\HakkutsuLAB\workspace\Users\DELL\projects\amateur-lab` | ブランチ：`codex/actress-grid-landing-20261216`
修正コミット：`5c00b3d1802933b3d78277f3985e43ed88d9ed56`

## 判定

価格表示経路とポスター表示を修正し、隔離distでビルド、対象テスト、390px描画キャプチャを完了した。DB書き込み・migration適用・本番デプロイは行っていない。

ただし、プラン価格の日次スナップショットには「/月」と表示された金額はあるものの、一括期間・一括総額の構造化値はない。過去のデータには月額価格と一括月換算額の組があるため、一括換算の可能性は残る。根拠がそろわない一括総額を画面で計算・断定しない処理にしている。このケースの注記と一括総額は、今回の公開データだけでは完全復旧できていない。

## 作業1：TOPヒーローポスター

- 元動画：`F:\HakkutsuLAB\myfans-v1-assets\194\x-2128435549103100025-site.mp4`
- `ffmpeg -ss 0.5` で0.5秒フレームを抽出し、`public/myfans-posters/msr_466-representative.jpg` を同じパスで差し替えた。動画本体は変更していない。
- 初回描画で、`topHeroVideo` の `object-fit: cover` がポートレートの顔を切っていることを確認。該当posterの表示だけ `contain` に修正した。
- 最終390pxキャプチャでは、TOPヒーロー内に顔・笑顔が見える。poster URLは `/myfans-posters/msr_466-representative.jpg`。

## 作業2：価格データ経路と表示

### 出所

- 読み取り専用のSupabase確認で、実データの出所を `myfans_creator_daily_snapshots.plan_composition` と特定した。`myfans_public_*` の作品スナップショットにはプラン価格列がないが、プロフィール日次記録には `plans[].displayed_price` がある。
- 2026-12-19記録の例：creator 198（まいちゃん）`¥3,588 ~ / 月`、creator 27（アラン）`¥2,988 ~ / 月`、creator 429（やのあいり）`¥980 ~ / 月`。画面はこの記録値を整形して表示し、同じ日付を併記する。
- 旧い別形式の保存値も確認した。creator 27の2026-12-16 `plan_composition` には `monthly_price=4980`、`bundle_monthly_price=2988`、`bundle_discount_percent=40` があるが、一括期間・総額のキーはない。creator 198には2026-12-09の `plan_price_band=5,980円〜` があり、2026-12-19の表示額との差の説明に必要な期間・一括総額は保存されていない。
- 2026-12-20の[アラン公式プロフィール](https://myfans.jp/alain)には「おすすめのプラン料金：¥4,980」とプランカード「¥2,988 ~/ 月」、[まいちゃん公式プロフィール](https://myfans.jp/hentaicouplejp)には「おすすめのプラン料金：¥5,980」が表示された。これは日次スナップショットと同じ値ではなく、アランの旧保存値とも異なる記録形式が混在する。表示変更日と一括オプションの総額は今回の取得記録からは確認できない。

### 実装

- `src/lib/myfansPlanPrice.ts` を追加し、最新プロフィール記録の有料プラン表示を取得する共通関数を実装した。価格記録が無い場合は `null` を返し、価格欄を描画しない。
- 個別ページでは価格をヒーローに一度だけ置いた。`PLAN & COST` に価格を重ねていない。ヒーローには価格記録日を併記する。
- TOPのPICK UPカードも共通関数から価格を読み、記録日を併記する。
- `bundle_total_price`、`bundle_months`、`bundle_monthly_price` が揃う場合は一括総額と月換算を一緒に出す分岐とテストを追加した。現行の公開スナップショットには期間・総額がないため、現在の「/月」表示を一括換算と断定する注記や総額は出していない。よって、12ヶ月一括の可能性がある価格の注記・総額は未達として残す。
- 既存のテーブル・カラムで読めるためDB変更は不要。SQLファイルは作成しておらず、migrationも適用していない。

## 作業3：描画キャプチャ

- 隔離dist：`.next-myfans-reaudit-fix2-proof-20261220`
- キャプチャ幅：390px、viewport：390×844
- 3100番で隔離buildを起動して4経路を撮影し、自分で画像を開いて確認後に撮影サーバーを停止した。撮影中もlocalhost:3000のPID `1324` はそのまま稼働していた。
- 最終確認：全経路HTTP 200。個別ページのヒーロー価格はまいちゃん・アラン・やのあいり各1回。PICK UPにはアラン・まいちゃん・msr_466の記録価格がある。TOPヒーローでは差し替えた顔フレームが表示されている。

保存先 `reaudit-fix2-shots/`：

- `myfans-viewport.png`
- `myfans-full.png`
- `hentaicouplejp-viewport.png`
- `hentaicouplejp-full.png`
- `alain-viewport.png`
- `alain-full.png`
- `airi_yanooo-viewport.png`

## 検証

- `node --experimental-strip-types --import ./scripts/register-native-ts-tests.mjs --test src/lib/myfansPlanPrice.test.ts src/lib/myfansPublic.test.ts`：4件成功。
- `npx.cmd tsc --noEmit`：成功。
- 隔離build：`NEXT_DIST_DIR=.next-myfans-reaudit-fix2-proof-20261220 npm.cmd run build`：成功。全142ページ生成。
- build時にNext.jsが `tsconfig.json` へ隔離distの型パスを自動追加したため、その2行だけ戻した。既存の未コミット差分は保持している。
- 生成ログにFANZAトップの一時的な `home load failed` が1件あった。MyFansの対象4ページは起動後にHTTP 200で表示・撮影できた。
- デプロイ回数：0。DB書き込み・migration適用：0。
- 修正コミット：`5c00b3d1802933b3d78277f3985e43ed88d9ed56` (`Restore recorded MyFans plan prices and poster frame`)。

## 残件

一括換算額と月額通常価格が同じ公開記録に揃わず、アランの保存値でも期間・総額が不足している。12ヶ月一括を画面に出す場合は、公式画面から期間・支払総額を取得して日次記録へ加える必要がある。その値がそろうまでは、記録のない総額を推定表示しない。
