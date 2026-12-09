-- =====================================================================
-- 技師破關 (CivilPass) — Supabase 個人跨裝置雲端同步資料表
-- 使用方式：
-- 1. 登入 https://supabase.com 建立免費專案
-- 2. 左側選單點「SQL Editor」→「New query」
-- 3. 將整段貼上並按「Run」即完成建表、權限授權與 RLS 設定！
-- =====================================================================

create table if not exists public.civil_pass_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 授權登入使用者 (authenticated) 讀寫此資料表（新版 Supabase 必備）
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.civil_pass_state to authenticated;

alter table public.civil_pass_state enable row level security;

drop policy if exists "Users can view own civil pass state" on public.civil_pass_state;
drop policy if exists "Users can insert own civil pass state" on public.civil_pass_state;
drop policy if exists "Users can update own civil pass state" on public.civil_pass_state;

create policy "Users can view own civil pass state"
  on public.civil_pass_state
  for select
  using (auth.uid() = user_id);

create policy "Users can insert own civil pass state"
  on public.civil_pass_state
  for insert
  with check (auth.uid() = user_id);

create policy "Users can update own civil pass state"
  on public.civil_pass_state
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

notify pgrst, 'reload schema';
