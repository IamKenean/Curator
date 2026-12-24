-- Release hardening. Run LAST, and again after re-running any older file (schema.sql and
-- fix-auth.sql re-grant update on every table, which undoes part of this). Re-runnable.
-- All or nothing: if it stops with an error, nothing was changed.
-- The last statement prints a checklist; every row should say ok = true.
--
-- Signed-in app calls have an auth.uid(). The SQL editor, seeds and recalculate-trust.sql do not,
-- so the limits, filter and computed values below leave those alone.

begin;

-- Stop early, naming every earlier file still to run (in order), if a table or column is missing.
do $$
declare
  missing text;
begin
  select string_agg(file, ', ' order by first_n) into missing
  from (
    select file, min(n) as first_n
    from (values
      (1, 'public.calibration_events', 'id', 'calibration-events.sql'),
      (2, 'public.title_ratings', 'source', 'title-ratings.sql'),
      (3, 'public.curator_lists', 'tags', 'lists.sql'),
      (4, 'public.user_rankings', 'list_type', 'ranking-list-types.sql'),
      (5, 'public.user_ranking_lists', 'name', 'custom-ranking-lists.sql'),
      (6, 'public.published_rankings', 'films_snapshot', 'published-rankings.sql'),
      (7, 'public.ranking_prompts', 'created_by', 'rankings-arena.sql'),
      (8, 'public.rec_of_week_votes', 'submission_id', 'rec-of-week.sql'),
      (9, 'public.rec_of_week_submissions', 'backdrop_path', 'rec-of-week-still.sql'),
      (10, 'public.recommendations', 'estimated_rating', 'rating-upgrade.sql'),
      (11, 'public.ratings', 'notes', 'rating-upgrade.sql'),
      (12, 'public.ratings', 'is_favorite', 'rating-upgrade.sql'),
      (13, 'public.recommendations', 'sender_rating', 'sender-rating-upgrade.sql'),
      (14, 'public.users', 'swap_picks', 'onboarding-swaps.sql'),
      (15, 'public.film_swaps', 'b_extra_picks', 'onboarding-swaps.sql'),
      (16, 'public.recommendations', 'film_swap_id', 'film-swap-week.sql'),
      (17, 'public.film_swaps', 'b_selected', 'film-swap-week.sql'),
      (18, 'public.user_blocks', 'blocked_id', 'moderation.sql'),
      (19, 'private.push_sends', 'tokens', 'push-notifications.sql'),
      (21, 'public.users', 'profile_backdrops', 'profile-backdrops.sql'),
      (22, 'public.quote_requests', 'user_id', 'quote-requests.sql')
    ) as need(n, tbl, col, file)
    where not exists (
      select 1 from pg_attribute a
      where a.attrelid = to_regclass(need.tbl) and a.attname = need.col and not a.attisdropped
    )
    group by file
    union all
    select 'film-swap-fixes.sql', 20
    where to_regprocedure('public.film_swap_week_end(text, timestamptz)') is null
  ) files;

  if missing is not null then
    raise exception 'Nothing was changed. Run these files from supabase/ first, in this order: %. Then lock-down-rpcs.sql, then this file again.', missing;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Helpers

-- Functions that policies call. A schema the API does not expose, so nobody can ask it
-- "who has blocked me?" directly.
create schema if not exists guard;
revoke all on schema guard from public;
grant usage on schema guard to authenticated;

-- People who blocked the caller.
create or replace function guard.blocker_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select blocker_id from public.user_blocks where blocked_id = auth.uid();
$$;

-- People on either side of a block with the caller.
create or replace function guard.hidden_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select blocker_id from public.user_blocks where blocked_id = auth.uid()
  union
  select blocked_id from public.user_blocks where blocker_id = auth.uid();
$$;

