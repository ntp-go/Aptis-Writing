-- =====================================================================
-- APTIS WRITING B1 TRAINER — SUPABASE SCHEMA (CÁCH 2: MÃ HỒ SƠ NHANH)
-- Project: pucjiyftdinufhcrexbi (https://pucjiyftdinufhcrexbi.supabase.co)
-- Hướng dẫn: Copy toàn bộ file này -> Supabase -> SQL Editor -> Run
-- =====================================================================

-- 1. Bảng lưu tiến độ tổng, từ hay sai & nháp bài làm theo profile_code
create table if not exists public.user_progress (
  profile_code text primary key,
  progress_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. Bảng lưu lịch sử hoạt động từng lần nộp bài / kiểm tra
create table if not exists public.activity_logs (
  id bigint generated always as identity primary key,
  profile_code text not null,
  mode text not null,            -- 'template' hoặc 'mock_set'
  target_id text not null,       -- VD: 'P4-KB1-MANAGER' hoặc 'set-01'
  target_label text not null,    -- VD: 'KB 1 · Email Quản lý' hoặc 'Đề #01 · ART CLUB'
  accuracy numeric not null,
  format_errors int not null default 0,
  passed boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_profile_time
  on public.activity_logs (profile_code, created_at desc);

-- 3. Bật RLS & cho phép client dùng Publishable / Anon Key đọc ghi theo profile_code
alter table public.user_progress enable row level security;
alter table public.activity_logs enable row level security;

drop policy if exists "Allow anon all user_progress" on public.user_progress;
create policy "Allow anon all user_progress"
  on public.user_progress
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow anon all activity_logs" on public.activity_logs;
create policy "Allow anon all activity_logs"
  on public.activity_logs
  for all
  to anon, authenticated
  using (true)
  with check (true);
