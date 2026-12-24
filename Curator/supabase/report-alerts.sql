-- Push an alert to the moderators' phones when someone files a report.
-- Run any time after push-notifications.sql. Safe to run more than once.
--
-- The app promises a review within 24 hours, so someone has to be told. Pick who, once
-- (they need the app signed in with notifications on):
--
--   insert into private.moderators (user_id)
--   select id from public.users where username = 'YOUR_USERNAME'
--   on conflict do nothing;
--
-- Handling a report, in the SQL Editor:
--   1. See what's open, oldest first:
--        select r.created_at, r.id, r.reason, r.content_type, u.username, r.reported_user_id,
--               r.content_id, r.content_excerpt
--        from public.content_reports r left join public.users u on u.id = r.reported_user_id
--        where r.status = 'open' order by r.created_at;
--   2. Remove the post, or ban the person under Authentication > Users.
--   3. Close it ('actioned', or 'dismissed' if nothing was wrong):
--        update public.content_reports set status = 'actioned' where id = 'REPORT_ID';

create table if not exists private.moderators (
  user_id uuid primary key references public.users(id) on delete cascade
);
alter table private.moderators enable row level security;

-- Sends directly instead of through send_push, which stays quiet between blocked people and after
-- 20 pushes a day: someone who blocked a moderator must still be able to reach them with a report.
create or replace function private.push_report()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_tokens text[];
  v_messages jsonb;
  v_request_id bigint;
  v_body text;
begin
  -- No excerpt and no reporter: this shows on a lock screen.
  v_body := initcap(new.reason) || ': '
    || case new.content_type
         when 'user' then 'profile'
         when 'put_me_on_request' then 'Put Me On request'
         when 'recommendation' then 'pick'
         when 'weekly_pick' then 'weekly pick'
         else new.content_type
       end
    || coalesce(' by ' || private.handle_of(new.reported_user_id), '')
    || '. Review it within 24 hours.';

  select array_agg(t.token order by t.token),
         jsonb_agg(
           jsonb_build_object(
             'to', t.token,
             'title', 'New report',
             'body', v_body,
             'data', jsonb_build_object('type', 'report', 'reportId', new.id, 'fromUserId', new.reported_user_id),
             'sound', 'default'
           )
           order by t.token
         )
  into v_tokens, v_messages
  from public.push_tokens t
  join private.moderators m on m.user_id = t.user_id;

  if v_tokens is null then
    return new;
  end if;

  select net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := v_messages,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json')
  ) into v_request_id;

  insert into private.push_sends (request_id, tokens) values (v_request_id, v_tokens)
  on conflict (request_id) do nothing;
  return new;
exception when others then
  -- A failed alert must never lose the report.
  raise warning 'report alert skipped: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists push_report on public.content_reports;
create trigger push_report
  after insert on public.content_reports
  for each row execute function private.push_report();

-- Who gets alerts. No rows means nobody does; 0 phones means that person won't hear about reports.
select u.username, count(t.token) as phones
from private.moderators m
join public.users u on u.id = m.user_id
left join public.push_tokens t on t.user_id = m.user_id
group by u.username;
