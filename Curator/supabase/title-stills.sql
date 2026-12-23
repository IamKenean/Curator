create table if not exists public.user_title_stills (
  user_id uuid not null references public.users(id) on delete cascade,
  tmdb_id integer not null,
  media_type text not null check (media_type in ('movie', 'tv')),
  backdrop_path text,
  updated_at timestamptz not null default now(),
  primary key (user_id, tmdb_id, media_type)
);

-- Rankings: hide the small poster on a card. The row can exist without a chosen still.
alter table public.user_title_stills alter column backdrop_path drop not null;
alter table public.user_title_stills add column if not exists hide_poster boolean not null default false;

create index if not exists user_title_stills_user_idx
  on public.user_title_stills (user_id);

alter table public.user_title_stills enable row level security;

drop policy if exists "Users manage own title stills" on public.user_title_stills;
create policy "Users manage own title stills"
  on public.user_title_stills for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Friends can read title stills" on public.user_title_stills;
create policy "Friends can read title stills"
  on public.user_title_stills for select to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and (
          (f.user_id = auth.uid() and f.friend_id = user_title_stills.user_id)
          or (f.friend_id = auth.uid() and f.user_id = user_title_stills.user_id)
        )
    )
  );
