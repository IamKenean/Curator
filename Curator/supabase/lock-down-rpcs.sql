-- Lock down security-definer RPCs (run once on existing databases, after every other file).
--
-- 1. User-scoped feed functions now refuse any p_user_id that is not the caller,
--    so nobody can read another person's friends' ratings, notes or rankings.
-- 2. Logged-out (anon) clients can no longer call any security-definer function.
--
-- Generated from the source files; fresh installs already get the same guards from them.

-- Refuses calls where the user id argument is not the signed-in caller.
-- Security-definer feed RPCs bypass row-level security, so each one checks this first.
create or replace function public.require_viewer(p_user_id uuid)
returns void
language plpgsql
stable
set search_path = public
as $$
begin
  if p_user_id is null or p_user_id is distinct from auth.uid() then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;
end;
$$;

grant execute on function public.require_viewer(uuid) to authenticated;

-- Drop before recreating: a live database may hold older versions with different
-- return columns, which "create or replace" refuses to change. Only other function
-- bodies call these (no views or policies), so nothing else depends on them.
-- Execute grants are restored by the block at the end of this file.
drop function if exists public.viewer_friend_ids(uuid);
drop function if exists public.get_friends_rated_highly(uuid, numeric);
drop function if exists public.get_high_trust_friends_picks(uuid);
drop function if exists public.get_home_feed_bundle(uuid);
drop function if exists public.get_new_from_friends(uuid);
drop function if exists public.get_taste_match_picks(uuid);
drop function if exists public.get_user_rating_count(uuid);
drop function if exists public.get_friends_top_10_picks(uuid);
drop function if exists public.get_rankings_arena_custom_lists(uuid);
drop function if exists public.get_rankings_arena_rankings(uuid);
drop function if exists public.get_put_me_on_leaderboard(uuid);

