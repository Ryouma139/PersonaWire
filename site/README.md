# 公開サイト（site/）

読者向けの公開サイト Persona Wire（日本語）。公開中の記事と掲載中の商品を Supabase から読み、Worker がページを組み立てて返す。

`src/` のうち、ページの組み立て・クリックの記録・広告の表示などは、海外向けの `site_adoutor/` と共通。直すと両方のサイトに効く。

| ファイル | 中身 |
|---|---|
| `src/app.ts` | 共通の Worker（`createSite()`）。URL ごとの振り分け、クリックの記録、`/go/` の転送 |
| `src/pages.ts`・`src/html.ts` | 共通のページと部品 |
| `src/data.ts` | 公開用のビューを、このサイトのコード（`SITE_CODE`）で絞り込んで読む |
| `src/text.ts` | 文言の型（`Text`）と、日本語の文言 |
| `src/index.ts` | Persona Wire の入口。`createSite({ text: ja })` |

- ページ: TOP（`/`。編集部まとめと新着の記事 6 件）、記事紹介（`/articles`。公開記事の一覧。`?p=<handle>` でペルソナ、`?m=YYYY-MM` で月ごとに絞る。もとのペルソナ別のページ `/p/<handle>` はここへ転送）、編集部まとめ（`/d/<no>`）、記事（`/a/<no>`）、おすすめ商品（`/products`）、運営者情報（`/about`）、プライバシーポリシー（`/privacy`）、広告について（`/ad`）
- ページの表示（PV）は `/v` に、商品のクリックは `/c` に知らせて数える。メール用のリンクは `/go/<商品ID>?s=email`（記録してから転送。Amazon は使えない）
- Supabase には公開用の鍵（Publishable key）でつなぎ、公開用のビュー（`public_*`）と `record_click`・`record_page_view` だけを使う。Secret key は置かない
- すべての応答にセキュリティヘッダーを付ける（`src/app.ts` の `securityHeaders()`）。ページで動くスクリプトは PV とクリックを数える `CLICK_SCRIPT` と、GA4 を使うときの `GA_SCRIPT`（`src/html.ts`）だけで、CSP にそのハッシュを入れている。ページにスクリプトや外部の読み込みを足すときは、CSP も直す（直さないとブラウザが止める）
- サイト名・キャッチコピー・運営者情報・問い合わせ先は、DB の `sites`（`code = 'persona-wire'`）の行にある。書き換えれば、デプロイし直さずに変わる

## 編集部まとめの画像

- まとめ 1 つに 1 枚。管理画面の「画像のリンク」で入れたもの（「画像ファイルを選ぶ」で、生成した画像などを Storage の `digest-images` にアップロードしてもよい）、空なら取り上げた記事のうち画像のある最初の記事の画像（DB の `public_digests.image_url`）。TOP のまとめのカードと、まとめのページの上に出す
- まとめのページの「取り上げた記事」は、記事ごとに画像つきのカード（記事の画像は収集バッチが元記事の og:image から取る。YouTube はサムネイル）
- 画像は元のサイトのものをそのまま表示する（このサイトには保存しない）。https だけ

## 編集部まとめのブックマークと並び順

- TOP には 5 件まで。ブックマークの多い順、同じ数（0 件どうしも）なら更新（`digests.updated_at`）の新しい順に出す
- ブックマークはログインした読者の機能。読者のログインはまだ無いので、ボタンを押すと、ログインが必要とエラーを出すだけ（`CLICK_SCRIPT`）。ログインを作るときに、`digest_bookmarks` に本人の行だけを読み書きできるポリシーと権限を足す
- DB の 20261227030000_digest_bookmarks.sql を実行するまでは、今までどおり公開の新しい順に出る

## 検索

- ヘッダー（ペルソナの並びの上）の検索欄から `/search?q=` を開く。編集部のひとこと（`editor_comment`）に、キーワードのすべて（スペース区切り、5 語まで）を含む公開記事を新しい順に 50 件まで出す
- キーワードは DB の `site_searches` に記録する（`record_search`）。数え方は PV と同じで、同じ人・同じキーワードは 1 日 1 回、ロボットと `/no-count` を開いたブラウザは記録しない。見つかった件数も残すので、0 件のキーワードから読者が探している話題がわかる。集計は `search_keyword_counts`
- 検索ページの右に「よく検索されている言葉」（DB の `public_search_keywords`。直近 30 日、記事が見つかり 2 人以上が検索した言葉だけ）と「最近の検索」（このブラウザの localStorage だけに 10 件。`CLICK_SCRIPT` が表示する。サーバーには送らない）を出す
- 検索結果のページは `noindex`・`no-store`。`robots.txt` でも `/search` を除く。PV には数えない

