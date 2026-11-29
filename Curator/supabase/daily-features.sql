-- Daily featured defaults: server-wide titles that appear in an all-time Top 3.
-- Used when Rec of the Week has no real submissions yet.
-- Requires: public.user_rankings, public.users

create or replace function public.get_server_top_rank_titles()
returns table (
  tmdb_id integer,
  media_type text,
  user_id uuid,
  username text,
  avatar_url text,
  rank_position integer
)
language sql
stable
security definer
set search_path = public
as $$
  select distinct on (ur.tmdb_id, ur.media_type)
    ur.tmdb_id,
    ur.media_type,
    ur.user_id,
    u.username,
    u.avatar_url,
    ur.rank_position
  from public.user_rankings ur
  join public.users u on u.id = ur.user_id
  where ur.list_type = 'all-time'
    and ur.rank_position between 1 and 3
  order by ur.tmdb_id, ur.media_type, ur.rank_position asc, ur.user_id;
$$;

grant execute on function public.get_server_top_rank_titles() to authenticated;
