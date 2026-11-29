-- DEV ONLY: helpers for testing Film Swaps with test accounts or the swap bot below.
-- Run after onboarding-swaps.sql. Don't run this on a production database:
-- dev_reset_film_swaps deletes swaps the partner can see too.

drop function if exists public.leave_film_swap();

-- Clears every swap involving the caller so two test accounts can be paired again.
create or replace function public.dev_reset_film_swaps()
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  delete from public.film_swap_queue where user_id = me;
  delete from public.film_swaps where user_a = me or user_b = me;
end;
$$;

grant execute on function public.dev_reset_film_swaps() to authenticated;

-- Swap bot ------------------------------------------------------------------
-- A fake stranger (@curator_swapbot) so the whole loop can be tested solo:
-- match with it, have it answer your picks, have it reply to your Put Me On
-- request, or enter "curator_swapbot" on the "Who sent you?" step.

do $$
declare
  bot uuid := '00000000-0000-4000-8000-00000000b075';
begin
  if not exists (select 1 from auth.users where id = bot) then
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    )
    values (
      bot, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'swapbot@curator.dev', '', now(),
      '{"provider":"email","providers":["email"]}', '{"username":"curator_swapbot"}', now(), now(),
      '', '', '', ''
    );
  end if;

  insert into public.users (id, username)
  values (bot, 'curator_swapbot')
  on conflict (id) do nothing;

  update public.users
  set onboarded_at = coalesce(onboarded_at, now()),
      bio = 'Test stranger for Film Swaps.'
  where id = bot;
end;
$$;

-- Puts the bot in the pool with the given picks and clears any history between
-- it and the caller, so the caller's next join pairs them.
create or replace function public.dev_queue_swap_bot(p_picks jsonb)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  bot uuid := '00000000-0000-4000-8000-00000000b075';
begin
  if jsonb_typeof(p_picks) <> 'array' or jsonb_array_length(p_picks) = 0 then
    raise exception 'The bot needs at least one pick.';
  end if;

  update public.users set swap_picks = p_picks where id = bot;

  delete from public.film_swaps
  where (user_a = bot or user_b = bot) and status = 'active';

  -- Any leftover swap of the caller's (even a finished one they haven't
  -- dismissed) would be shown instead of joining, so clear them all.
  delete from public.film_swaps
  where user_a = me or user_b = me;

  delete from public.film_swap_queue where user_id = me;

  insert into public.film_swap_queue (user_id)
  values (bot)
  on conflict (user_id) do update set joined_at = now();
end;
$$;

-- The bot answers the caller's picks in their live swap with it.
-- p_mode: 'rate' (rates your first pick 4★), 'save' (saves it), 'seen_all'
-- (rates it and says it's seen all three, so you get asked for 2 more).
create or replace function public.dev_swap_bot_respond(p_mode text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  bot uuid := '00000000-0000-4000-8000-00000000b075';
  s public.film_swaps;
  my_picks jsonb;
  pick jsonb;
  response jsonb;
begin
  select * into s
  from public.film_swaps
  where status = 'active'
    and ((user_a = me and user_b = bot) or (user_a = bot and user_b = me))
  order by created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'No live swap with the bot. Tap "Match bot" first.';
  end if;

  my_picks := case when s.user_a = me then s.a_picks else s.b_picks end;
  pick := my_picks->0;

  response := jsonb_build_object(
    'tmdb_id', (pick->>'id')::int,
    'media_type', pick->>'media_type',
    'title', pick->>'title',
    'poster_path', pick->'poster_path',
    'action', case when p_mode = 'save' then 'saved' else 'rated' end,
    'stars', case when p_mode = 'save' then null else 4 end,
    'seen_all', p_mode = 'seen_all'
  );

  if s.user_a = bot then
    update public.film_swaps set a_response = response where id = s.id;
  else
    update public.film_swaps set b_response = response where id = s.id;
  end if;

  update public.film_swaps
  set status = 'complete', completed_at = now()
  where id = s.id
    and a_response is not null
    and b_response is not null;
end;
$$;

-- The bot recommends a film on the caller's newest live Put Me On request.
create or replace function public.dev_swap_bot_reply_put_me_on(p_tmdb_id integer, p_media_type text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  bot uuid := '00000000-0000-4000-8000-00000000b075';
  request_id uuid;
begin
  select id into request_id
  from public.put_me_on_requests
  where owner_id = me and expires_at > now()
  order by created_at desc
  limit 1;

  if request_id is null then
    raise exception 'You have no live Put Me On request. Finish onboarding to post one.';
  end if;

  insert into public.put_me_on_responses (request_id, from_user_id, tmdb_id, media_type)
  values (request_id, bot, p_tmdb_id, p_media_type);
end;
$$;

grant execute on function public.dev_queue_swap_bot(jsonb) to authenticated;
grant execute on function public.dev_swap_bot_respond(text) to authenticated;
grant execute on function public.dev_swap_bot_reply_put_me_on(integer, text) to authenticated;
