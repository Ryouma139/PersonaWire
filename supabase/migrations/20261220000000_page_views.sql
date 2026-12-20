-- 公開サイトのページの表示回数（PV）を数える。
--   - 数え方はクリックと同じ。同じ人・同じページは 1 日（日本時間）に 1 回だけ数える。人の見分けは、公開サイトが作る visitor
--     （IP アドレス・ブラウザの種類・日付・合言葉のハッシュ。元に戻せず、日ごとに変わる）。ロボットと /no-count を開いたブラウザは数えない
--   - 書き込みは record_page_view() だけ。合言葉（app_secrets の click_token）が合うときだけ記録するので、公開用の鍵で外から呼んでも増えない
--   - 読むのはメンバー（管理画面・別の管理サイト）。集計用のビューは呼んだ人の権限で動くので、メンバー以外には 0 行
--   - 記事・ペルソナを消しても、PV の行は残る（記事・ペルソナの列が空になる）。サイトを消すと、そのサイトの PV も消える

create table public.page_views (
  id          bigint generated always as identity primary key,
  site_id     uuid not null references public.sites (id) on delete cascade,
  -- ページの種類: トップ / ペルソナ / 記事 / おすすめ商品 / 運営者情報 / プライバシーポリシー / 広告について
  page        text not null check (page in ('home', 'persona', 'article', 'products', 'about', 'privacy', 'ad')),
  -- 1 日 1 回を見分けるためのページの印（例: 'article:12'、'persona:fitness'、'home'）。消えない値にするため、ID ではなく番号・handle で持つ
  page_key    text not null,
  article_id  uuid references public.articles (id) on delete set null,
  persona_id  uuid references public.personas (id) on delete set null,
  visitor     text not null check (visitor ~ '^[0-9a-f]{64}$'),
  view_day    date not null default ((now() at time zone 'Asia/Tokyo')::date),
  created_at  timestamptz not null default now()
);

create unique index page_views_once_a_day on public.page_views (site_id, visitor, view_day, page_key);
create index page_views_day_idx on public.page_views (view_day, site_id);
create index page_views_article_idx on public.page_views (article_id, view_day) where article_id is not null;

alter table public.page_views enable row level security;
create policy page_views_select on public.page_views for select to authenticated using (public.is_member());
revoke all on public.page_views from anon;
grant select on public.page_views to authenticated;

-- ========== PV の記録（公開サイトの Worker が呼ぶ） ==========
create function public.record_page_view(
  page text, site text, visitor text, token text,
  article_no bigint default null, persona_handle text default null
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
     or record_page_view.page not in ('home', 'persona', 'article', 'products', 'about', 'privacy', 'ad')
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

revoke execute on function public.record_page_view(text, text, text, text, bigint, text) from public;
grant execute on function public.record_page_view(text, text, text, text, bigint, text) to anon, authenticated, service_role;

-- ========== 集計（管理画面・別の管理サイト用） ==========
-- 日ごと × サイトの PV と訪問者数（訪問者数は、その日・そのサイトを見た人の数）
create view public.daily_page_views with (security_invoker = true) as
  select view_day as day, site_id, count(*)::int as views, count(distinct visitor)::int as visitors
  from public.page_views
  group by view_day, site_id;

-- 日ごと × サイト × ページの種類 × 記事 × ペルソナの PV。記事ページのペルソナは、その記事の主担当のペルソナ
-- （visitors はこの組み合わせの中での人数なので、足し合わせると同じ人を重ねて数える。全体の人数は daily_page_views を使う）
create view public.page_view_day_counts with (security_invoker = true) as
  select view_day as day, site_id, page, article_id, persona_id, count(*)::int as views, count(distinct visitor)::int as visitors
  from public.page_views
  group by view_day, site_id, page, article_id, persona_id;

-- 記事ごとの PV（直近 30 日と累計）
create view public.article_view_counts with (security_invoker = true) as
  select article_id,
         count(*) filter (where view_day > (now() at time zone 'Asia/Tokyo')::date - 30)::int as views_30d,
         count(*)::int as views_total
  from public.page_views
  where article_id is not null
  group by article_id;

revoke all on public.daily_page_views, public.page_view_day_counts, public.article_view_counts from anon;
grant select on public.daily_page_views, public.page_view_day_counts, public.article_view_counts to authenticated;
