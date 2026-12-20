-- Put Me On friend leaderboards: trust, response volume, responses to your requests.
-- Run after put-me-on.sql and schema.sql (trust_scores).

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

grant execute on function public.get_put_me_on_leaderboard(uuid) to authenticated;