-- viewer_friend_ids (from home-feed.sql)
create or replace function public.viewer_friend_ids(viewer_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select public.require_viewer(viewer_id);
  select friend_id from public.friendships where user_id = viewer_id and status = 'accepted'
  union
  select user_id from public.friendships where friend_id = viewer_id and status = 'accepted';
$$;

-- get_friends_rated_highly (from home-feed.sql)
create or replace function public.get_friends_rated_highly(p_user_id uuid, p_min_rating numeric default 4)
returns table (
  tmdb_id integer,
  media_type text,
  avg_rating numeric,
  rating_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select public.require_viewer(p_user_id);
  select
    r.tmdb_id,
    r.media_type,
    round(avg(rt.rating_value)::numeric, 1) as avg_rating,
    count(*) as rating_count
  from public.ratings rt
  join public.recommendations r on r.id = rt.recommendation_id
  where rt.user_id in (select public.viewer_friend_ids(p_user_id))
    and r.to_user_id <> p_user_id
    and rt.rating_value >= p_min_rating
  group by r.tmdb_id, r.media_type
  order by avg(rt.rating_value) desc, count(*) desc
  limit 20;
$$;

-- get_high_trust_friends_picks (from home-feed.sql)
create or replace function public.get_high_trust_friends_picks(p_user_id uuid)
returns table (
  friend_id uuid,
  username text,
  avatar_url text,
  trust_score numeric,
  tmdb_id integer,
  media_type text,
  rating_value numeric,
  rated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select public.require_viewer(p_user_id);
  with top_friends as (
    select ts.friend_id, ts.score as trust_score
    from public.trust_scores ts
    where ts.user_id = p_user_id
    order by ts.score desc
    limit 5
  ),
  recent_picks as (
    select distinct on (source.user_id)
      source.user_id,
      source.tmdb_id,
      source.media_type,
      source.rating_value,
      source.rated_at
    from (
      select
        rt.user_id,
        r.tmdb_id,
        r.media_type,
        rt.rating_value,
        rt.rated_at
      from public.ratings rt
      join public.recommendations r on r.id = rt.recommendation_id
      where rt.user_id in (select friend_id from top_friends)

      union all

      select
        r.from_user_id as user_id,
        r.tmdb_id,
        r.media_type,
        coalesce(r.estimated_rating, 0) as rating_value,
        r.created_at as rated_at
      from public.recommendations r
      where r.from_user_id in (select friend_id from top_friends)
        and r.to_user_id = p_user_id
    ) source
    order by source.user_id, source.rated_at desc
  )
  select
    tf.friend_id,
    u.username,
    u.avatar_url,
    tf.trust_score,
    rp.tmdb_id,
    rp.media_type,
    rp.rating_value,
    rp.rated_at
  from top_friends tf
  join public.users u on u.id = tf.friend_id
  left join recent_picks rp on rp.user_id = tf.friend_id
  where rp.tmdb_id is not null
  order by tf.trust_score desc, rp.rated_at desc;
$$;

-- get_new_from_friends (from friend-reviews-feed.sql)
create or replace function public.get_new_from_friends(p_user_id uuid)
returns table (
  tmdb_id integer,
  media_type text,
  rating_value numeric,
  rated_at timestamptz,
  user_id uuid,
  username text,
  avatar_url text,
  notes text
)
language sql
stable
security definer
set search_path = public
as $$
  select public.require_viewer(p_user_id);

  select
    activity.tmdb_id,
    activity.media_type,
    activity.rating_value,
    activity.rated_at,
    activity.user_id,
    activity.username,
    activity.avatar_url,
    activity.notes
  from (
    select
      r.tmdb_id,
      r.media_type,
      rt.rating_value,
      rt.rated_at,
      u.id as user_id,
      u.username,
      u.avatar_url,
      rt.notes
    from public.ratings rt
    join public.recommendations r on r.id = rt.recommendation_id
    join public.users u on u.id = rt.user_id
    where rt.user_id in (select public.viewer_friend_ids(p_user_id))

    union all

    select
      r.tmdb_id,
      r.media_type,
      coalesce(r.estimated_rating, 0) as rating_value,
      r.created_at as rated_at,
      u.id as user_id,
      u.username,
      u.avatar_url,
      null::text as notes
    from public.recommendations r
    join public.users u on u.id = r.from_user_id
    where r.from_user_id in (select public.viewer_friend_ids(p_user_id))
      and r.to_user_id = p_user_id
      and r.status = 'pending'
  ) activity
  order by activity.rated_at desc
  limit 20;
$$;

-- get_taste_match_picks (from home-feed.sql)
create or replace function public.get_taste_match_picks(p_user_id uuid)
returns table (
  tmdb_id integer,
  media_type text,
  avg_rating numeric,
  match_score numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select public.require_viewer(p_user_id);
  with my_ratings as (
    select r.tmdb_id, r.media_type, rt.rating_value
    from public.ratings rt
    join public.recommendations r on r.id = rt.recommendation_id
    where rt.user_id = p_user_id
  ),
  taste_matches as (
    select
      rt.user_id,
      count(*) as overlap_count,
      avg(abs(rt.rating_value - mr.rating_value)) as avg_gap
    from public.ratings rt
    join public.recommendations r on r.id = rt.recommendation_id
    join my_ratings mr
      on mr.tmdb_id = r.tmdb_id
     and mr.media_type = r.media_type
    where rt.user_id <> p_user_id
    group by rt.user_id
    having count(*) >= 2 and avg(abs(rt.rating_value - mr.rating_value)) <= 1
    order by avg(abs(rt.rating_value - mr.rating_value)), count(*) desc
    limit 5
  ),
  my_titles as (
    select tmdb_id, media_type from my_ratings
  )
  select
    r.tmdb_id,
    r.media_type,
    round(avg(rt.rating_value)::numeric, 1) as avg_rating,
    round((1 - min(tm.avg_gap) / 4)::numeric, 2) as match_score
  from taste_matches tm
  join public.ratings rt on rt.user_id = tm.user_id
  join public.recommendations r on r.id = rt.recommendation_id
  where rt.rating_value >= 4
    and not exists (
      select 1
      from my_titles mt
      where mt.tmdb_id = r.tmdb_id
        and mt.media_type = r.media_type
    )
  group by r.tmdb_id, r.media_type
  order by match_score desc, avg(rt.rating_value) desc
  limit 20;
$$;

-- get_user_rating_count (from title-ratings.sql)
create or replace function public.get_user_rating_count(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select public.require_viewer(p_user_id);

  select count(distinct (tmdb_id, media_type))::integer from (
    select r.tmdb_id, r.media_type
    from public.ratings rt
    join public.recommendations r on r.id = rt.recommendation_id
    where rt.user_id = p_user_id
    union
    select tmdb_id, media_type
    from public.title_ratings
    where user_id = p_user_id
  ) rated;
$$;

-- get_friends_top_10_picks (from ranking-list-types.sql)
create or replace function public.get_friends_top_10_picks(p_user_id uuid)
returns table (
  tmdb_id integer,
  media_type text,
  friend_id uuid,
  username text,
  avatar_url text,
  rank_position integer
)
language sql
stable
security definer
set search_path = public
as $$
  select public.require_viewer(p_user_id);

  select
    ur.tmdb_id,
    ur.media_type,
    ur.user_id as friend_id,
    u.username,
    u.avatar_url,
    ur.rank_position
  from public.user_rankings ur
  join public.users u on u.id = ur.user_id
  where ur.user_id in (select public.viewer_friend_ids(p_user_id))
    and ur.list_type = 'all-time'
    and ur.rank_position <= 10
    and not exists (
      select 1
      from public.user_rankings mine
      where mine.user_id = p_user_id
        and mine.list_type = 'all-time'
        and mine.tmdb_id = ur.tmdb_id
        and mine.media_type = ur.media_type
    )
  order by ur.rank_position asc, u.username asc
  limit 40;
$$;

-- get_rankings_arena_custom_lists (from rankings-arena.sql)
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

-- get_rankings_arena_rankings (from rankings-arena.sql)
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

-- get_put_me_on_leaderboard (from put-me-on-leaderboard.sql)
create or replace function public.get_put_me_on_leaderboard(p_user_id uuid)
returns table (
  friend_id uuid,
  username text,
  avatar_url text,
  trust_score numeric,
  response_count bigint,
  responses_to_you bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select public.require_viewer(p_user_id);

  select
    friend_user.id as friend_id,
    friend_user.username,
    friend_user.avatar_url,
    coalesce(ts.score, 0) as trust_score,
    coalesce(resp.response_count, 0) as response_count,
    coalesce(yours.responses_to_you, 0) as responses_to_you
  from (
    select distinct
      case
        when f.user_id = p_user_id then f.friend_id
        else f.user_id
      end as friend_id
    from public.friendships f
    where f.status = 'accepted'
      and (f.user_id = p_user_id or f.friend_id = p_user_id)
  ) accepted
  join public.users friend_user on friend_user.id = accepted.friend_id
  left join public.trust_scores ts
    on ts.user_id = p_user_id
    and ts.friend_id = accepted.friend_id
  left join (
    select response.from_user_id, count(*)::bigint as response_count
    from public.put_me_on_responses response
    group by response.from_user_id
  ) resp on resp.from_user_id = accepted.friend_id
  left join (
    select response.from_user_id, count(*)::bigint as responses_to_you
    from public.put_me_on_responses response
    join public.put_me_on_requests request on request.id = response.request_id
    where request.owner_id = p_user_id
    group by response.from_user_id
  ) yours on yours.from_user_id = accepted.friend_id
  where coalesce(ts.score, 0) > 0
     or coalesce(resp.response_count, 0) > 0
     or coalesce(yours.responses_to_you, 0) > 0
  order by coalesce(ts.score, 0) desc, coalesce(resp.response_count, 0) desc
  limit 20;
$$;

-- get_home_feed_bundle (from home-feed.sql). Last, because it calls the functions above.
create or replace function public.get_home_feed_bundle(p_user_id uuid)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select public.require_viewer(p_user_id);
  select json_build_object(
    'friends_rated_highly', coalesce((
      select json_agg(row_to_json(section))
      from get_friends_rated_highly(p_user_id) as section
    ), '[]'::json),
    'popular_this_week', coalesce((
      select json_agg(row_to_json(section))
      from get_curator_popular_this_week() as section
    ), '[]'::json),
    'new_from_friends', coalesce((
      select json_agg(row_to_json(section))
      from get_new_from_friends(p_user_id) as section
    ), '[]'::json),
    'high_trust_friends', coalesce((
      select json_agg(row_to_json(section))
      from get_high_trust_friends_picks(p_user_id) as section
    ), '[]'::json),
    'trusted_recommenders', coalesce((
      select json_agg(row_to_json(section))
      from get_trusted_recommender_picks() as section
    ), '[]'::json),
    'taste_matches', coalesce((
      select json_agg(row_to_json(section))
      from get_taste_match_picks(p_user_id) as section
    ), '[]'::json),
    'friends_top_10', coalesce((
      select json_agg(row_to_json(section))
      from get_friends_top_10_picks(p_user_id) as section
    ), '[]'::json)
  );
$$;

-- Revoke the default PUBLIC/anon execute grant on every security-definer function
-- in public (trigger functions excluded), and keep access for signed-in users.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and p.prorettype <> 'trigger'::regtype
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end;
$$;
