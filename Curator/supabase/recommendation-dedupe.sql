-- Prevent duplicate pending inbox items.
-- Re-recommending the same title from the same sender to the same recipient
-- should replace the old pending row so the new one rises to the top.

with ranked_pending as (
  select
    id,
    row_number() over (
      partition by from_user_id, to_user_id, tmdb_id, media_type
      order by created_at desc, id desc
    ) as rank
  from public.recommendations
  where status = 'pending'
)
delete from public.recommendations r
using ranked_pending ranked
where r.id = ranked.id
  and ranked.rank > 1;

create unique index if not exists recommendations_unique_pending_inbox_item_idx
  on public.recommendations (from_user_id, to_user_id, tmdb_id, media_type)
  where status = 'pending';

drop policy if exists "Senders can replace pending recommendations" on public.recommendations;
create policy "Senders can replace pending recommendations"
  on public.recommendations for delete
  to authenticated
  using (auth.uid() = from_user_id and status = 'pending');
