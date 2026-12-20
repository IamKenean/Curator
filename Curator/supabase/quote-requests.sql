-- Line requests from Settings › Splash and the Lines screen.
--
-- Someone names a film or show and can include the line they want. Review them
-- in the table editor (newest first); approved lines go into assets/splash-quotes.csv
-- for the next app update. Rows are private to the person who sent them.

create table if not exists public.quote_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  line text check (line is null or char_length(btrim(line)) between 1 and 300),
  status text not null default 'open' check (status in ('open', 'added', 'declined')),
  created_at timestamptz not null default now()
);

create index if not exists quote_requests_open_idx on public.quote_requests (created_at desc) where status = 'open';

alter table public.quote_requests enable row level security;

revoke all on public.quote_requests from anon;
grant select, insert on public.quote_requests to authenticated;

drop policy if exists "Users can request lines" on public.quote_requests;
create policy "Users can request lines"
on public.quote_requests for insert
to authenticated
with check (
  user_id = auth.uid()
  and status = 'open'
  -- Keeps one account from flooding the queue: at most 20 requests a day.
  and (
    select count(*) from public.quote_requests mine
    where mine.user_id = auth.uid() and mine.created_at > now() - interval '1 day'
  ) < 20
);

drop policy if exists "Users can see their own line requests" on public.quote_requests;
create policy "Users can see their own line requests"
on public.quote_requests for select
to authenticated
using (user_id = auth.uid());