-- You can recommend to a friend, or to someone whose Put Me On request you answered with that
-- film (public requests come from strangers).
create or replace function guard.can_recommend(p_to uuid, p_tmdb_id integer, p_media_type text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.user_id = auth.uid() and f.friend_id = p_to)
        or (f.friend_id = auth.uid() and f.user_id = p_to))
  ) or exists (
    select 1
    from public.put_me_on_responses a
    join public.put_me_on_requests r on r.id = a.request_id
    where a.from_user_id = auth.uid()
      and r.owner_id = p_to
      and a.tmdb_id = p_tmdb_id
      and a.media_type = p_media_type
  );
$$;

revoke execute on all functions in schema guard from public;
grant execute on all functions in schema guard to authenticated;

create or replace function private.is_blocked_pair(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

-- ---------------------------------------------------------------------------
-- Friendships and recommendations: only `status` can change after a row is written.

revoke update on public.friendships from anon, authenticated;
grant update (status) on public.friendships to authenticated;

revoke update on public.recommendations from anon, authenticated;
grant update (status) on public.recommendations to authenticated;

drop trigger if exists refuse_blocked_friendship on public.friendships;
create trigger refuse_blocked_friendship
before insert or update on public.friendships
for each row execute function public.refuse_blocked_interaction();

-- Swap recommendations are written by select_film_swap_inbox, never by the client.
drop policy if exists "Users can send recommendations" on public.recommendations;
create policy "Users can send recommendations"
  on public.recommendations for insert
  to authenticated
  with check (
    auth.uid() = from_user_id
    and status = 'pending'
    and film_swap_id is null
    and (to_user_id = auth.uid() or guard.can_recommend(to_user_id, tmdb_id, media_type))
  );

-- ---------------------------------------------------------------------------
-- Trust scores: always the server's own calculation, whatever the client sends.

-- p_skip leaves one recommendation out, which gives the score from before it was rated.
create or replace function private.trust_between(
  p_user uuid, p_friend uuid, p_skip uuid default null, out score numeric, out total integer
)
language sql stable security definer set search_path = ''
as $$
  select
    round(avg(greatest(0::numeric, 1 - abs(r.estimated_rating - rt.rating_value) / 4)), 3),
    count(*)::integer
  from public.recommendations r
  join public.ratings rt on rt.recommendation_id = r.id and rt.user_id = r.to_user_id
  where r.to_user_id = p_user
    and r.from_user_id = p_friend
    and r.estimated_rating is not null
    and r.id is distinct from p_skip;
$$;

create or replace function private.compute_trust_score()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  select t.score, t.total into new.score, new.total_recs
  from private.trust_between(new.user_id, new.friend_id) t;
  if new.score is null then
    return null; -- nothing rated between them yet, so there is no score to save
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists compute_trust_score on public.trust_scores;
create trigger compute_trust_score
before insert or update on public.trust_scores
for each row execute function private.compute_trust_score();

-- ---------------------------------------------------------------------------
-- Journal: a client names the recommendation; every other value comes from the real rating.
-- Installed versions of the app insert both rows themselves, so inserting stays allowed.

create or replace function private.fill_calibration_event()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  rec public.recommendations;
  rated public.ratings;
begin
  if me is null then
    return new;
  end if;

  select * into rec from public.recommendations where id = new.recommendation_id and to_user_id = me;
  if not found then
    raise exception 'Only the person who received a recommendation can log it' using errcode = '42501';
  end if;
  select * into rated from public.ratings where recommendation_id = rec.id and user_id = me;
  if not found then
    raise exception 'Rate the recommendation first' using errcode = '42501';
  end if;

  if new.event_type = 'received' then
    new.viewer_user_id := rec.to_user_id;
    new.friend_user_id := rec.from_user_id;
    new.notes := rated.notes;
  else
    new.viewer_user_id := rec.from_user_id;
    new.friend_user_id := rec.to_user_id;
    new.notes := null;
    if private.is_blocked_pair(rec.from_user_id, rec.to_user_id) then
      return null;
    end if;
  end if;

  -- Already logged (finish_rating below, or a retry): keep the first one.
  if exists (
    select 1 from public.calibration_events e
    where e.recommendation_id = rec.id
      and e.viewer_user_id = new.viewer_user_id
      and e.event_type = new.event_type
  ) then
    return null;
  end if;

  new.tmdb_id := rec.tmdb_id;
  new.media_type := rec.media_type;
  new.estimated_rating := rec.estimated_rating;
  new.reason := rec.reason;
  new.actual_rating := rated.rating_value;
  new.is_favorite := rated.is_favorite;
  new.rated_at := rated.rated_at;
  new.rec_accuracy := coalesce(
    round(greatest(0::numeric, 1 - abs(rec.estimated_rating - rated.rating_value) / 4), 3), 0);
  new.trust_before := (private.trust_between(rec.to_user_id, rec.from_user_id, rec.id)).score;
  new.trust_after := coalesce((private.trust_between(rec.to_user_id, rec.from_user_id)).score, 0);
  new.trust_delta_percent := round((new.trust_after - coalesce(new.trust_before, 0)) * 100)::integer;
  return new;
end;
$$;

drop trigger if exists fill_calibration_event on public.calibration_events;
create trigger fill_calibration_event
before insert on public.calibration_events
for each row execute function private.fill_calibration_event();

drop policy if exists "Authenticated users can insert calibration events" on public.calibration_events;
drop policy if exists "Recipients can log their rated recommendations" on public.calibration_events;
create policy "Recipients can log their rated recommendations"
  on public.calibration_events for insert
  to authenticated
  with check (
    exists (
      select 1 from public.recommendations r
      where r.id = recommendation_id and r.to_user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete their own calibration events" on public.calibration_events;
create policy "Users can delete their own calibration events"
  on public.calibration_events for delete
  to authenticated
  using (viewer_user_id = auth.uid());
grant delete on public.calibration_events to authenticated;

-- ---------------------------------------------------------------------------
-- Film swap answers: a film from the partner's picks, under the title stored with that pick.

-- Null when the answer isn't valid.
create or replace function private.clean_swap_response(p_response jsonb, p_picks jsonb)
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object(
    'tmdb_id', pick->'id',
    'media_type', pick->'media_type',
    'title', left(coalesce(pick->>'title', 'your pick'), 200),
    'poster_path', pick->'poster_path',
    'action', p_response->>'action',
    'stars', case when p_response->>'action' = 'rated' then p_response->'stars' else 'null'::jsonb end,
    'seen_all', coalesce(p_response->>'seen_all', '') = 'true'
  )
  from jsonb_array_elements(p_picks) as pick
  where pick->>'id' = p_response->>'tmdb_id'
    and pick->>'media_type' = p_response->>'media_type'
    and (
      p_response->>'action' = 'saved'
      or (p_response->>'action' = 'rated' and p_response->>'stars' ~ '^(0\.5|[1-4](\.[05])?|5(\.0)?)$')
    )
  limit 1;
$$;

create or replace function public.respond_film_swap(p_swap_id uuid, p_response jsonb)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  s public.film_swaps;
  answer jsonb;
begin
  select * into s from public.film_swaps where id = p_swap_id for update;

  if not found or (s.user_a <> me and s.user_b <> me) then
    raise exception 'That swap could not be found.';
  end if;

  if s.status <> 'active' or s.expires_at <= now() then
    raise exception 'This swap has closed.';
  end if;

  answer := private.clean_swap_response(
    p_response,
    case when s.user_a = me then s.b_picks || s.b_extra_picks else s.a_picks || s.a_extra_picks end
  );
  if answer is null then
    raise exception 'That film is not part of this swap.';
  end if;

  if s.user_a = me then
    update public.film_swaps set a_response = answer where id = s.id;
  else
    update public.film_swaps set b_response = answer where id = s.id;
  end if;

  update public.film_swaps
  set status = 'complete', completed_at = now()
  where id = s.id
    and a_response is not null
    and b_response is not null;
end;
$$;

-- From the inbox: the same, but a quiet no-op when already answered, closed or not valid.
create or replace function public.respond_film_swap_if_open(p_swap_id uuid, p_response jsonb)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  s public.film_swaps;
  answer jsonb;
begin
  select * into s from public.film_swaps where id = p_swap_id for update;

  if not found or (s.user_a <> me and s.user_b <> me)
     or s.status <> 'active' or s.expires_at <= now()
     or (case when s.user_a = me then s.a_response else s.b_response end) is not null then
    return;
  end if;

  answer := private.clean_swap_response(
    p_response,
    case when s.user_a = me then s.b_picks || s.b_extra_picks else s.a_picks || s.a_extra_picks end
  );
  if answer is not null then
    perform public.respond_film_swap(p_swap_id, answer);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rating a recommendation: everything that follows from it is saved with it or not at all.
-- The app still makes these calls afterwards; they now change nothing.

create or replace function private.finish_rating()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  rec public.recommendations;
begin
  if auth.uid() is null then
    return new;
  end if;

  update public.recommendations set status = 'watched' where id = new.recommendation_id
  returning * into rec;

  insert into public.title_ratings (user_id, tmdb_id, media_type, rating_value, is_favorite, source, rated_at)
  values (new.user_id, rec.tmdb_id, rec.media_type, new.rating_value, new.is_favorite, 'rec', new.rated_at)
  on conflict (user_id, tmdb_id, media_type) do update
  set rating_value = excluded.rating_value, is_favorite = excluded.is_favorite,
      source = excluded.source, rated_at = excluded.rated_at;

  if rec.film_swap_id is not null then
    perform public.respond_film_swap_if_open(rec.film_swap_id, jsonb_build_object(
      'tmdb_id', rec.tmdb_id, 'media_type', rec.media_type, 'action', 'rated', 'stars', new.rating_value));
  end if;

  -- compute_trust_score and fill_calibration_event supply the real values.
  insert into public.trust_scores (user_id, friend_id) values (rec.to_user_id, rec.from_user_id)
  on conflict (user_id, friend_id) do update set updated_at = now();

  insert into public.calibration_events (recommendation_id, event_type)
  values (rec.id, 'received'), (rec.id, 'sent_response');

  return new;
end;
$$;

drop trigger if exists finish_rating on public.ratings;
create trigger finish_rating
after insert on public.ratings
for each row execute function private.finish_rating();

-- ---------------------------------------------------------------------------
-- Daily limits. Counted here rather than from the tables, so deleting rows doesn't reset them.

create table if not exists private.usage_counts (
  user_id uuid not null references public.users(id) on delete cascade,
  action text not null,
  day date not null,
  used integer not null default 1,
  primary key (user_id, action, day)
);

-- Count one use today; false once past the limit.
create or replace function private.count_use(p_user uuid, p_action text, p_limit integer)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_used integer;
begin
  delete from private.usage_counts where user_id = p_user and day < current_date - 1;
  insert into private.usage_counts as c (user_id, action, day) values (p_user, p_action, current_date)
  on conflict (user_id, action, day) do update set used = c.used + 1
  returning c.used into v_used;
  return v_used <= p_limit;
end;
$$;

-- Arguments: the column holding the person acting, and how many rows they may add a day.
create or replace function private.limit_daily_inserts()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if to_jsonb(new)->>tg_argv[0] = auth.uid()::text then
    if not private.count_use(auth.uid(), tg_table_name, tg_argv[1]::integer) then
      raise exception 'You''ve reached today''s limit for this. Try again tomorrow.';
    end if;
  end if;
  return new;
end;
$$;

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('recommendations', 'from_user_id', 100),
      ('friendships', 'user_id', 50),
      ('put_me_on_requests', 'owner_id', 10),
      ('put_me_on_responses', 'from_user_id', 50),
      ('content_reports', 'reporter_id', 30),
      ('curator_lists', 'owner_id', 30),
      ('user_ranking_lists', 'user_id', 30)
    ) as v(tbl, actor, per_day)
  loop
    execute format('drop trigger if exists limit_daily_inserts on public.%I', t.tbl);
    execute format(
      'create trigger limit_daily_inserts before insert on public.%I
       for each row execute function private.limit_daily_inserts(%L, %L)', t.tbl, t.actor, t.per_day);
  end loop;
end $$;

-- send_push from push-notifications.sql, plus: nothing between blocked people, and at most 20
-- pushes a day from one person to another.
create or replace function private.send_push(p_user_id uuid, p_title text, p_body text, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  me uuid := auth.uid();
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

  if me is not null then
    if private.is_blocked_pair(me, p_user_id) or not private.count_use(me, 'push:' || p_user_id, 20) then
      return;
    end if;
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

-- ---------------------------------------------------------------------------
-- Text filter: a short list of slurs and threats. Add patterns here and re-run the file.
-- \m and \M are word edges, so "raccoon", "spicy" and "snigger" pass.

create or replace function private.has_banned_text(p_text text)
returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(
    translate(lower(p_text), '0134$@5_', 'oieasas ') ~ (
      '(?<!s)nigg+er|\mnigg+a[sz]?\M|fagg+ot|\mfags?\M|\mkikes?\M|\mspics?\M|\mchinks?\M|\mgooks?\M'
      '|\mcoons?\M|\mpakis?\M|wetback|towelhead|raghead|\mtrann(y|ies)\M|\mretard(s|ed)?\M'
      '|\mkys\M|kill (yourself|urself)|gas the jews|\mrape you\M'
    ), false);
$$;

-- Arguments: the text columns to check; "column.key" reads inside a json column.
create or replace function private.refuse_banned_text()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  field text;
  v_new text;
begin
  if auth.uid() is null then
    return new;
  end if;
  foreach field in array tg_argv loop
    v_new := to_jsonb(new) #>> string_to_array(field, '.');
    if (tg_op = 'INSERT' or v_new is distinct from to_jsonb(old) #>> string_to_array(field, '.'))
       and private.has_banned_text(v_new) then
      raise exception 'That wording isn''t allowed on Curator. Please change it and try again.';
    end if;
  end loop;
  return new;
end;
$$;

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('users', '''username'', ''bio'', ''profile_backdrops.quote'', ''profile_backdrops.quoteTranslation'''),
      ('recommendations', '''reason'''),
      ('ratings', '''notes'''),
      ('put_me_on_requests', '''prompt'', ''genres'''),
      ('rec_of_week_submissions', '''pitch'''),
      ('curator_lists', '''name'', ''description'', ''tags'''),
      ('user_ranking_lists', '''name'''),
      ('published_rankings', '''title''')
    ) as v(tbl, fields)
  loop
    execute format('drop trigger if exists refuse_banned_text on public.%I', t.tbl);
    execute format(
      'create trigger refuse_banned_text before insert or update on public.%I
       for each row execute function private.refuse_banned_text(%s)', t.tbl, t.fields);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Usernames: a-z, 0-9 and _, 2 to 24 characters. Checked only when a name changes, so an
-- older name that doesn't fit never blocks someone from saving the rest of their profile.

create or replace function private.check_username()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or (tg_op = 'UPDATE' and new.username is not distinct from old.username) then
    return new;
  end if;
  new.username := lower(btrim(new.username));
  if new.username !~ '^[a-z0-9_]{2,24}$' then
    raise exception 'Usernames use letters, numbers and _ only, 2 to 24 characters.';
  end if;
  return new;
end;
$$;

drop trigger if exists check_username on public.users;
create trigger check_username
before insert or update on public.users
for each row execute function private.check_username();

-- Sign-up: no name, or one that isn't allowed, gets curator_xxxxxxxx. Never the email.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_name text := left(regexp_replace(lower(coalesce(new.raw_user_meta_data->>'username', '')), '[^a-z0-9_]', '', 'g'), 24);
begin
  if char_length(v_name) < 2 or private.has_banned_text(v_name) then
    v_name := 'curator_' || left(replace(new.id::text, '-', ''), 12);
  end if;

  insert into public.users (id, username, avatar_url, created_at)
  values (new.id, v_name, null, now())
  on conflict (id) do nothing;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Size limits. Added without checking old rows, then checked: a table with an old row over the
-- limit keeps it, and the checklist at the end names the limit.

do $$
declare
  c record;
begin
  for c in
    select * from (values
      ('users', 'limit_avatar_url', 'char_length(avatar_url) <= 1000'),
      ('users', 'limit_favorite_film', 'char_length(concat(favorite_film_title, favorite_film_year, favorite_film_poster_path)) <= 700'),
      ('users', 'limit_swap_picks', 'char_length(swap_picks::text) <= 20000'),
      ('users', 'limit_profile_backdrops', 'char_length(profile_backdrops::text) <= 8000'),
      ('put_me_on_requests', 'limit_prompt', 'char_length(prompt) <= 500'),
      ('put_me_on_requests', 'limit_friend_ids', 'cardinality(friend_ids) <= 1000'),
      ('put_me_on_requests', 'limit_genres', 'char_length(genres::text) <= 1000'),
      ('put_me_on_requests', 'limit_example_films', 'char_length(example_films::text) <= 20000'),
      ('curator_lists', 'limit_name', 'char_length(name) <= 80'),
      ('curator_lists', 'limit_description', 'char_length(description) <= 280'),
      ('curator_lists', 'limit_tags', 'char_length(tags::text) <= 1000'),
      ('curator_lists', 'limit_entries', 'char_length(entries::text) <= 500000'),
      ('user_ranking_lists', 'limit_name', 'char_length(name) <= 80'),
      ('user_rankings', 'limit_list_type', 'char_length(list_type) <= 100'),
      ('published_rankings', 'limit_title', 'char_length(title) <= 160'),
      ('published_rankings', 'limit_films_snapshot', 'char_length(films_snapshot::text) <= 20000'),
      ('rec_of_week_submissions', 'limit_backdrop_path', 'char_length(backdrop_path) <= 200'),
      ('film_swaps', 'limit_picks', 'char_length(concat(a_picks, b_picks, a_extra_picks, b_extra_picks, a_selected, b_selected)) <= 200000')
    ) as v(tbl, name, rule)
  loop
    execute format('alter table public.%I drop constraint if exists %I', c.tbl, c.name);
    execute format('alter table public.%I add constraint %I check (%s) not valid', c.tbl, c.name, c.rule);
    begin
      execute format('alter table public.%I validate constraint %I', c.tbl, c.name);
    exception when check_violation then
      raise notice '% on % has older rows over the limit', c.name, c.tbl;
    end;
  end loop;
end $$;

drop policy if exists "Users can create put me on requests" on public.put_me_on_requests;
create policy "Users can create put me on requests"
  on public.put_me_on_requests for insert
  to authenticated
  with check (auth.uid() = owner_id and expires_at <= now() + interval '31 days');

-- ---------------------------------------------------------------------------
-- Blocks, everywhere people can come across each other

-- Someone who blocked you disappears. You still see people you blocked, so you can unblock them.
drop policy if exists "Users are readable by authenticated users" on public.users;
create policy "Users are readable by authenticated users"
  on public.users for select
  to authenticated
  using (id not in (select guard.blocker_ids()));

drop policy if exists "Published rankings readable" on public.published_rankings;
create policy "Published rankings readable"
  on public.published_rankings for select
  to authenticated
  using (auth.uid() = user_id or (is_published and user_id not in (select guard.hidden_ids())));

drop policy if exists "Curator lists readable" on public.curator_lists;
create policy "Curator lists readable"
  on public.curator_lists for select
  to authenticated
  using (
    public.can_view_curator_list(auth.uid(), curator_lists)
    and owner_id not in (select guard.hidden_ids())
  );

-- From onboarding-swaps.sql, plus the block check.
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
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = viewer and b.blocked_id = request.owner_id)
           or (b.blocker_id = request.owner_id and b.blocked_id = viewer)
      )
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

-- From published-rankings.sql, plus the block check.
create or replace function public.get_published_rankings(p_query text default null)
returns table (
  id uuid,
  user_id uuid,
  username text,
  avatar_url text,
  list_type text,
  title text,
  featured boolean,
  featured_by_curator boolean,
  curator_sort_order integer,
  published_at timestamptz,
  films jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select
    pr.id,
    pr.user_id,
    u.username,
    u.avatar_url,
    pr.list_type,
    pr.title,
    pr.featured,
    pr.featured_by_curator,
    pr.curator_sort_order,
    pr.published_at,
    pr.films_snapshot
  from public.published_rankings pr
  join public.users u on u.id = pr.user_id
  where pr.is_published = true
    and pr.user_id not in (select guard.hidden_ids())
    and (
      p_query is null
      or btrim(p_query) = ''
      or pr.search_text like '%' || lower(btrim(p_query)) || '%'
    )
  order by
    pr.featured_by_curator desc,
    pr.curator_sort_order asc,
    pr.featured desc,
    pr.published_at desc
  limit 100;
$$;

-- From film-swap-fixes.sql, plus the block check on who can be matched.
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
    and not private.is_blocked_pair(me, q.user_id)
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

-- Blocking your current swap partner ends the swap.
create or replace function private.end_blocked_swap()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.film_swaps
  set status = 'expired', expires_at = now()
  where status = 'active'
    and ((user_a = new.blocker_id and user_b = new.blocked_id)
      or (user_a = new.blocked_id and user_b = new.blocker_id));
  return new;
end;
$$;

drop trigger if exists end_blocked_swap on public.user_blocks;
create trigger end_blocked_swap
after insert on public.user_blocks
for each row execute function private.end_blocked_swap();

-- ---------------------------------------------------------------------------
-- Rec of the Week: this week only, no votes for yourself, and you see votes only on picks you
-- can see. The app's week key is its local Monday written as a UTC date, hence the slack.

drop policy if exists "Users can post weekly submission" on public.rec_of_week_submissions;
create policy "Users can post weekly submission"
  on public.rec_of_week_submissions for insert
  to authenticated
  with check (auth.uid() = user_id and week_start between current_date - 7 and current_date + 1);

drop policy if exists "Users can update weekly submission" on public.rec_of_week_submissions;
create policy "Users can update weekly submission"
  on public.rec_of_week_submissions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and week_start between current_date - 7 and current_date + 1);

drop policy if exists "Rec of week votes readable" on public.rec_of_week_votes;
create policy "Rec of week votes readable"
  on public.rec_of_week_votes for select
  to authenticated
  using (
    auth.uid() = voter_id
    or exists (select 1 from public.rec_of_week_submissions s where s.id = submission_id)
  );

drop policy if exists "Users can insert weekly vote" on public.rec_of_week_votes;
create policy "Users can insert weekly vote"
  on public.rec_of_week_votes for insert
  to authenticated
  with check (
    auth.uid() = voter_id
    and rec_of_week_votes.week_start between current_date - 7 and current_date + 1
    and exists (
      select 1 from public.rec_of_week_submissions s
      where s.id = submission_id
        and s.week_start = rec_of_week_votes.week_start
        and s.user_id <> auth.uid()
    )
  );

drop policy if exists "Users can update weekly vote" on public.rec_of_week_votes;
create policy "Users can update weekly vote"
  on public.rec_of_week_votes for update
  to authenticated
  using (auth.uid() = voter_id)
  with check (
    auth.uid() = voter_id
    and rec_of_week_votes.week_start between current_date - 7 and current_date + 1
    and exists (
      select 1 from public.rec_of_week_submissions s
      where s.id = submission_id
        and s.week_start = rec_of_week_votes.week_start
        and s.user_id <> auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Avatars: photos only, 10 MB at most, and no listing other people's files. Avatar links keep
-- working, because a public bucket serves files by address without this policy.

update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
where id = 'avatars';

drop policy if exists "Avatar images are publicly readable" on storage.objects;
drop policy if exists "Users can list their own avatar files" on storage.objects;
create policy "Users can list their own avatar files"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- Profile totals: someone's real counts without exposing their recommendations.

create or replace function public.get_profile_stats(p_user_id uuid)
returns table (sent integer, responses integer, rated integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from recommendations where from_user_id = p_user_id)::integer,
    (select count(*) from recommendations where from_user_id = p_user_id and status = 'watched')::integer,
    (select count(*) from (
      select r.tmdb_id, r.media_type
      from ratings rt join recommendations r on r.id = rt.recommendation_id
      where rt.user_id = p_user_id
      union
      select tmdb_id, media_type from recommendations
      where from_user_id = p_user_id and sender_rating is not null
    ) films)::integer
  where p_user_id not in (select guard.blocker_ids());
$$;

revoke execute on function public.get_profile_stats(uuid) from public, anon;
revoke execute on function public.join_film_swap(text) from public, anon;
grant execute on function public.get_profile_stats(uuid) to authenticated;
grant execute on function public.join_film_swap(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Indexes for lookups and cascading deletes

create index if not exists trust_scores_friend_idx on public.trust_scores (friend_id);
create index if not exists put_me_on_responses_from_idx on public.put_me_on_responses (from_user_id);
create index if not exists calibration_events_friend_user_idx on public.calibration_events (friend_user_id);
create index if not exists rec_of_week_votes_submission_idx on public.rec_of_week_votes (submission_id);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);
create index if not exists content_reports_reporter_idx on public.content_reports (reporter_id);
create index if not exists content_reports_reported_idx on public.content_reports (reported_user_id);
create index if not exists quote_requests_user_idx on public.quote_requests (user_id);
create index if not exists ranking_prompts_created_by_idx on public.ranking_prompts (created_by);

commit;

-- Checklist (reads only). Every row should say true.
select 'friendships and recommendations: only status can change' as "check",
  not has_table_privilege('authenticated', 'public.friendships', 'update')
  and not has_table_privilege('authenticated', 'public.recommendations', 'update') as ok
union all
select 'journal: no policy lets everyone insert',
  not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'calibration_events' and with_check = 'true')
union all
select 'journal: no entries that don''t match a real rating (false = look for forged rows)',
  not exists (
    select 1 from public.calibration_events e
    join public.recommendations r on r.id = e.recommendation_id
    left join public.ratings rt on rt.recommendation_id = r.id
    where rt.id is null
       or rt.rating_value <> e.actual_rating
       or array[e.viewer_user_id, e.friend_user_id] <>
          case e.event_type when 'received' then array[r.to_user_id, r.from_user_id] else array[r.from_user_id, r.to_user_id] end
  )
union all
select 'avatars: photo types and size limited',
  exists (select 1 from storage.buckets where id = 'avatars' and file_size_limit is not null and allowed_mime_types is not null)
union all
select 'no testing-only dev_ functions on this database',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'dev\_%')
union all
select 'signed-out visitors can''t run privileged functions',
  not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('anon', p.oid, 'execute')
  )
union all
select 'size limits: older rows all fit' || coalesce(' (over: ' || string_agg(conrelid::regclass || '.' || conname, ', ') || ')', ''),
  count(*) = 0
from pg_constraint where conname like 'limit\_%' and not convalidated;
