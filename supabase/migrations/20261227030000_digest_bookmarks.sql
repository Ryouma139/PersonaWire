-- 編集部まとめのブックマーク。20261227010000_digest_image.sql のあとに実行する。
--   - 1 件 = ある読者が、あるまとめに付けたブックマーク（1 人 1 まとめ 1 回）
--   - 付けるには読者のログインが要る。読者のログインはまだ無いので、今は誰も読み書きできない（公開サイトのボタンは、ログインが必要と知らせるだけ）。
--     ログインを作るときに、本人の行だけを読み書きできるポリシーと権限を足す
--   - 公開サイトの TOP は、ブックマークの多い順（同じ数なら、更新の新しい順）に 5 件を出す。
--     そのために、公開用のビューに件数と更新日時を足す（誰が付けたかは出さない）

create table public.digest_bookmarks (
  digest_id   uuid not null references public.digests (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (digest_id, user_id)
);
create index digest_bookmarks_user_idx on public.digest_bookmarks (user_id);

alter table public.digest_bookmarks enable row level security;
revoke all on public.digest_bookmarks from anon, authenticated;

-- 公開用のビューに bookmark_count と updated_at を足す（列は最後に足すので、今の列の順番は変わらない）
create or replace view public.public_digests as
  select d.no, d.title, d.body, d.published_at, s.code as site_code,
         (select count(*)::int from public.digest_articles da join public.articles a on a.id = da.article_id and a.status = 'published'
          where da.digest_id = d.id) as article_count,
         coalesce(d.image_url,
                  (select a.image_url from public.digest_articles da
                   join public.articles a on a.id = da.article_id and a.status = 'published' and a.image_url is not null
                   where da.digest_id = d.id
                   order by da.position, a.no
                   limit 1)) as image_url,
         (select count(*)::int from public.digest_bookmarks b where b.digest_id = d.id) as bookmark_count,
         d.updated_at
  from public.digests d
  join public.sites s on s.id = d.site_id and s.active
  where d.status = 'published';
