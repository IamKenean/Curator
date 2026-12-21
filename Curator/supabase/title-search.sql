-- Home > Search: Curator numbers for films. Run after title-ratings.sql, user-rankings.sql,
-- film-swap-week.sql and put-me-on.sql (for is_friend_of). Re-runnable.
--
-- Only totals leave the server, plus ratings from the caller's own friends. Strangers'
-- names and recommendations stay private.

-- One film's page: totals plus friends' ratings.
create or replace function public.get_title_stats(p_tmdb_id integer, p_media_type text)
returns jsonb
language sql
stable
security definer set search_path = public
as $$
  select jsonb_build_object(
    -- People who were put onto it (swap films are not someone putting you on).
    'put_on_count', (
      select count(distinct r.to_user_id)
      from public.recommendations r
      where r.tmdb_id = p_tmdb_id
        and r.media_type = p_media_type
        and r.film_swap_id is null
        and r.from_user_id <> r.to_user_id
    ),
    'top10_count', (
      select count(distinct ur.user_id)
      from public.user_rankings ur
      where ur.tmdb_id = p_tmdb_id
        and ur.media_type = p_media_type
        and ur.rank_position <= 10
    ),
    'rating_count', (
      select count(*) from public.title_ratings t
      where t.tmdb_id = p_tmdb_id and t.media_type = p_media_type
    ),
    'curator_avg', (
      select round(avg(t.rating_value), 1) from public.title_ratings t
      where t.tmdb_id = p_tmdb_id and t.media_type = p_media_type
    ),
    'friends', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'user_id', u.id,
                 'username', u.username,
                 'avatar_url', u.avatar_url,
                 'stars', t.rating_value,
                 'is_favorite', t.is_favorite
               )
               order by t.rating_value desc, t.rated_at desc
             )
      from public.title_ratings t
      join public.users u on u.id = t.user_id
      where t.tmdb_id = p_tmdb_id
        and t.media_type = p_media_type
        and t.user_id <> auth.uid()
        and public.is_friend_of(auth.uid(), t.user_id)
    ), '[]'::jsonb)
  )
  where auth.uid() is not null;
$$;

-- Search results: one short line per film. p_titles = [{"tmdb_id": 1, "media_type": "movie"}, ...]
create or replace function public.get_title_stats_batch(p_titles jsonb)
returns table (
  tmdb_id integer,
  media_type text,
  put_on_count bigint,
  top10_count bigint,
  friend_username text,
  friend_stars numeric
)
language sql
stable
security definer set search_path = public
as $$
  with wanted as (
    select distinct (x->>'tmdb_id')::int as tmdb_id, x->>'media_type' as media_type
    from jsonb_array_elements(case when jsonb_typeof(p_titles) = 'array' then p_titles else '[]'::jsonb end) x
    limit 40
  )
  select
    w.tmdb_id,
    w.media_type,
    (select count(distinct r.to_user_id) from public.recommendations r
      where r.tmdb_id = w.tmdb_id and r.media_type = w.media_type
        and r.film_swap_id is null and r.from_user_id <> r.to_user_id),
    (select count(distinct ur.user_id) from public.user_rankings ur
      where ur.tmdb_id = w.tmdb_id and ur.media_type = w.media_type and ur.rank_position <= 10),
    f.username,
    f.rating_value
  from wanted w
  left join lateral (
    select u.username, t.rating_value
    from public.title_ratings t
    join public.users u on u.id = t.user_id
    where t.tmdb_id = w.tmdb_id
      and t.media_type = w.media_type
      and t.user_id <> auth.uid()
      and public.is_friend_of(auth.uid(), t.user_id)
    order by t.rating_value desc, t.rated_at desc
    limit 1
  ) f on true
  where auth.uid() is not null;
$$;

-- Lobby: films people put each other on this week.
create or replace function public.get_now_showing(p_limit integer default 12)
returns table (tmdb_id integer, media_type text, put_on_count bigint)
language sql
stable
security definer set search_path = public
as $$
  select r.tmdb_id, r.media_type, count(distinct r.to_user_id) as put_on_count
  from public.recommendations r
  where r.created_at > now() - interval '7 days'
    and r.film_swap_id is null
    and r.from_user_id <> r.to_user_id
    and auth.uid() is not null
  group by r.tmdb_id, r.media_type
  order by put_on_count desc, max(r.created_at) desc
  limit least(greatest(coalesce(p_limit, 12), 1), 30);
$$;

-- Lobby: films in the most people's top 10s.
create or replace function public.get_most_top10(p_limit integer default 12)
returns table (tmdb_id integer, media_type text, top10_count bigint)
language sql
stable
security definer set search_path = public
as $$
  select ur.tmdb_id, ur.media_type, count(distinct ur.user_id) as top10_count
  from public.user_rankings ur
  where ur.rank_position <= 10
    and auth.uid() is not null
  group by ur.tmdb_id, ur.media_type
  order by top10_count desc, ur.tmdb_id
  limit least(greatest(coalesce(p_limit, 12), 1), 30);
$$;

revoke execute on function public.get_title_stats(integer, text) from public, anon;
revoke execute on function public.get_title_stats_batch(jsonb) from public, anon;
revoke execute on function public.get_now_showing(integer) from public, anon;
revoke execute on function public.get_most_top10(integer) from public, anon;
grant execute on function public.get_title_stats(integer, text) to authenticated;
grant execute on function public.get_title_stats_batch(jsonb) to authenticated;
grant execute on function public.get_now_showing(integer) to authenticated;
grant execute on function public.get_most_top10(integer) to authenticated;

create index if not exists recommendations_title_idx on public.recommendations (tmdb_id, media_type);
create index if not exists recommendations_created_idx on public.recommendations (created_at desc);
create index if not exists user_rankings_title_idx on public.user_rankings (tmdb_id, media_type) where rank_position <= 10;
create index if not exists title_ratings_title_idx on public.title_ratings (tmdb_id, media_type);
