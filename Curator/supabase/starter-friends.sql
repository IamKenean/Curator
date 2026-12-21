-- Starter friends: someone with no friends yet gets the most active people on Curator
-- added for them, so their feed isn't empty on day one.
-- Run this in the Supabase SQL editor after schema.sql, instant-friends.sql,
-- title-ratings.sql and moderation.sql.

create or replace function public.add_starter_friends(p_limit int default 8)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  added int := 0;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;

  -- Only for people with no friends at all; never tops anyone up.
  if exists (
    select 1 from friendships where user_id = me or friend_id = me
  ) then
    return 0;
  end if;

  with activity as (
    select u.id,
      (select count(*) from recommendations r
        where r.from_user_id = u.id and r.created_at > now() - interval '90 days')
      + (select count(*) from title_ratings t where t.user_id = u.id) as score,
      u.created_at
    from users u
    where u.id <> me
      and u.username is distinct from 'curator_swapbot'
      and not exists (
        select 1 from user_blocks b
        where (b.blocker_id = me and b.blocked_id = u.id)
           or (b.blocker_id = u.id and b.blocked_id = me)
      )
  ),
  picked as (
    select id from activity
    order by score desc, created_at desc
    limit greatest(1, least(coalesce(p_limit, 8), 20))
  )
  insert into friendships (user_id, friend_id, status)
  select me, id, 'accepted' from picked
  on conflict do nothing;

  get diagnostics added = row_count;
  return added;
end;
$$;

revoke execute on function public.add_starter_friends(int) from public, anon;
grant execute on function public.add_starter_friends(int) to authenticated;
