-- 빠른 테이크 기록: one row per confirmed take (S#, C#, T#, result, memo), for the 씬·컷·테이크표.
create table if not exists public.takes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  scene_no text not null,
  cut_no text not null,
  take_no int not null,
  result text not null default '',
  memo text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists takes_project_idx on public.takes (project_id, created_at);
alter table public.takes enable row level security;
drop policy if exists takes_by_key on public.takes;
create policy takes_by_key on public.takes for all to anon, authenticated
  using (project_id = req_project_id()) with check (project_id = req_project_id());
grant select, insert, update, delete on public.takes to anon, authenticated;
