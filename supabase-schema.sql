-- Run once in the Supabase SQL editor (same project as the Jeopardy app).
create table if not exists public.quizzes (
  id uuid default gen_random_uuid() primary key,
  slug text unique not null,
  title text not null,
  markdown text not null,
  data jsonb not null,
  created_at timestamptz default now() not null
);

alter table public.quizzes enable row level security;

create policy "quizzes_select" on public.quizzes for select using (true);
create policy "quizzes_insert" on public.quizzes for insert with check (true);
create policy "quizzes_update" on public.quizzes for update using (true) with check (true);
create policy "quizzes_delete" on public.quizzes for delete using (true);