## クリックの数え方

- 同じ人・同じ商品のクリックは、1 日（日本時間）に 1 回だけ数える。人の見分けは、IP アドレス・ブラウザの種類・日付・合言葉から作るハッシュ（`src/app.ts` の `visitorOf()`）。元の IP アドレスには戻せず、日が変わると別の値になる
- 数えないもの: ロボット（User-Agent で判断）、`/go/` への HEAD（リンクの下見）、`/no-count` を開いたブラウザ（運営者の確認用。`/no-count?off` で元に戻す。サイトごとに必要）
- DB の `record_click` は、合言葉が合うときだけ記録する。公開用の鍵で外から直接呼んでも数は増えない

## PV の数え方

- ページを開くと、ページの中のスクリプトが `/v` に知らせる（`<body data-pv>` のページの種類・記事番号・ペルソナ）。DB の `page_views` に記録する
- 数え方はクリックと同じ。同じ人・同じページは 1 日（日本時間）に 1 回だけ数える。ロボット、`/no-count` を開いたブラウザ、404 のページ、スクリプトが動かない閲覧は数えない。先読み（prerender）されたページは、実際に開かれてから数える
- DB の `record_page_view` も、クリックと同じ合言葉が合うときだけ記録する
- 集計は `daily_page_views`（日 × サイトの PV と訪問者数）、`page_view_day_counts`（日 × サイト × ページの種類 × 記事 × ペルソナ）、`article_view_counts`（記事ごとの 30 日・累計）。どれもメンバーだけが読める

## Google アナリティクス 4

- `wrangler.jsonc` の `GA_MEASUREMENT_ID` に測定 ID（`G-XXXXXXX`）を入れてデプロイすると、タグが出る。空なら出さない（CSP も GA4 の分を許さない）
- Persona Wire（日本語）はすぐに読み込む。海外向け（`site_adoutor`）は、画面下のバナーで「Accept」を押した人だけ読み込む（`createSite({ consent: true })`）。選び直しはフッターの「Cookie settings」から。取り消すと GA4 の Cookie を消す
- プライバシーポリシーの GA4 の節は、GA4 を使っているときだけ出る（`text.ts` の `privacyBody`）
- ページの種類・記事番号・ペルソナを `page_type`・`article_no`・`persona` として、商品リンクのクリックをイベント `affiliate_click`（`product_id`・`product_name`・`placement`・`article_no`・`persona`）として送る。GA4 の画面で使うには、管理 → カスタム定義 で、イベントのスコープのカスタムディメンションとして `page_type`・`article_no`・`persona`・`product_name`・`placement` を登録する
- `/no-count` は自前の PV・クリックだけに効く。GA4 から自分たちの閲覧を外すには、GA4 の「内部トラフィック」の設定（IP アドレスで除外）を使う
- 正式な PV・クリックの数は自前の表（`page_views`・`link_clicks`）とする。GA4 は、広告ブロックや同意の有無で数が少なめに出る

### クリックの合言葉

合言葉（`CLICK_TOKEN`）は Worker の Secret に置く。Git や `wrangler.jsonc` には書かない。入れていないと、PV とクリックは数えない（転送は動く）。

1. Supabase の SQL Editor で、合言葉を表示する。

   ```sql
   select value from public.app_secrets where name = 'click_token';
   ```

2. 公開サイト 2 つに、同じ値を入れる（どちらも、聞かれたら値を貼り付ける）。

   ```sh
   cd site && npx wrangler secret put CLICK_TOKEN
   cd ../site_adoutor && npx wrangler secret put CLICK_TOKEN
   ```

   Cloudflare のダッシュボードの Worker → Settings → Variables and Secrets から、種類を Secret にして入れてもよい。

合言葉を変えるときは、`app_secrets` の値を書き換えてから、2 つの Secret も同じ値に入れ直す。

## 公開と自動デプロイ

公開先: https://persona-wire-site.tryoma0227.workers.dev（Cloudflare の Worker `persona-wire-site`）

GitHub の `main` に、`site/` の変更をプッシュすると、Cloudflare の Workers Builds が自動で公開する。

| 設定 | 値 |
|---|---|
| Root directory | `site` |
| Build command | なし |
| Deploy command | `npx wrangler deploy` |
| Build watch paths | `site/*` |
| Build variables | 不要 |

手元から公開するときは `npm run deploy`、手元で動かすときは `npm run dev`（http://localhost:8789）。
