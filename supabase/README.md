# Supabase（DB と権限）

第1段階（H1・H2）の DB 定義です。表・関数・トリガー・権限ルールの解説は [SCHEMA.md](SCHEMA.md)、表の設計は [docs/DB.md](../docs/DB.md)、背景は [docs/OVERVIEW.md](../docs/OVERVIEW.md) を参照してください。

| ファイル | 中身 |
|---|---|
| [migrations/20261028000000_phase1.sql](migrations/20261028000000_phase1.sql) | 表（`users`、`activity_logs`、`personas`、`sources`、`source_personas`、`articles`、`article_persona_scores`）、権限ルール（RLS）、トリガー |
| [migrations/20261029000000_collector.sql](migrations/20261029000000_collector.sql) | 第2段階の収集バッチ用。`sources` に Notion 用の設定を追加、実行履歴 `collect_runs`、news_link を収集先に登録（[collector/](../collector/README.md)） |
| [migrations/20261029010000_youtube_sources.sql](migrations/20261029010000_youtube_sources.sql) | YouTube の 5 チャンネルを収集先に登録（各チャンネル 1 回 2 本まで） |
| [migrations/20261029020000_purge_rejected.sql](migrations/20261029020000_purge_rejected.sql) | 却下から 5 日たった記事を削除する関数と、削除した URL の記録（`purged_urls`）。収集バッチが 2 時間ごとに呼ぶ |
| [migrations/20261029030000_note_source.sql](migrations/20261029030000_note_source.sql) | note 全体の注目記事（`https://note.com/rss`）を収集先に登録（1 回 2 件まで） |
| [migrations/20261029040000_note_hashtags.sql](migrations/20261029040000_note_hashtags.sql) | note の収集をハッシュタグ（#投資・#筋トレ・#子育て・#節約・#移住、各 1 回 2 件まで）に切り替え、注目記事は止める |
| [migrations/20261029050000_article_excerpt.sql](migrations/20261029050000_article_excerpt.sql) | 要約が空の記事に元記事の概要を入れる関数と、取得を試した印（`articles.excerpt_checked_at`）。実行履歴に件数の列を追加 |
| [migrations/20261030000000_site_affiliate.sql](migrations/20261030000000_site_affiliate.sql) | 公開サイトとアフィリエイト。商品（`products`、`product_personas`）、記事と商品の紐づけ（`article_products`）、クリック記録（`link_clicks`）、公開サイト用のビュー（`public_*`）、クリックを記録する `record_click`。公開には編集コメント 20 字以上が必要、公開・非公開の切り替えは管理者だけ |
| [migrations/20261030010000_notion_daily_max.sql](migrations/20261030010000_notion_daily_max.sql) | Notion news_link から登録する記事を 1 日 40 件までにする（`options.daily_max`） |
| [migrations/20261031000000_multi_site.sql](migrations/20261031000000_multi_site.sql) | 公開サイトを複数持てるようにする。サイト（`sites`）、サイトで扱うペルソナ（`site_personas`）、商品のサイトごとのリンク（`product_links`）、クリックのサイト（`link_clicks.site_id`）。公開用のビューに `site_code` を追加。今のデータは 1 つ目のサイト `persona-wire` に移す |
| [migrations/20261031010000_site_adoutor.sql](migrations/20261031010000_site_adoutor.sql) | 2 つ目のサイト `adoutor`（海外の旅行者向け、英語）と、ペルソナ P06〜P08 を登録する。**公開サイト（site/）がサイトで絞り込む版になってから実行する** |
| [migrations/20261101000000_medium_source.sql](migrations/20261101000000_medium_source.sql) | 記事の種類に `MEDIUM` を足し、Medium のタグ #japan（英語）を収集先に登録する（1 回 2 件まで、仮の主担当は P08） |
| [migrations/20261101010000_click_accuracy.sql](migrations/20261101010000_click_accuracy.sql) | クリック数を正しい値にする。同じ人・同じ商品は 1 日 1 回だけ数える（`link_clicks.visitor`、`click_day`）。`record_click` は合言葉（`app_secrets` の `click_token`）が無いと記録しない。管理画面用の記事別・日別の集計（`article_click_counts`、`daily_click_counts`）。**実行したら、合言葉を公開サイト 2 つの Secret に入れる**（[site/README.md](../site/README.md) の「クリックの合言葉」） |
| [migrations/20261101020000_revenues.sql](migrations/20261101020000_revenues.sql) | 売上の手入力（`revenues`）。月ごとに、購読と ASP ごとのアフィリエイト報酬を入れる。見るのはメンバー、入れる・直すのは管理者だけ |
| [migrations/20261102000000_persona_clicks.sql](migrations/20261102000000_persona_clicks.sql) | 管理画面用の、ペルソナごとのクリック数（`persona_click_counts`）。ペルソナの無い場所で押されたものは、`persona_id` が空の 1 行にまとまる |
| [migrations/20261209000000_click_day_counts.sql](migrations/20261209000000_click_day_counts.sql) | 管理画面用の、日ごと × 商品・記事・ペルソナごとのクリック数（`click_day_counts`）。商品・リンクの画面で、カレンダーで選んだ月のクリックを出す |
| [migrations/20261220000000_page_views.sql](migrations/20261220000000_page_views.sql) | 公開サイトの PV（`page_views`）。同じ人・同じページは 1 日 1 回、合言葉が合うときだけ記録する `record_page_view`。集計 `daily_page_views`（日 × サイト）、`page_view_day_counts`（日 × サイト × ページ × 記事 × ペルソナ）、`article_view_counts`（記事ごと）。読むのはメンバーだけ |
| [migrations/20261223000000_site_searches.sql](migrations/20261223000000_site_searches.sql) | 公開サイトの検索キーワード（`site_searches`）。同じ人・同じキーワードは 1 日 1 回、合言葉が合うときだけ記録する `record_search`。集計 `search_keyword_counts`（サイト × キーワードの 30 日・累計・最後の件数）。読むのはメンバーだけ |
| [migrations/20261223010000_public_search_keywords.sql](migrations/20261223010000_public_search_keywords.sql) | 検索ページの「よく検索されている言葉」（`public_search_keywords`）。直近 30 日、記事が見つかり 2 人以上が検索した言葉だけを、公開用の鍵で読めるようにする |
| [migrations/20261226000000_digests.sql](migrations/20261226000000_digests.sql) | 編集部まとめ（`digests`、取り上げる記事 `digest_articles`）。下書きは編集者も書ける、公開・公開中の修正は管理者だけ。公開用のビュー `public_digests`・`public_digest_articles`。PV のページの種類に `articles`（記事紹介）・`digest`（まとめ）を足し、`record_page_view` に `digest_no` を足す |
| [migrations/20261227000000_article_images.sql](migrations/20261227000000_article_images.sql) | 記事の画像（`articles.image_url`、試した印 `image_checked_at`）。収集バッチが `set_article_images` で書き込む（service_role だけ）。`public_articles` に `image_url` を足す。実行履歴に `image_tried`・`image_filled` |
| [migrations/20261227010000_digest_image.sql](migrations/20261227010000_digest_image.sql) | 編集部まとめの画像（`digests.image_url`、まとめ 1 つに 1 枚）。管理画面で入れる。空なら、取り上げた記事のうち画像のある最初の記事の画像を使う（`public_digests.image_url`） |
| [migrations/20261227020000_digest_image_storage.sql](migrations/20261227020000_digest_image_storage.sql) | 編集部まとめの画像ファイルの置き場所（Storage のバケット `digest-images`。誰でも読める、アップロード・削除はメンバーだけ、3 MB まで、PNG・JPEG・WebP・GIF）。管理画面でアップロードした画像の公開 URL を `digests.image_url` に入れる |
| [migrations/20261227030000_digest_bookmarks.sql](migrations/20261227030000_digest_bookmarks.sql) | 編集部まとめのブックマーク（`digest_bookmarks`。読者のログインができるまでは誰も読み書きできない）。`public_digests` に `bookmark_count` と `updated_at` を足し、TOP をブックマークの多い順・更新の新しい順に並べる |
| [seed.sql](seed.sql) | 開発用のサンプルデータ（ペルソナ 5 件、記事 14 件、スコア 70 件）。`ts/src/store.ts` の初期データから自動生成。何度実行しても重複しない |

