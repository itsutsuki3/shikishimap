# てとらさんぽ帖

敷嶋てとらさんの動画に登場した場所を、動画や散歩の記録からたどるファンメイドの地図です。HTML・CSS・JavaScriptだけで動く静的サイトで、Cloudflare Workers の Static Assets として公開します。

## Cloudflare Workers で公開する

1. GitHub に `shikishimap` リポジトリを作り、このプロジェクトを `main` ブランチに登録します。
2. Cloudflare の **Workers & Pages → Create application → GitHub** から `shikishimap` を接続します。
3. Worker 名は `shikishimap`、Production branch は `main` にします。Build command は空欄、Deploy command は `npx wrangler deploy` を使います。
4. 初回の保存・デプロイが終わると `https://shikishimap.<アカウント名>.workers.dev` で公開されます。以後 `main` への push を自動でデプロイします。

Workers Builds は必要な API token を Cloudflare 側で自動作成できます。Worker 名は `wrangler.jsonc` の `name` と一致させてください。

## データを追加する

`data/data.js` の `videos` に動画を、`places` に場所を追加します。場所の `videoIds` に関連する動画IDを設定してください。秒数が確認できた場所には `videoTimeSec` を追加します。時間を確認できない場合は推測せず省略すると、動画の通常リンクを表示します。

動画・場所の対応は本人の公開動画や投稿で確かめ、確認元のリンクを動画レコードの `referenceUrl` に残します。施設住所からの位置は、現地の入口まで正確に確認できていない地点があります。公開情報に合わせて今後見直してください。営業日や営業時間は変わることがあるため、お出かけ前に各施設の最新情報をご確認ください。

## 開発・地図

`npm install` のあと `npm run dev` でローカルプレビューを起動できます。現在地から探す機能には HTTPS が必要です。地図は MapLibre GL JS と OpenFreeMap を使い、API キーなしで表示します。地図の文字を隠してピンを見やすくし、地図上には OpenFreeMap・OpenMapTiles・OpenStreetMap の著作権表示を残しています。

サムネイルはYouTubeの公開サムネイルURLから読み込みます。本人・所属先とは関係のない非公式のファンプロジェクトです。
