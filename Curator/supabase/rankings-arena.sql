-- Rankings arena: server-managed prompts + raw ranking bundle for social feed.
-- Requires: user_rankings, user_ranking_lists, viewer_friend_ids, is_friend_of

create table if not exists public.ranking_prompts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) > 0),
  subtitle text not null default '',
  source text not null default 'app' check (source in ('app', 'friend', 'disagreement')),
  films jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  sort_order integer not null default 0,
  is_featured boolean not null default false,
  hook text,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Bring an older ranking_prompts table up to date: "create table if not exists"
-- skips a table that already exists, so add each newer column on its own.
alter table public.ranking_prompts
  add column if not exists subtitle text not null default '',
  add column if not exists source text not null default 'app',
  add column if not exists films jsonb not null default '[]'::jsonb,
  add column if not exists active boolean not null default true,
  add column if not exists sort_order integer not null default 0,
  add column if not exists is_featured boolean not null default false,
  add column if not exists hook text,
  add column if not exists created_by uuid references public.users(id) on delete set null,
  add column if not exists created_at timestamptz not null default now();

alter table public.ranking_prompts
  add column if not exists mode text not null default 'open_rank'
  check (mode in ('open_rank', 'blind_rank'));

create index if not exists ranking_prompts_active_sort_idx
  on public.ranking_prompts (active, sort_order asc, created_at desc);

alter table public.ranking_prompts enable row level security;

drop policy if exists "Active ranking prompts readable" on public.ranking_prompts;
create policy "Active ranking prompts readable"
  on public.ranking_prompts for select
  to authenticated
  using (active = true);

-- Admin writes via service role / dashboard (no insert policy for authenticated users).

create or replace function public.get_rankings_arena_rankings(p_user_id uuid)
returns table (
  user_id uuid,
  username text,
  avatar_url text,
  list_type text,
  tmdb_id integer,
  media_type text,
  rank_position integer
)
language sql
stable
security definer
set search_path = public
as $$
  select public.require_viewer(p_user_id);

  select
    ur.user_id,
    u.username,
    u.avatar_url,
    ur.list_type,
    ur.tmdb_id,
    ur.media_type,
    ur.rank_position
  from public.user_rankings ur
  join public.users u on u.id = ur.user_id
  where ur.user_id = p_user_id
     or ur.user_id in (select public.viewer_friend_ids(p_user_id))
  order by ur.user_id, ur.list_type, ur.rank_position;
$$;

grant execute on function public.get_rankings_arena_rankings(uuid) to authenticated;

create or replace function public.get_rankings_arena_custom_lists(p_user_id uuid)
returns table (
  id uuid,
  user_id uuid,
  username text,
  avatar_url text,
  list_type text,
  name text,
  entry_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select public.require_viewer(p_user_id);

  select
    url.id,
    url.user_id,
    u.username,
    u.avatar_url,
    url.list_type,
    url.name,
    count(ur.tmdb_id) as entry_count
  from public.user_ranking_lists url
  join public.users u on u.id = url.user_id
  left join public.user_rankings ur
    on ur.user_id = url.user_id
   and ur.list_type = url.list_type
  where url.user_id = p_user_id
     or public.is_friend_of(p_user_id, url.user_id)
  group by url.id, url.user_id, u.username, u.avatar_url, url.list_type, url.name
  order by entry_count desc, url.created_at desc;
$$;

grant execute on function public.get_rankings_arena_custom_lists(uuid) to authenticated;

-- Optional seed prompts (safe to re-run: only inserts when table is empty).
insert into public.ranking_prompts (title, subtitle, source, mode, films, sort_order)
select *
from (
  values
    (
      'Rank these 5 Nolan movies'::text,
      'Quick Top 5 · all posters visible'::text,
      'app'::text,
      'open_rank'::text,
      '[
        {"tmdb_id": 272, "media_type": "movie"},
        {"tmdb_id": 155, "media_type": "movie"},
        {"tmdb_id": 49026, "media_type": "movie"},
        {"tmdb_id": 157336, "media_type": "movie"},
        {"tmdb_id": 374720, "media_type": "movie"}
      ]'::jsonb,
      1
    ),
    (
      'Blind rank these 5 sci-fi movies',
      'One at a time · no take-backs',
      'app',
      'blind_rank',
      '[
        {"tmdb_id": 329865, "media_type": "movie"},
        {"tmdb_id": 335984, "media_type": "movie"},
        {"tmdb_id": 157336, "media_type": "movie"},
        {"tmdb_id": 438631, "media_type": "movie"},
        {"tmdb_id": 152601, "media_type": "movie"}
      ]'::jsonb,
      2
    )
) as seed(title, subtitle, source, mode, films, sort_order)
where not exists (select 1 from public.ranking_prompts limit 1);
