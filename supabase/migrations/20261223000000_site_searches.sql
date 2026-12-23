-- 公開サイトの検索（編集部のひとことを探す）で入力されたキーワードを記録する。
--   - 数え方は PV と同じ。同じ人・同じキーワードは 1 日（日本時間）に 1 回だけ記録する。人の見分けは、公開サイトが作る visitor
--     （IP アドレス・ブラウザの種類・日付・合言葉のハッシュ。元に戻せず、日ごとに変わる）。ロボットと /no-count を開いたブラウザは記録しない
--   - 書き込みは record_search() だけ。合言葉（app_secrets の click_token）が合うときだけ記録するので、公開用の鍵で外から呼んでも増えない
--   - キーワードは公開サイトが整えてから送る（前後の空白を除き、空白を 1 つにまとめ、50 文字まで）。大文字・小文字は区別しない（小文字で持つ）
--   - 読むのはメンバー（管理画面・別の管理サイト）。集計用のビューは呼んだ人の権限で動くので、メンバー以外には 0 行
--   - サイトを消すと、そのサイトの検索の記録も消える

create table public.site_searches (
  id            bigint generated always as identity primary key,
  site_id       uuid not null references public.sites (id) on delete cascade,
  keyword       text not null check (char_length(keyword) between 1 and 50),
  -- 検索したときに見つかった記事の数（0 件のキーワード＝読者が探しているのに無い話題、を見つけるため）
  result_count  int not null default 0 check (result_count >= 0),
  visitor       text not null check (visitor ~ '^[0-9a-f]{64}$'),
  search_day    date not null default ((now() at time zone 'Asia/Tokyo')::date),
  created_at    timestamptz not null default now()
);

create unique index site_searches_once_a_day on public.site_searches (site_id, visitor, search_day, keyword);
create index site_searches_day_idx on public.site_searches (search_day, site_id);

alter table public.site_searches enable row level security;
create policy site_searches_select on public.site_searches for select to authenticated using (public.is_member());
revoke all on public.site_searches from anon;
grant select on public.site_searches to authenticated;

-- ========== 検索の記録（公開サイトの Worker が呼ぶ） ==========
create function public.record_search(site text, keyword text, visitor text, token text, result_count int default 0)
returns void
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  sid uuid;
  kw text := lower(left(btrim(regexp_replace(coalesce(record_search.keyword, ''), '\s+', ' ', 'g')), 50));
begin
  if record_search.visitor is null or token is null or kw = ''
     or not exists (select 1 from public.app_secrets where name = 'click_token' and value = token) then
    return;
  end if;
  select id into sid from public.sites where code = site and active;
  if sid is null then
    return;
  end if;
  insert into public.site_searches (site_id, keyword, result_count, visitor)
  values (sid, kw, greatest(coalesce(record_search.result_count, 0), 0), record_search.visitor)
  on conflict (site_id, visitor, search_day, keyword) do nothing;
end;
$$;

revoke execute on function public.record_search(text, text, text, text, int) from public;
grant execute on function public.record_search(text, text, text, text, int) to anon, authenticated, service_role;

-- ========== 集計（管理画面・別の管理サイト用） ==========
-- サイト × キーワードごとの検索数（直近 30 日と累計）、最後に検索された日、最後の検索で見つかった記事の数
create view public.search_keyword_counts with (security_invoker = true) as
  select site_id, keyword,
         count(*) filter (where search_day > (now() at time zone 'Asia/Tokyo')::date - 30)::int as searches_30d,
         count(*)::int as searches_total,
         max(search_day) as last_day,
         (array_agg(result_count order by created_at desc))[1] as last_result_count
  from public.site_searches
  group by site_id, keyword;

revoke all on public.search_keyword_counts from anon;
grant select on public.search_keyword_counts to authenticated;
