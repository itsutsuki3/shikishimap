# てとらさんぽ帖

敷嶋てとらさんの動画に登場した場所を、動画や散歩の記録からたどるファンメイドの地図です。HTML・CSS・JavaScriptだけで動く静的サイトで、Cloudflare Workers の Static Assets として公開します。

## Cloudflare Workers で公開する

1. GitHub に `shikishimap` リポジトリを作り、このプロジェクトを `main` ブランチに登録します。
2. Cloudflare の **Workers & Pages → Create application → GitHub** から `shikishimap` を接続します。
3. Worker 名は `shikishimap`、Production branch は `main` にします。Build command は空欄、Deploy command は `npx wrangler deploy` を使います。
4. 初回の保存・デプロイが終わると `https://shikishimap.<アカウント名>.workers.dev` で公開されます。以後 `main` への push を自動でデプロイします。

Workers Builds は必要な API token を Cloudflare 側で自動作成できます。Worker 名は `wrangler.jsonc` の `name` と一致させてください。

## CSVで場所を更新する

場所と動画は `data/places.csv` だけで管理します。データベースは使いません。GitHubでこのCSVを編集・置き換えて `main` に保存すると、Cloudflare Workers が自動で再公開します。サイトの「この地図について」からCSVの編集画面を開けます。

CSVは**場所と動画の組み合わせごとに1行**です。同じ場所が別の動画にも登場する場合は、場所の情報をもう一度書き、動画の列だけ変えて行を追加します。場所のピンは自動でまとめて表示します。Excelで編集する場合はCSV UTF-8形式を選んでください。

必須列は次の5つです。

| 列名 | 入力例 | 説明 |
| --- | --- | --- |
| 場所名 | 喫茶店の名前 | 地図や一覧に表示する名前 |
| 緯度 | 35.695646 | 地図上の緯度。小数で入力 |
| 経度 | 139.755077 | 地図上の経度。小数で入力 |
| 動画名 | 散歩動画のタイトル | 動画一覧に表示する名前 |
| 動画URL | https://www.youtube.com/watch?v=... | YouTube URLはサムネイルを自動取得 |

住所、エリア、カテゴリ、紹介文、検索タグ、動画内の時間、動画カテゴリ、公開日、動画時間、動画エリア、動画概要、参考URL、参考ラベル、X投稿URL、サムネイルURLは任意です。タグが複数ある場合は `|` で区切ります。動画内の時間は `1:23`、`12:34`、`1:02:34` または秒数で入力し、未確認なら空欄にします。時間を確認できない場合は推測せず省略すると、動画の通常リンクを表示します。

テンプレートは [`data/places-template.csv`](data/places-template.csv) にあります。動画・場所の対応は公開動画や投稿で確かめ、確認元のリンクを参考URLに残してください。位置は公開情報に合わせて今後見直し、営業時間などはお出かけ前に施設の最新情報をご確認ください。

## 開発・地図

`npm install` のあと `npm run dev` でローカルプレビューを起動できます。現在地から探す機能には HTTPS が必要です。地図は MapLibre GL JS と OpenFreeMap の `bright` スタイルを使い、manholemapと同じくAPIキーなしで表示します。地名や道路名も表示します。

サムネイルはYouTubeの公開サムネイルURLから読み込みます。本人・所属先とは関係のない非公式のファンプロジェクトです。

