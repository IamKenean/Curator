-- In-app account deletion (App Store guideline 5.1.1(v)).
--
-- The app first removes the caller's avatar files through the Storage API (Supabase
-- blocks deleting storage objects from SQL), then calls delete_my_account().
-- Deleting the auth user cascades through public.users to every table that
-- references it: recommendations, ratings, friendships, rankings, lists,
-- Put Me On requests and responses, film swaps and Rec of the Week entries.
-- ranking_prompts.created_by is set to null so shared prompts survive.

drop policy if exists "Users can delete their own avatar" on storage.objects;
create policy "Users can delete their own avatar"
on storage.objects for delete
to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  delete from auth.users where id = me;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
