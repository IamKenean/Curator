-- Report and block (App Store guideline 1.2: user-generated content).
--
-- Blocking removes any friendship between the two people and stops new friendships,
-- recommendations and Put Me On replies between them, enforced here so it holds even
-- for calls that bypass the app. Reports land in content_reports for review: someone
-- has to act on them within 24 hours (remove the content, block or delete the user).

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.users(id) on delete cascade,
  blocked_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

alter table public.user_blocks enable row level security;

drop policy if exists "Users can see who they blocked" on public.user_blocks;
create policy "Users can see who they blocked"
on public.user_blocks for select
to authenticated
using (blocker_id = auth.uid());

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.users(id) on delete set null default auth.uid(),
  reported_user_id uuid references public.users(id) on delete set null,
  content_type text not null check (
    content_type in ('user', 'put_me_on_request', 'review', 'recommendation', 'list', 'ranking', 'weekly_pick', 'swap')
  ),
  content_id text,
  content_excerpt text check (char_length(content_excerpt) <= 500),
  reason text not null check (reason in ('spam', 'harassment', 'hate', 'sexual', 'violence', 'other')),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at timestamptz not null default now()
);

-- For databases made before weekly picks and swaps could be reported.
alter table public.content_reports drop constraint if exists content_reports_content_type_check;
alter table public.content_reports add constraint content_reports_content_type_check check (
  content_type in ('user', 'put_me_on_request', 'review', 'recommendation', 'list', 'ranking', 'weekly_pick', 'swap')
);

create index if not exists content_reports_open_idx on public.content_reports (created_at) where status = 'open';

alter table public.content_reports enable row level security;

drop policy if exists "Users can file reports" on public.content_reports;
create policy "Users can file reports"
on public.content_reports for insert
to authenticated
with check (reporter_id = auth.uid() and status = 'open');

drop policy if exists "Users can see their own reports" on public.content_reports;
create policy "Users can see their own reports"
on public.content_reports for select
to authenticated
using (reporter_id = auth.uid());

create or replace function public.block_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if p_user_id is null or p_user_id = me then
    raise exception 'Choose someone else to block' using errcode = '22023';
  end if;

  insert into public.user_blocks (blocker_id, blocked_id)
  values (me, p_user_id)
  on conflict do nothing;

  delete from public.friendships
  where (user_id = me and friend_id = p_user_id)
     or (user_id = p_user_id and friend_id = me);
end;
$$;

create or replace function public.unblock_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  delete from public.user_blocks
  where blocker_id = auth.uid() and blocked_id = p_user_id;
end;
$$;

revoke execute on function public.block_user(uuid) from public, anon;
revoke execute on function public.unblock_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;

-- Refuse new interactions between two people when either has blocked the other.
create or replace function public.refuse_blocked_interaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  a uuid;
  b uuid;
begin
  if tg_table_name = 'friendships' then
    a := new.user_id;
    b := new.friend_id;
  elsif tg_table_name = 'recommendations' then
    a := new.from_user_id;
    b := new.to_user_id;
  elsif tg_table_name = 'put_me_on_responses' then
    a := new.from_user_id;
    select owner_id into b from public.put_me_on_requests where id = new.request_id;
  end if;

  if a is not null and b is not null and exists (
    select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  ) then
    raise exception 'This person isn''t available' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists refuse_blocked_friendship on public.friendships;
create trigger refuse_blocked_friendship
before insert on public.friendships
for each row execute function public.refuse_blocked_interaction();

drop trigger if exists refuse_blocked_recommendation on public.recommendations;
create trigger refuse_blocked_recommendation
before insert on public.recommendations
for each row execute function public.refuse_blocked_interaction();

drop trigger if exists refuse_blocked_put_me_on_response on public.put_me_on_responses;
create trigger refuse_blocked_put_me_on_response
before insert on public.put_me_on_responses
for each row execute function public.refuse_blocked_interaction();
