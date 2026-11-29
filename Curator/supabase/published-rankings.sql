-- Published Top 10 rankings: shareable lists + curator featured queue.
-- Requires: public.users, public.user_rankings

create table if not exists public.published_rankings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  list_type text not null,
  title text not null check (char_length(trim(title)) > 0),
  is_published boolean not null default true,
  featured boolean not null default false,
  featured_by_curator boolean not null default false,
  curator_sort_order integer not null default 0,
  films_snapshot jsonb not null default '[]'::jsonb,
  search_text text not null default '',
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, list_type)
);

create index if not exists published_rankings_live_idx
  on public.published_rankings (is_published, published_at desc);

create index if not exists published_rankings_featured_idx
  on public.published_rankings (featured_by_curator, curator_sort_order, featured, published_at desc)
  where is_published = true;

create index if not exists published_rankings_search_idx
  on public.published_rankings using gin (to_tsvector('simple', search_text));

alter table public.published_rankings enable row level security;

drop policy if exists "Published rankings readable" on public.published_rankings;
create policy "Published rankings readable"
  on public.published_rankings for select
  to authenticated
  using (is_published = true or auth.uid() = user_id);

drop policy if exists "Users read own published rows" on public.published_rankings;
-- covered by policy above

create or replace function public.publish_ranking(
  p_list_type text,
  p_title text,
  p_featured boolean,
  p_films jsonb
)
returns public.published_rankings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_username text;
  v_title text := trim(p_title);
  v_entry_count integer;
  v_search_text text;
  v_row public.published_rankings;
begin
  if v_user_id is null then
    raise exception 'Unauthorized';
  end if;

  if char_length(v_title) = 0 then
    raise exception 'Title required';
  end if;

  if p_films is null or jsonb_typeof(p_films) <> 'array' or jsonb_array_length(p_films) = 0 then
    raise exception 'Add at least one film before publishing';
  end if;

  select count(*)
  into v_entry_count
  from public.user_rankings ur
  where ur.user_id = v_user_id
    and ur.list_type = p_list_type;

  if v_entry_count = 0 then
    raise exception 'Ranking is empty';
  end if;

  select u.username
  into v_username
  from public.users u
  where u.id = v_user_id;

  select lower(
    v_title || ' ' ||
    coalesce(v_username, '') || ' ' ||
    coalesce((
      select string_agg(coalesce(film->>'title', ''), ' ')
      from jsonb_array_elements(p_films) as film
    ), '')
  )
  into v_search_text;

  insert into public.published_rankings (
    user_id,
    list_type,
    title,
    is_published,
    featured,
    films_snapshot,
    search_text,
    published_at,
    updated_at
  )
  values (
    v_user_id,
    p_list_type,
    v_title,
    true,
    coalesce(p_featured, false),
    p_films,
    v_search_text,
    now(),
    now()
  )
  on conflict (user_id, list_type) do update
  set
    title = excluded.title,
    is_published = true,
    featured = excluded.featured,
    films_snapshot = excluded.films_snapshot,
    search_text = excluded.search_text,
    published_at = now(),
    updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

grant execute on function public.publish_ranking(text, text, boolean, jsonb) to authenticated;

create or replace function public.get_published_rankings(p_query text default null)
returns table (
  id uuid,
  user_id uuid,
  username text,
  avatar_url text,
  list_type text,
  title text,
  featured boolean,
  featured_by_curator boolean,
  curator_sort_order integer,
  published_at timestamptz,
  films jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select
    pr.id,
    pr.user_id,
    u.username,
    u.avatar_url,
    pr.list_type,
    pr.title,
    pr.featured,
    pr.featured_by_curator,
    pr.curator_sort_order,
    pr.published_at,
    pr.films_snapshot
  from public.published_rankings pr
  join public.users u on u.id = pr.user_id
  where pr.is_published = true
    and (
      p_query is null
      or btrim(p_query) = ''
      or pr.search_text like '%' || lower(btrim(p_query)) || '%'
    )
  order by
    pr.featured_by_curator desc,
    pr.curator_sort_order asc,
    pr.featured desc,
    pr.published_at desc
  limit 100;
$$;

grant execute on function public.get_published_rankings(text) to authenticated;

create or replace function public.unpublish_ranking(p_list_type text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;

  update public.published_rankings
  set
    is_published = false,
    featured = false,
    updated_at = now()
  where user_id = auth.uid()
    and list_type = p_list_type;
end;
$$;

grant execute on function public.unpublish_ranking(text) to authenticated;

-- Curator/admin: promote a published ranking to the featured queue (run in SQL Editor / service role).
-- update public.published_rankings
-- set featured_by_curator = true, curator_sort_order = 1
-- where id = '...';
