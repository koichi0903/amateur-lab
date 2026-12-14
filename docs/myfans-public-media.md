# myfans紹介ページの素材投入

素材はリポジトリやVercelへ置かず、`F:\HakkutsuLAB\myfans-v1-assets\<creator ID>\` からSupabase Storageへ登録します。ver.1の対象フォルダはアラン（`27`）とまいちゃん（`198`）です。

対応形式はJPEG、PNG、WebP、AVIF、MP4。1ファイル50MBまでです。ファイル名と拡張子はオブジェクトのメタデータに記録し、ページはStorageの公開URLとメタデータを読んで表示します。対象外のID、形式、容量の素材は掲載しません。

```powershell
# まず対象数だけ確認（変更なし）
npm.cmd run myfans:media:dry-run

# 入力フォルダとSupabase Storageを同期して掲載
npm.cmd run myfans:media:sync

# 許諾終了などで対象creatorの素材をすべて下げる
node scripts/myfans-public-media-ingest.mjs --deactivate-creator=27

# 一人だけ同期し、他のクリエイターの素材には触れない
node scripts/myfans-public-media-ingest.mjs --creator-id=434 --apply
```

同期は重複しないキーで実行します。入力フォルダから削除された素材は、次の`myfans:media:sync`でStorageからも削除されます。表示からすぐ下げる必要がある場合は`--deactivate-creator`を実行します。素材を投入した後は、/myfans と対応する個別ページを開いて表示を確認してください。
