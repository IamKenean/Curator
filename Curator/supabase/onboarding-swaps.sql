-- First-run onboarding, app-wide Put Me On requests, and stranger Film Swaps.
-- Run after schema.sql, put-me-on.sql, and title-ratings.sql.

-- Onboarding --------------------------------------------------------------

-- Null means the user has not finished onboarding yet. Existing users start null
-- on purpose so everyone sees the new flow once.
alter table public.users add column if not exists onboarded_at timestamptz;
alter table public.users add column if not exists swap_picks jsonb not null default '[]'::jsonb;

-- App-wide Put Me On ------------------------------------------------------

alter table public.put_me_on_requests drop constraint if exists put_me_on_requests_audience_check;
alter table public.put_me_on_requests add constraint put_me_on_requests_audience_check
  check (audience in ('all_friends', 'selected', 'public'));

-- security definer: the response count must skip RLS, because the responses read policy calls this
-- function again (stack depth limit exceeded once a request has an answer).
create or replace function public.can_view_put_me_on_request(viewer uuid, request public.put_me_on_requests)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select
    viewer = request.owner_id
    or (
      request.expires_at > now()
      and (
        select count(*)
        from public.put_me_on_responses response
        where response.request_id = request.id
      ) < 4
      and (
        request.audience = 'public'
        or (
          public.is_friend_of(viewer, request.owner_id)
          and (
            request.audience = 'all_friends'
            or viewer = any(request.friend_ids)
          )
        )
      )
    );
$$;

drop policy if exists "Friends can respond to put me on requests" on public.put_me_on_responses;
drop policy if exists "Users can respond to visible put me on requests" on public.put_me_on_responses;
create policy "Users can respond to visible put me on requests"
  on public.put_me_on_responses for insert
  to authenticated
  with check (
    auth.uid() = from_user_id
    and exists (
      select 1
      from public.put_me_on_requests r
      where r.id = request_id
        and r.owner_id <> auth.uid()
        and public.can_view_put_me_on_request(auth.uid(), r)
    )
  );

-- One answer per film per request. A trigger, because a policy that reads this table recurses.
create or replace function public.refuse_duplicate_put_me_on_film()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.put_me_on_responses
    where request_id = new.request_id and tmdb_id = new.tmdb_id and media_type = new.media_type
  ) then
    raise exception 'Someone already put them on that film' using errcode = '23505';
  end if;
  return new;
end;
$$;

drop trigger if exists refuse_duplicate_put_me_on_film on public.put_me_on_responses;
create trigger refuse_duplicate_put_me_on_film
before insert on public.put_me_on_responses
for each row execute function public.refuse_duplicate_put_me_on_film();

-- Film Swaps --------------------------------------------------------------
-- Two strangers are paired at random for a Sun→Sun week. Each selects partner
-- picks into their inbox, responds (rate one / save one), and rates when
-- watched. If someone has seen all of their partner's picks, the partner can
-- add 2 more. At week flip, active swaps expire and everyone rematches.
-- Fresh DBs: also run film-swap-week.sql for week expiry + inbox select.

create table if not exists public.film_swap_queue (
  user_id uuid primary key references public.users(id) on delete cascade,
  joined_at timestamptz not null default now()
);

create table if not exists public.film_swaps (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.users(id) on delete cascade,
  user_b uuid not null references public.users(id) on delete cascade,
  a_picks jsonb not null default '[]'::jsonb,
  b_picks jsonb not null default '[]'::jsonb,
  -- Each response is what that user did with the *partner's* picks.
  a_response jsonb,
  b_response jsonb,
  -- Extra picks that user adds for the partner when the partner has seen everything.
  a_extra_picks jsonb not null default '[]'::jsonb,
  b_extra_picks jsonb not null default '[]'::jsonb,
  status text not null default 'active' check (status in ('active', 'complete', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (date_trunc('day', now()) + make_interval(days => case when extract(dow from now())::int = 0 then 7 else 7 - extract(dow from now())::int end)),
  completed_at timestamptz,
  constraint film_swaps_not_self check (user_a <> user_b)
);

create index if not exists film_swaps_user_a_idx on public.film_swaps (user_a, created_at desc);
create index if not exists film_swaps_user_b_idx on public.film_swaps (user_b, created_at desc);
create index if not exists film_swaps_active_idx on public.film_swaps (status, expires_at);

alter table public.film_swap_queue enable row level security;
alter table public.film_swaps enable row level security;

drop policy if exists "Users can read own swap queue entry" on public.film_swap_queue;
create policy "Users can read own swap queue entry"
  on public.film_swap_queue for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Swap participants can read swaps" on public.film_swaps;
create policy "Swap participants can read swaps"
  on public.film_swaps for select
  to authenticated
  using (auth.uid() = user_a or auth.uid() = user_b);

-- Writes go through the security definer functions below only.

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

  insert into public.film_swaps (user_a, user_b, a_picks, b_picks)
  values (partner, me, partner_picks, my_picks)
  returning id into swap_id;

  return swap_id;
end;
$$;

create or replace function public.respond_film_swap(p_swap_id uuid, p_response jsonb)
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
    raise exception 'That swap could not be found.';
  end if;

  if s.status <> 'active' or s.expires_at <= now() then
    raise exception 'This swap has closed.';
  end if;

  if s.user_a = me then
    update public.film_swaps set a_response = p_response where id = s.id;
  else
    update public.film_swaps set b_response = p_response where id = s.id;
  end if;

  update public.film_swaps
  set status = 'complete', completed_at = now()
  where id = s.id
    and a_response is not null
    and b_response is not null;
end;
$$;

create or replace function public.add_film_swap_extra_picks(p_swap_id uuid, p_picks jsonb)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  s public.film_swaps;
  partner_response jsonb;
begin
  select * into s from public.film_swaps where id = p_swap_id for update;

  if not found or (s.user_a <> me and s.user_b <> me) then
    raise exception 'That swap could not be found.';
  end if;

  if s.status = 'expired' then
    raise exception 'This swap has closed.';
  end if;

  partner_response := case when s.user_a = me then s.b_response else s.a_response end;
  if coalesce((partner_response->>'seen_all')::boolean, false) = false then
    raise exception 'Your partner has not asked for more picks.';
  end if;

  if jsonb_typeof(p_picks) <> 'array' or jsonb_array_length(p_picks) = 0 or jsonb_array_length(p_picks) > 2 then
    raise exception 'Add 1 or 2 extra picks.';
  end if;

  if s.user_a = me then
    update public.film_swaps set a_extra_picks = p_picks where id = s.id;
  else
    update public.film_swaps set b_extra_picks = p_picks where id = s.id;
  end if;
end;
$$;

grant execute on function public.join_film_swap() to authenticated;
grant execute on function public.respond_film_swap(uuid, jsonb) to authenticated;
grant execute on function public.add_film_swap_extra_picks(uuid, jsonb) to authenticated;
