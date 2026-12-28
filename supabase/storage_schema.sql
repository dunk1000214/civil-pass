-- CivilPass 題目圖片獨立圖床（Supabase Storage 免費額度 1 GB ≈ 可存 20,000+ 題！）
-- 使用方式：複製整段貼到 Supabase → SQL Editor → 按 Run 即可完成（只需執行一次）

insert into storage.buckets (id, name, public)
values ('civil-pass-images', 'civil-pass-images', true)
on conflict (id) do update set public = true;

-- 允許登入使用者上傳 / 更新 / 刪除自己資料夾 (<user_id>/...) 內的題目圖片
drop policy if exists "civil_pass_images_insert_own" on storage.objects;
create policy "civil_pass_images_insert_own"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'civil-pass-images'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "civil_pass_images_update_own" on storage.objects;
create policy "civil_pass_images_update_own"
on storage.objects for update to authenticated
using (
  bucket_id = 'civil-pass-images'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "civil_pass_images_delete_own" on storage.objects;
create policy "civil_pass_images_delete_own"
on storage.objects for delete to authenticated
using (
  bucket_id = 'civil-pass-images'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "civil_pass_images_select_public" on storage.objects;
create policy "civil_pass_images_select_public"
on storage.objects for select to public
using (bucket_id = 'civil-pass-images');
