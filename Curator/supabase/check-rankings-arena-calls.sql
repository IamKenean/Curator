-- Read-only: makes the same calls the Rankings tab makes, signed in as one user.
-- 1. Put your Curator username on the line marked USERNAME (case doesn't matter).
-- 2. Run it. It ends with rollback, so nothing is changed.
-- If a call fails, the editor shows that error: that's what the app is hitting.
begin;

do $$
declare
  v_name text := 'USERNAME';
  v_id uuid;
begin
  select u.id into v_id from public.users u where lower(u.username) = lower(trim(v_name));
  if v_id is null then
    raise exception 'No Curator user named "%". Check the username on the USERNAME line.', v_name;
  end if;
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_id::text, true);
end $$;

set local role authenticated;

select
  auth.uid() as signed_in_as,
  (select count(*) from public.get_rankings_arena_rankings(auth.uid())) as arena_rankings,
  (select count(*) from public.get_rankings_arena_custom_lists(auth.uid())) as arena_custom_lists,
  (select count(*) from public.ranking_prompts where active) as prompts,
  (select count(*) from public.get_published_rankings(null)) as published_rankings;

rollback;
