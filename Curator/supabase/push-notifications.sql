-- Server push notifications through Expo's push service.
-- Run after moderation.sql and before lock-down-rpcs.sql. Safe to run more than once.
--
-- The app registers each phone's Expo push token here. Database triggers send a push when:
--   * a friend sends you a recommendation
--   * a friend posts a Put Me On request aimed at you (unless you turned those off)
--   * a friend answers your Put Me On request
--   * someone adds you as a friend
-- Sending goes through pg_net (built into Supabase), so nothing else needs deploying.
-- Tokens Expo reports as no longer registered are removed on the next send.

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end $$;

-- Internal helpers live outside public: lock-down-rpcs.sql opens every security-definer
-- function in public to signed-in users, and nobody should be able to call "send a push".
create schema if not exists private;
revoke all on schema private from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on schema private from anon, authenticated';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Tokens and preferences

create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  platform text,
  updated_at timestamptz not null default now()
);

create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;

-- Read your own tokens only. Writes go through the two functions below.
drop policy if exists "Users read own push tokens" on public.push_tokens;
create policy "Users read own push tokens"
  on public.push_tokens for select
  to authenticated
  using (user_id = auth.uid());

revoke insert, update, delete on public.push_tokens from anon, authenticated;

alter table public.users
  add column if not exists push_put_me_on boolean not null default true;

-- Register this phone for the signed-in user. A phone that switches accounts moves to the new one.
create or replace function public.register_push_token(p_token text, p_platform text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[^]]+\]$' then
    raise exception 'Invalid push token' using errcode = '22023';
  end if;

  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), p_platform, now())
  on conflict (token) do update
    set user_id = excluded.user_id,
        platform = excluded.platform,
        updated_at = now();
end;
$$;

