-- Film swap fixes. Run after film-swap-week.sql and push-notifications.sql. Re-runnable.
--   * The week ends Sunday 00:00 in the joiner's time zone, and a match with under 3 days
--     left runs to the following Sunday (no more Saturday swaps that last minutes).
--   * You can meet the same person again once 8 weeks have passed.
--   * Stale queue entries drop after 7 days instead of 14.
--   * Skip a partner who hasn't touched the swap in 2 days.
--   * Rating or saving a swap film from the inbox counts as your response.
--   * Pushes for swap matches, responses and extra picks; no "put you on" push for
--     swap films you added to your own inbox.

-- Week end ----------------------------------------------------------------
create or replace function public.film_swap_week_end(p_tz text default null, p_at timestamptz default now())
returns timestamptz
language plpgsql
stable
as $$
declare
  tz text := coalesce(nullif(trim(p_tz), ''), 'UTC');
  local_day timestamp;
  week_end timestamptz;
begin
  begin
    local_day := date_trunc('day', p_at at time zone tz);
  exception when others then
    tz := 'UTC';
    local_day := date_trunc('day', p_at at time zone tz);
  end;

  -- Next Sunday 00:00 local; on a Sunday that is a full week away.
  week_end := (local_day + make_interval(days => 7 - extract(dow from local_day)::int)) at time zone tz;

  if week_end - p_at < interval '3 days' then
    week_end := week_end + interval '7 days';
  end if;

  return week_end;
end;
$$;

-- Matching ----------------------------------------------------------------
drop function if exists public.join_film_swap();

create or replace function public.join_film_swap(p_tz text default null)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_picks jsonb;
  partner uuid;
  partner_picks jsonb;
  swap_id uuid;
begin
  if me is null then
    raise exception 'Sign in to swap films.';
  end if;

  update public.film_swaps
  set status = 'expired'
  where status = 'active'
    and expires_at <= now();

  delete from public.film_swap_queue
  where joined_at < now() - interval '7 days';

  select id into swap_id
  from public.film_swaps
  where status = 'active'
    and (user_a = me or user_b = me)
  order by created_at desc
  limit 1;

  if swap_id is not null then
    return swap_id;
  end if;

  select swap_picks into my_picks from public.users where id = me;
  if my_picks is null or jsonb_array_length(my_picks) = 0 then
    raise exception 'Pick your favorite films before swapping.';
  end if;

  select q.user_id, u.swap_picks
  into partner, partner_picks
  from public.film_swap_queue q
  join public.users u on u.id = q.user_id
  where q.user_id <> me
    and jsonb_array_length(u.swap_picks) > 0
    and not exists (
      select 1 from public.film_swaps s
      where s.status = 'active'
        and (s.user_a = q.user_id or s.user_b = q.user_id)
    )
    -- Same pair again only after 8 weeks, so a small pool doesn't run dry.
    and not exists (
      select 1 from public.film_swaps s
      where ((s.user_a = me and s.user_b = q.user_id)
          or (s.user_b = me and s.user_a = q.user_id))
        and s.created_at > now() - interval '8 weeks'
    )
  order by q.joined_at desc
  limit 1
  for update of q skip locked;

  if partner is null then
    insert into public.film_swap_queue (user_id)
    values (me)
    on conflict (user_id) do update set joined_at = now();
    return null;
  end if;

  delete from public.film_swap_queue where user_id in (me, partner);

  insert into public.film_swaps (user_a, user_b, a_picks, b_picks, expires_at)
  values (partner, me, partner_picks, my_picks, public.film_swap_week_end(p_tz))
  returning id into swap_id;

  return swap_id;
end;
$$;

