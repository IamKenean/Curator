-- Expose rating notes on the friends activity feed.
-- Run after home-feed.sql on existing projects.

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

grant execute on function public.get_new_from_friends(uuid) to authenticated;
