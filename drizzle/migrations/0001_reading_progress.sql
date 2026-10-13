create table public.reading_progress (
  user_id uuid not null,
  book_id uuid not null references public.books(id) on delete cascade,
  page integer not null default 1,
  total_pages integer,
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);
grant select, insert, update, delete on public.reading_progress to authenticated;
grant all on public.reading_progress to service_role;
alter table public.reading_progress enable row level security;
create policy "own progress" on public.reading_progress for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());