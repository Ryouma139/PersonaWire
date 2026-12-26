-- 編集部まとめ（公開サイトの TOP に出す、編集部が書くまとめ記事）と、TOP・記事紹介のページ分け。
--   - 1 件 = あるサイトのまとめ 1 本。タイトル・本文と、取り上げる公開記事（順番つき）を持つ。URL は /d/<no>
--   - 見るのはメンバー。下書きは編集者も書ける・直せる・消せる。公開する・公開中のものを直す・非公開に戻すのは管理者だけ（記事の公開と同じ）
--   - 公開サイトには、公開中のまとめだけを公開用のビュー（public_digests・public_digest_articles）で出す。
--     取り上げた記事のうち、非公開になったものは出さない
--   - PV: 記事紹介のページ（/articles）を 'articles'、まとめのページ（/d/<no>）を 'digest' として数えられるようにする
--     （公開サイトのトップは今までどおり 'home'。今までの 'home' の PV は、記事の一覧だったころのトップの分）

create table public.digests (
  id            uuid primary key default gen_random_uuid(),
  no            bigint generated always as identity unique,
  site_id       uuid not null references public.sites (id) on delete cascade,
  title         text not null check (char_length(btrim(title)) between 1 and 100),
  body          text not null default '' check (char_length(body) <= 5000),
  status        text not null default 'draft' check (status in ('draft', 'published')),
  published_at  timestamptz,
  created_by    uuid references public.users (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- 公開するには本文が 20 字以上いる（記事の編集コメントと同じ）
  constraint digests_publishable check (status = 'draft' or char_length(btrim(body)) >= 20)
);

create index digests_site_published_idx on public.digests (site_id, published_at desc) where status = 'published';

-- 公開したときに、公開日時が空なら今にする
create function public.digests_set_published_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create trigger digests_published_at before insert or update on public.digests
  for each row execute function public.digests_set_published_at();
create trigger digests_touch before update on public.digests
  for each row execute function public.touch_updated_at();

-- まとめで取り上げる記事（position の小さい順に出す）
create table public.digest_articles (
  digest_id   uuid not null references public.digests (id) on delete cascade,
  article_id  uuid not null references public.articles (id) on delete cascade,
  position    int not null default 0,
  primary key (digest_id, article_id)
);
create index digest_articles_article_idx on public.digest_articles (article_id);

-- 下書きのまとめか（編集者が触ってよいか）
create function public.digest_is_draft(d uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.digests where id = d and status = 'draft')
$$;

alter table public.digests enable row level security;
create policy digests_select on public.digests for select to authenticated using (public.is_member());
create policy digests_write  on public.digests for all to authenticated
  using (public.is_admin() or (public.is_member() and status = 'draft'))
  with check (public.is_admin() or (public.is_member() and status = 'draft'));

alter table public.digest_articles enable row level security;
create policy digest_articles_select on public.digest_articles for select to authenticated using (public.is_member());
create policy digest_articles_write  on public.digest_articles for all to authenticated
  using (public.is_admin() or (public.is_member() and public.digest_is_draft(digest_id)))
  with check (public.is_admin() or (public.is_member() and public.digest_is_draft(digest_id)));

revoke all on public.digests, public.digest_articles from anon;
grant select, insert, update, delete on public.digests, public.digest_articles to authenticated;

-- ========== 公開サイト用のビュー ==========
create view public.public_digests as
  select d.no, d.title, d.body, d.published_at, s.code as site_code,
         (select count(*)::int from public.digest_articles da join public.articles a on a.id = da.article_id and a.status = 'published'
          where da.digest_id = d.id) as article_count
  from public.digests d
  join public.sites s on s.id = d.site_id and s.active
  where d.status = 'published';

create view public.public_digest_articles as
  select d.no as digest_no, a.no as article_no, da.position, s.code as site_code
  from public.digest_articles da
  join public.digests d on d.id = da.digest_id and d.status = 'published'
  join public.sites s on s.id = d.site_id and s.active
  join public.articles a on a.id = da.article_id and a.status = 'published';

grant select on public.public_digests, public.public_digest_articles to anon, authenticated;

-- ========== PV: 'articles'（記事紹介）と 'digest'（まとめ）を足す ==========
alter table public.page_views drop constraint page_views_page_check;
alter table public.page_views add constraint page_views_page_check
  check (page in ('home', 'articles', 'persona', 'article', 'digest', 'products', 'about', 'privacy', 'ad'));

drop function public.record_page_view(text, text, text, text, bigint, text);

create function public.record_page_view(
  page text, site text, visitor text, token text,
  article_no bigint default null, persona_handle text default null, digest_no bigint default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  sid uuid;
  aid uuid;
  pid uuid;
begin
  if record_page_view.visitor is null or token is null
     or record_page_view.page not in ('home', 'articles', 'persona', 'article', 'digest', 'products', 'about', 'privacy', 'ad')
     or not exists (select 1 from public.app_secrets where name = 'click_token' and value = token) then
    return;
  end if;
  select id into sid from public.sites where code = site and active;
  if sid is null then
    return;
  end if;
  if record_page_view.page = 'article' then
    select id into aid from public.articles where no = article_no and status = 'published';
    if aid is null then
      return;
    end if;
  end if;
  if record_page_view.page = 'digest'
     and not exists (select 1 from public.digests where no = record_page_view.digest_no and site_id = sid and status = 'published') then
    return;
  end if;
  if persona_handle is not null then
    select id into pid from public.personas where handle = persona_handle and active;
  end if;
  if record_page_view.page = 'persona' and pid is null then
    return;
  end if;
  insert into public.page_views (site_id, page, page_key, article_id, persona_id, visitor)
  values (
    sid,
    record_page_view.page,
    case record_page_view.page
      when 'article' then 'article:' || article_no
      when 'digest' then 'digest:' || record_page_view.digest_no
      when 'persona' then 'persona:' || persona_handle
      else record_page_view.page
    end,
    aid,
    pid,
    record_page_view.visitor
  )
  on conflict (site_id, visitor, view_day, page_key) do nothing;
end;
$$;

revoke execute on function public.record_page_view(text, text, text, text, bigint, text, bigint) from public;
grant execute on function public.record_page_view(text, text, text, text, bigint, text, bigint) to anon, authenticated, service_role;