-- Skip a quiet partner ----------------------------------------------------
create or replace function public.skip_film_swap(p_swap_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  s public.film_swaps;
  partner_response jsonb;
  partner_selected jsonb;
begin
  select * into s from public.film_swaps where id = p_swap_id for update;

  if not found or (s.user_a <> me and s.user_b <> me) then
    raise exception 'That swap could not be found.';
  end if;

  if s.status <> 'active' or s.expires_at <= now() then
    return;
  end if;

  if s.user_a = me then
    partner_response := s.b_response;
    partner_selected := s.b_selected;
  else
    partner_response := s.a_response;
    partner_selected := s.a_selected;
  end if;

  if partner_response is not null or jsonb_array_length(coalesce(partner_selected, '[]'::jsonb)) > 0 then
    raise exception 'Your partner is already swapping.';
  end if;

  if s.created_at > now() - interval '2 days' then
    raise exception 'Give them 2 days before finding someone else.';
  end if;

  update public.film_swaps
  set status = 'expired', expires_at = now()
  where id = s.id;
end;
$$;

-- Inbox rating / saving counts as the response ----------------------------
-- Sets the caller's response only if they haven't responded yet. Quiet no-op when the
-- swap is closed, so the inbox never errors over it.
create or replace function public.respond_film_swap_if_open(p_swap_id uuid, p_response jsonb)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  s public.film_swaps;
begin
  select * into s from public.film_swaps where id = p_swap_id for update;

  if not found or (s.user_a <> me and s.user_b <> me) then
    return;
  end if;

  if s.status <> 'active' or s.expires_at <= now() then
    return;
  end if;

  if s.user_a = me and s.a_response is null then
    update public.film_swaps set a_response = p_response where id = s.id;
  elsif s.user_b = me and s.b_response is null then
    update public.film_swaps set b_response = p_response where id = s.id;
  else
    return;
  end if;

  update public.film_swaps
  set status = 'complete', completed_at = now()
  where id = s.id
    and a_response is not null
    and b_response is not null;
end;
$$;

revoke execute on function public.film_swap_week_end(text, timestamptz) from public, anon;
revoke execute on function public.join_film_swap(text) from public, anon;
revoke execute on function public.skip_film_swap(uuid) from public, anon;
revoke execute on function public.respond_film_swap_if_open(uuid, jsonb) from public, anon;
grant execute on function public.film_swap_week_end(text, timestamptz) to authenticated;
grant execute on function public.join_film_swap(text) to authenticated;
grant execute on function public.skip_film_swap(uuid) to authenticated;
grant execute on function public.respond_film_swap_if_open(uuid, jsonb) to authenticated;

-- Pushes ------------------------------------------------------------------
-- Swap films you add to your own inbox are not someone putting you on.
create or replace function private.push_recommendation()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_name text := coalesce(private.handle_of(new.from_user_id), 'Someone');
begin
  if new.to_user_id = new.from_user_id or new.film_swap_id is not null then
    return new;
  end if;

  perform private.send_push(
    new.to_user_id,
    'Recommendation Received',
    replace(
      private.pick_template(array[
        '{name} put you on.',
        '{name} isn''t gatekeeping.',
        '{name} thinks you need to see this.',
        '{name} said you''re not ready.',
        '{name} has a rec and it''s personal.',
        'You''ve been put on.',
        '{name} dropped something for you.'
      ], new.id::text),
      '{name}', v_name
    ),
    jsonb_build_object('type', 'received', 'recommendationId', new.id)
  );
  return new;
exception when others then
  raise warning 'recommendation push skipped: %', sqlerrm;
  return new;
end;
$$;

-- user_a was waiting in the queue; user_b just joined and is already looking at it.
create or replace function private.push_film_swap_match()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  perform private.send_push(
    new.user_a,
    'Film swap',
    'You''re matched with ' || coalesce(private.handle_of(new.user_b), 'someone') || '. Pick from their films.',
    jsonb_build_object('type', 'film_swap', 'swapId', new.id)
  );
  return new;
exception when others then
  raise warning 'film swap match push skipped: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists push_film_swap_match on public.film_swaps;
create trigger push_film_swap_match
  after insert on public.film_swaps
  for each row execute function private.push_film_swap_match();

create or replace function private.push_film_swap_update()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_from uuid;
  v_to uuid;
  v_response jsonb;
begin
  -- A response arrived from one side: tell the other.
  if old.a_response is null and new.a_response is not null then
    v_from := new.user_a; v_to := new.user_b; v_response := new.a_response;
  elsif old.b_response is null and new.b_response is not null then
    v_from := new.user_b; v_to := new.user_a; v_response := new.b_response;
  end if;

  if v_from is not null then
    perform private.send_push(
      v_to,
      'Film swap',
      case
        when coalesce((v_response->>'seen_all')::boolean, false)
          then coalesce(private.handle_of(v_from), 'Your partner') || ' has seen all your picks. Add 2 more.'
        when v_response->>'action' = 'rated'
          then coalesce(private.handle_of(v_from), 'Your partner') || ' rated ' || coalesce(v_response->>'title', 'your pick')
            || ' ' || coalesce(v_response->>'stars', '') || '★.'
        else coalesce(private.handle_of(v_from), 'Your partner') || ' saved ' || coalesce(v_response->>'title', 'your pick') || ' to watch.'
      end,
      jsonb_build_object('type', 'film_swap', 'swapId', new.id)
    );
  end if;

  -- Extra picks arrived.
  if jsonb_array_length(coalesce(old.a_extra_picks, '[]'::jsonb)) = 0
     and jsonb_array_length(coalesce(new.a_extra_picks, '[]'::jsonb)) > 0 then
    perform private.send_push(
      new.user_b,
      'Film swap',
      coalesce(private.handle_of(new.user_a), 'Your partner') || ' added more films for you.',
      jsonb_build_object('type', 'film_swap', 'swapId', new.id)
    );
  end if;

  if jsonb_array_length(coalesce(old.b_extra_picks, '[]'::jsonb)) = 0
     and jsonb_array_length(coalesce(new.b_extra_picks, '[]'::jsonb)) > 0 then
    perform private.send_push(
      new.user_a,
      'Film swap',
      coalesce(private.handle_of(new.user_b), 'Your partner') || ' added more films for you.',
      jsonb_build_object('type', 'film_swap', 'swapId', new.id)
    );
  end if;

  return new;
exception when others then
  raise warning 'film swap push skipped: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists push_film_swap_update on public.film_swaps;
create trigger push_film_swap_update
  after update on public.film_swaps
  for each row execute function private.push_film_swap_update();
