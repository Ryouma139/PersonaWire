-- 編集部まとめの画像（まとめ 1 つに 1 枚）。20261226000000_digests.sql と 20261227000000_article_images.sql のあとに実行する。
--   - digests.image_url: 管理画面で入れた画像のリンク（https）
--   - 入れていないまとめは、取り上げた記事のうち、画像のある公開中の記事を並び順で最初の 1 本から使う
--     （記事の画像は、収集バッチが元記事のページから取ったもの。YouTube はサムネイル）
--   - 公開サイトでは、TOP のまとめのカードと、まとめのページの上に出す

alter table public.digests add column image_url text check (image_url is null or image_url ~ '^https://');

-- 公開用のビューに image_url を足す（列は最後に足すので、今の列の順番は変わらない）
create or replace view public.public_digests as
  select d.no, d.title, d.body, d.published_at, s.code as site_code,
         (select count(*)::int from public.digest_articles da join public.articles a on a.id = da.article_id and a.status = 'published'
          where da.digest_id = d.id) as article_count,
         coalesce(d.image_url,
                  (select a.image_url from public.digest_articles da
                   join public.articles a on a.id = da.article_id and a.status = 'published' and a.image_url is not null
                   where da.digest_id = d.id
                   order by da.position, a.no
                   limit 1)) as image_url
  from public.digests d
  join public.sites s on s.id = d.site_id and s.active
  where d.status = 'published';