## 適用のしかた

1. Supabase のダッシュボードで **SQL Editor** を開く。
2. `migrations/20261028000000_phase1.sql` の中身をすべて貼り付けて **Run**。
3. 続けて `seed.sql` の中身を貼り付けて **Run**。

migration は 1 回だけ実行します。2 回実行すると「すでにある」というエラーになります。

## 権限のまとめ

| 操作 | 未承認 | 編集者 | 管理者 | 自動処理 |
|---|---|---|---|---|
| 記事・ペルソナ・収集先を見る | × | ○ | ○ | ○ |
| 記事を追加する（要確認でだけ） | × | ○ | ○ | ○ |
| 採用・却下・要確認に戻す、コメント、再判定 | × | ○ | ○ | ○ |
| 公開する・非公開に戻す | × | × | ○ | ○ |
| 記事を削除する | × | × | ○ | ○ |
| ペルソナ・収集先を変える | × | × | ○ | ○ |
| ほかの人の役割を変える | × | × | ○ | ○ |

- 初めてログインした人は「未承認」（`users.role` が空）になり、自分の行以外は何も見えません。管理者が役割を付けます。
- 最初の管理者は、本人が一度ログインしたあと、SQL Editor で次を実行して決めます。

  ```sql
  update public.users set role = 'admin' where email = '<管理者のメールアドレス>';
  ```

- 「自動処理」は、サーバーから `service_role` で動く収集・判定（第2段階）のことです。RLS の対象外になります。

## まだ守れていないこと

- 未配信の配信号に却下した記事が残らないようにするルールは、配信号の表（`issues`、`issue_articles`）を DB に移すときに、DB 側でも作ります。今は画面側（`store.setItemStatus()`）で守っています。
- 未ログインの読者向けの読み取り（公開サイト）は、公開サイトを本番化するとき（L5）に追加します。
