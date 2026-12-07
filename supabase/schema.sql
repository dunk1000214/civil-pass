-- =====================================================================
-- 技師破關 (CivilPass) — Supabase 個人跨裝置雲端同步資料表
-- 使用方式：
-- 1. 登入 https://supabase.com 建立免費專案
-- 2. 左側選單點「SQL Editor」→「New query」
-- 3. 將整段貼上並按「Run」即完成建表與資安權限設定！
-- =====================================================================

create table if not exists public.civil_pass_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.civil_pass_state enable row level security;

-- 僅允許登入者本人讀取與寫入自己的備考資料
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
