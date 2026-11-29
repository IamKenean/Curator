-- Instant mutual friends: adding someone writes an accepted row. No request / accept.
-- Run this in the Supabase SQL editor on an existing project.

drop policy if exists "Users can send friend requests" on public.friendships;
drop policy if exists "Users can add friends" on public.friendships;
create policy "Users can add friends"
  on public.friendships for insert
  to authenticated
  with check (auth.uid() = user_id and status = 'accepted');

drop policy if exists "Recipients can accept requests" on public.friendships;
drop policy if exists "Participants can update friendships" on public.friendships;
create policy "Participants can update friendships"
  on public.friendships for update
  to authenticated
  using (auth.uid() = user_id or auth.uid() = friend_id)
  with check ((auth.uid() = user_id or auth.uid() = friend_id) and status = 'accepted');

update public.friendships
set status = 'accepted'
where status = 'pending';
