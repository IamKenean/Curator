-- Weekly Film Swaps (Sun → next Sun) + select partner picks into the inbox.
-- Run after onboarding-swaps.sql. Re-runnable.

-- Tag inbox recommendations that came from a swap.
alter table public.recommendations
  add column if not exists film_swap_id uuid references public.film_swaps(id) on delete set null;

create index if not exists recommendations_film_swap_idx
  on public.recommendations (film_swap_id)
  where film_swap_id is not null;

-- Which of the partner's picks each side chose for their inbox.
alter table public.film_swaps
  add column if not exists a_selected jsonb not null default '[]'::jsonb;
alter table public.film_swaps
  add column if not exists b_selected jsonb not null default '[]'::jsonb;

-- End of the current swap week: next Sunday 00:00 (UTC day).
-- On Sunday itself, that means *next* Sunday so the week still has a full run.
create or replace function public.next_film_swap_week_end(p_at timestamptz default now())
returns timestamptz
language sql
immutable
as $$
  select date_trunc('day', p_at)
    + make_interval(days => case
        when extract(dow from p_at)::int = 0 then 7
        else 7 - extract(dow from p_at)::int
      end);
$$;

create or replace function public.join_film_swap()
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
  week_end timestamptz := public.next_film_swap_week_end();
begin
  if me is null then
    raise exception 'Sign in to swap films.';
  end if;

  -- Close last week's swaps so everyone rematches, even if they never watched.
  update public.film_swaps
  set status = 'expired'
  where status = 'active'
    and expires_at <= now();

  delete from public.film_swap_queue
  where joined_at < now() - interval '14 days';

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
    and not exists (
      select 1 from public.film_swaps s
      where (s.user_a = me and s.user_b = q.user_id)
         or (s.user_b = me and s.user_a = q.user_id)
    )
  order by random()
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
  values (partner, me, partner_picks, my_picks, week_end)
  returning id into swap_id;

  return swap_id;
end;
$$;

-- Puts the caller's chosen partner picks into their inbox as recommendations
-- from the partner. Safe to call again; skips titles already pending for this swap.
create or replace function public.select_film_swap_inbox(p_swap_id uuid, p_picks jsonb)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  s public.film_swaps;
  partner uuid;
  partner_picks jsonb;
  allowed jsonb;
  pick jsonb;
  pick_id integer;
  pick_type text;
begin
  if me is null then
    raise exception 'Sign in to swap films.';
  end if;

  if jsonb_typeof(p_picks) <> 'array' or jsonb_array_length(p_picks) = 0 then
    raise exception 'Pick at least one film for your inbox.';
  end if;

  select * into s from public.film_swaps where id = p_swap_id for update;

  if not found or (s.user_a <> me and s.user_b <> me) then
    raise exception 'That swap could not be found.';
  end if;

  if s.status = 'expired' or s.expires_at <= now() then
    raise exception 'This swap week has closed.';
  end if;

  if s.user_a = me then
    partner := s.user_b;
    partner_picks := s.b_picks;
    allowed := coalesce(s.b_picks, '[]'::jsonb) || coalesce(s.b_extra_picks, '[]'::jsonb);
  else
    partner := s.user_a;
    partner_picks := s.a_picks;
    allowed := coalesce(s.a_picks, '[]'::jsonb) || coalesce(s.a_extra_picks, '[]'::jsonb);
  end if;

  for pick in select * from jsonb_array_elements(p_picks)
  loop
    pick_id := coalesce((pick->>'id')::int, (pick->>'tmdb_id')::int);
    pick_type := pick->>'media_type';

    if pick_id is null or pick_type is null then
      raise exception 'Each pick needs an id and media_type.';
    end if;

    if not exists (
      select 1
      from jsonb_array_elements(allowed) as a
      where (a->>'id')::int = pick_id
        and a->>'media_type' = pick_type
    ) then
      raise exception 'That film is not part of this swap.';
    end if;

    delete from public.recommendations
    where from_user_id = partner
      and to_user_id = me
      and tmdb_id = pick_id
      and media_type = pick_type
      and status = 'pending';

    insert into public.recommendations (
      from_user_id, to_user_id, tmdb_id, media_type, reason, status, film_swap_id
    )
    values (
      partner,
      me,
      pick_id,
      pick_type,
      'Film swap',
      'pending',
      s.id
    );
  end loop;

  if s.user_a = me then
    update public.film_swaps
    set a_selected = (
      select coalesce(jsonb_agg(elem), '[]'::jsonb)
      from (
        select distinct on ((elem->>'id'), (elem->>'media_type')) elem
        from jsonb_array_elements(coalesce(a_selected, '[]'::jsonb) || p_picks) as elem
        order by (elem->>'id'), (elem->>'media_type')
      ) deduped
    )
    where id = s.id;
  else
    update public.film_swaps
    set b_selected = (
      select coalesce(jsonb_agg(elem), '[]'::jsonb)
      from (
        select distinct on ((elem->>'id'), (elem->>'media_type')) elem
        from jsonb_array_elements(coalesce(b_selected, '[]'::jsonb) || p_picks) as elem
        order by (elem->>'id'), (elem->>'media_type')
      ) deduped
    )
    where id = s.id;
  end if;
end;
$$;

grant execute on function public.next_film_swap_week_end(timestamptz) to authenticated;
grant execute on function public.join_film_swap() to authenticated;
grant execute on function public.select_film_swap_inbox(uuid, jsonb) to authenticated;

-- Existing active swaps keep their old 72h expiry; new matches use the week end.
comment on function public.join_film_swap() is
  'Pairs two strangers for the current Sun–Sun swap week.';
comment on function public.select_film_swap_inbox(uuid, jsonb) is
  'Copies chosen partner picks into the caller inbox as swap-tagged recommendations.';
