-- 編集部まとめの画像を、ファイルでも入れられるようにする（Supabase Storage のバケット digest-images）。
--   - 管理画面で画像ファイル（生成した画像など）を選ぶと、ここにアップロードし、その公開 URL を digests.image_url に入れる
--   - 誰でも読める（公開サイトに出すため）。アップロード・差し替え・削除はメンバーだけ
--   - 1 ファイル 3 MB まで。PNG・JPEG・WebP・GIF だけ

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('digest-images', 'digest-images', true, 3145728, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy digest_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'digest-images' and public.is_member());
create policy digest_images_update on storage.objects for update to authenticated
  using (bucket_id = 'digest-images' and public.is_member())
  with check (bucket_id = 'digest-images' and public.is_member());
create policy digest_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'digest-images' and public.is_member());
-- 管理画面からの一覧・上書きの確認用（公開 URL での表示には要らない）
create policy digest_images_select on storage.objects for select to authenticated
  using (bucket_id = 'digest-images' and public.is_member());
