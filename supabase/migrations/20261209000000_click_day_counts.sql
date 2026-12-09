-- 管理画面用: 日ごとの、商品・記事・ペルソナの組み合わせごとのクリック数（呼んだ人の権限で動くので、メンバー以外には 0 行）
--   商品・リンクの画面で、カレンダーで選んだ月のクリックを出すのに使う（画面は月の範囲で絞って読む）。
--   day は日本時間（link_clicks.click_day）。daily_click_counts と違い、90 日より前の日も入る

create view public.click_day_counts with (security_invoker = true) as
  select click_day as day, product_id, article_id, persona_id, count(*)::int as clicks
  from public.link_clicks
  group by click_day, product_id, article_id, persona_id;

revoke all on public.click_day_counts from anon;
grant select on public.click_day_counts to authenticated;
