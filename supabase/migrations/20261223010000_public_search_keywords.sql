-- 公開サイトの検索ページに出す「よく検索されている言葉」（20261223000000_site_searches.sql のあとに実行する）。
--   - 直近 30 日（日本時間）に検索されたキーワードを、検索された回数の多い順に出す
--   - 読者が入力した言葉をそのまま他の読者に見せるので、個人情報やいたずらが出ないよう、次のものだけに絞る
--       ・最後に検索されたときに記事が 1 件以上見つかった言葉（＝編集部のひとことに実際にある言葉）
--       ・2 人以上（visitor は日ごとに変わるので、正確には「2 人・日以上」）が検索した言葉
--   - 他の公開用のビュー（public_*）と同じく、ビューの持ち主の権限で動き、公開用の鍵で読める。visitor や日時は出さない

create view public.public_search_keywords as
  select s.code as site_code, k.keyword, k.searches
  from (
    select site_id, keyword, count(*)::int as searches,
           (array_agg(result_count order by created_at desc))[1] as last_result_count
    from public.site_searches
    where search_day > (now() at time zone 'Asia/Tokyo')::date - 30
    group by site_id, keyword
    having count(distinct visitor) >= 2
  ) k
  join public.sites s on s.id = k.site_id and s.active
  where k.last_result_count > 0;

grant select on public.public_search_keywords to anon, authenticated;
