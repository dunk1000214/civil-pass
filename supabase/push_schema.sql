-- =====================================================================
-- 技師破關 (CivilPass) — PWA 手機推播通知資料表（一次性貼上執行）
-- 使用方式：
-- 1. 打開你的 Supabase 專案 → 左側「SQL Editor」→「New query」
-- 2. 貼上整段並按「Run」即完成！
-- =====================================================================

create table if not exists public.civil_pass_push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  reminder_times text[] not null default array['12:30', '21:30'],
  smart_mute boolean not null default true,
  enabled boolean not null default true,
  last_sent_slot text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_civil_pass_push_subs_user
  on public.civil_pass_push_subs(user_id);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.civil_pass_push_subs to authenticated;

alter table public.civil_pass_push_subs enable row level security;

drop policy if exists "Users can view own push subs" on public.civil_pass_push_subs;
drop policy if exists "Users can insert own push subs" on public.civil_pass_push_subs;
drop policy if exists "Users can update own push subs" on public.civil_pass_push_subs;
drop policy if exists "Users can delete own push subs" on public.civil_pass_push_subs;

create policy "Users can view own push subs"
  on public.civil_pass_push_subs
  for select
  using (auth.uid() = user_id);

create policy "Users can insert own push subs"
  on public.civil_pass_push_subs
  for insert
  with check (auth.uid() = user_id);

create policy "Users can update own push subs"
  on public.civil_pass_push_subs
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own push subs"
  on public.civil_pass_push_subs
  for delete
  using (auth.uid() = user_id);

notify pgrst, 'reload schema';
