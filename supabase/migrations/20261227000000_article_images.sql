-- 記事の画像（元記事のページの og:image など。YouTube は動画のサムネイル）。
--   - 公開サイトの編集部まとめのページで、取り上げた記事を画像つきのカードにするのに使う
--   - 収集バッチ（collector/）が、公開中の記事から少しずつ取りに行き、set_article_images() でまとめて書き込む
--   - 画像は元のサイトにあるものをそのまま表示する（このサイトには保存しない）。https の URL だけを入れる

alter table public.articles add column image_url text check (image_url is null or image_url ~ '^https://');
-- 画像の取得を試した日時。取れなかった記事に何度も取りに行かないための印
alter table public.articles add column image_checked_at timestamptz;

-- items: [{"id": "<記事の id>", "image_url": "<画像の URL。取れなければ空>"}]。画像を入れた件数を返す
create function public.set_article_images(items jsonb) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  update public.articles a
  set image_url = case when x.image_url ~ '^https://' then left(x.image_url, 2000) else a.image_url end,
      image_checked_at = now()
  from jsonb_to_recordset(items) as x(id uuid, image_url text)
  where a.id = x.id;
  select count(*) into n from jsonb_to_recordset(items) as x(id uuid, image_url text) where x.image_url ~ '^https://';
  return n;
end;
$$;

-- 呼べるのは収集バッチ（service_role）だけ
revoke execute on function public.set_article_images(jsonb) from public, anon, authenticated;
grant execute on function public.set_article_images(jsonb) to service_role;

-- 公開用のビューに image_url を足す（列は最後に足すので、今の列の順番は変わらない）
create or replace view public.public_articles as
  select a.no, a.kind, a.source_name, a.category, a.title, a.excerpt, a.url, a.editor_comment,
         a.collected_at, a.published_at,
         p.handle as persona_handle, p.code as persona_code, p.name as persona_name, p.color as persona_color,
         s.code as site_code,
         a.image_url
  from public.articles a
  left join public.personas p on p.id = a.primary_persona_id and p.active
  left join public.site_personas sp on sp.persona_id = p.id
  left join public.sites s on s.id = sp.site_id and s.active
  where a.status = 'published';

-- 実行履歴に、画像を取りに行った件数と、取れた件数を残す
alter table public.collect_runs add column image_tried integer not null default 0;
alter table public.collect_runs add column image_filled integer not null default 0;