-- Stop pushes to this phone (sign-out). Only removes the caller's own token.
create or replace function public.unregister_push_token(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
end;
$$;

revoke execute on function public.register_push_token(text, text) from public;
revoke execute on function public.unregister_push_token(text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.register_push_token(text, text) from anon';
    execute 'revoke execute on function public.unregister_push_token(text) from anon';
    execute 'grant execute on function public.register_push_token(text, text) to authenticated';
    execute 'grant execute on function public.unregister_push_token(text) to authenticated';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Sending

-- Each send remembers which tokens it went to, so Expo's answer can be matched back to them.
create table if not exists private.push_sends (
  request_id bigint primary key,
  tokens text[] not null,
  created_at timestamptz not null default now()
);

-- Remove tokens Expo said are no longer registered (app deleted, permission revoked).
create or replace function private.prune_push_tokens()
returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  sent record;
  answer jsonb;
  i integer;
begin
  for sent in
    select s.request_id, s.tokens, r.status_code, r.content
    from private.push_sends s
    join net._http_response r on r.id = s.request_id
  loop
    if sent.status_code = 200 then
      begin
        answer := sent.content::jsonb -> 'data';
        for i in 1 .. coalesce(array_length(sent.tokens, 1), 0) loop
          if answer -> (i - 1) -> 'details' ->> 'error' = 'DeviceNotRegistered' then
            delete from public.push_tokens where token = sent.tokens[i];
          end if;
        end loop;
      exception when others then
        null;
      end;
    end if;
    delete from private.push_sends where request_id = sent.request_id;
  end loop;

  -- pg_net forgets responses after a few hours; don't keep sends it will never answer.
  delete from private.push_sends where created_at < now() - interval '1 day';
end;
$$;

-- Send one push to every phone a user has registered. Never raises: a failed push must not
-- undo the recommendation, request or friendship that triggered it.
create or replace function private.send_push(p_user_id uuid, p_title text, p_body text, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_tokens text[];
  v_messages jsonb;
  v_request_id bigint;
begin
  begin
    perform private.prune_push_tokens();
  exception when others then
    null;
  end;

  select array_agg(token order by token) into v_tokens
  from public.push_tokens
  where user_id = p_user_id;

  if v_tokens is null then
    return;
  end if;

  select jsonb_agg(
           jsonb_build_object(
             'to', t,
             'title', p_title,
             'body', p_body,
             'data', coalesce(p_data, '{}'::jsonb),
             'sound', 'default'
           )
           order by t
         )
  into v_messages
  from unnest(v_tokens) as t;

  select net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := v_messages,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json')
  ) into v_request_id;

  insert into private.push_sends (request_id, tokens) values (v_request_id, v_tokens)
  on conflict (request_id) do nothing;
exception when others then
  raise warning 'push to % skipped: %', p_user_id, sqlerrm;
end;
$$;

-- Same choice of wording every time for the same row, varied across rows.
create or replace function private.pick_template(p_templates text[], p_seed text)
returns text
language sql
immutable
as $$
  select p_templates[1 + (abs(hashtext(p_seed)::bigint) % array_length(p_templates, 1))::int];
$$;

create or replace function private.handle_of(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce('@' || nullif(trim(username), ''), 'A friend') from public.users where id = p_user_id;
$$;

-- ---------------------------------------------------------------------------
-- Triggers

-- A friend sent you a recommendation.
create or replace function private.push_recommendation()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_name text := coalesce(private.handle_of(new.from_user_id), 'Someone');
begin
  if new.to_user_id = new.from_user_id then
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

drop trigger if exists push_recommendation on public.recommendations;
create trigger push_recommendation
  after insert on public.recommendations
  for each row execute function private.push_recommendation();

-- A friend posted a Put Me On request aimed at you.
create or replace function private.push_put_me_on_request()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_name text := private.handle_of(new.owner_id);
  v_prompt text := trim(new.prompt);
  v_body text;
  v_recipient uuid;
begin
  if char_length(v_prompt) > 48 then
    v_prompt := left(v_prompt, 45) || '...';
  end if;

  v_body := replace(
    replace(
      private.pick_template(array[
        '{name} is looking for a rec.',
        '{name} wants to be put on.',
        '{name} asked: "{prompt}"',
        'Your friend {name} needs a pick.',
        '{name} opened a Put Me On request.'
      ], new.id::text),
      '{name}', coalesce(v_name, 'A friend')
    ),
    '{prompt}', coalesce(v_prompt, 'something new')
  );

  for v_recipient in
    select f.friend_user
    from (
      select case when fr.user_id = new.owner_id then fr.friend_id else fr.user_id end as friend_user
      from public.friendships fr
      where fr.status = 'accepted'
        and (fr.user_id = new.owner_id or fr.friend_id = new.owner_id)
    ) f
    join public.users u on u.id = f.friend_user and u.push_put_me_on
    where f.friend_user <> new.owner_id
      and (new.audience = 'all_friends' or f.friend_user = any (new.friend_ids))
  loop
    perform private.send_push(
      v_recipient,
      'Put Me On request',
      v_body,
      jsonb_build_object('type', 'put_me_on_request', 'requestId', new.id, 'fromUserId', new.owner_id)
    );
  end loop;
  return new;
exception when others then
  raise warning 'put me on request push skipped: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists push_put_me_on_request on public.put_me_on_requests;
create trigger push_put_me_on_request
  after insert on public.put_me_on_requests
  for each row execute function private.push_put_me_on_request();

-- A friend answered your Put Me On request.
create or replace function private.push_put_me_on_response()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_owner uuid;
  v_prompt text;
begin
  select owner_id, trim(prompt) into v_owner, v_prompt
  from public.put_me_on_requests
  where id = new.request_id;

  if v_owner is null or v_owner = new.from_user_id then
    return new;
  end if;

  if char_length(v_prompt) > 48 then
    v_prompt := left(v_prompt, 45) || '...';
  end if;

  perform private.send_push(
    v_owner,
    'New answer',
    coalesce(private.handle_of(new.from_user_id), 'A friend') || ' answered "' || coalesce(v_prompt, 'your request') || '".',
    jsonb_build_object('type', 'put_me_on_response', 'requestId', new.request_id, 'fromUserId', new.from_user_id)
  );
  return new;
exception when others then
  raise warning 'put me on response push skipped: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists push_put_me_on_response on public.put_me_on_responses;
create trigger push_put_me_on_response
  after insert on public.put_me_on_responses
  for each row execute function private.push_put_me_on_response();

-- Someone added you as a friend (adding is instant: the row is written as accepted).
create or replace function private.push_new_friend()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if new.status <> 'accepted' then
    return new;
  end if;

  perform private.send_push(
    new.friend_id,
    'New friend',
    coalesce(private.handle_of(new.user_id), 'Someone') || ' added you as a friend.',
    jsonb_build_object('type', 'new_friend', 'fromUserId', new.user_id)
  );
  return new;
exception when others then
  raise warning 'new friend push skipped: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists push_new_friend on public.friendships;
create trigger push_new_friend
  after insert on public.friendships
  for each row execute function private.push_new_friend();
