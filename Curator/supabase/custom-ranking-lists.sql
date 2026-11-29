-- Custom Top 10 lists: user-named lists alongside preset genre/canon lists.
-- Requires public.user_rankings (ranking-list-types.sql) and public.is_friend_of (lists.sql).

create table if not exists public.user_ranking_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  list_type text,
  name text not null check (char_length(trim(name)) > 0),
  created_at timestamptz not null default now(),
  unique (user_id, list_type)
);

create unique index if not exists user_ranking_lists_name_unique_idx
  on public.user_ranking_lists (user_id, lower(trim(name)));

create index if not exists user_ranking_lists_user_idx
  on public.user_ranking_lists (user_id, created_at desc);

create or replace function public.set_custom_ranking_list_type()
returns trigger
language plpgsql
as $$
begin
  if new.list_type is null or btrim(new.list_type) = '' then
    new.list_type := 'custom:' || new.id::text;
  end if;
  return new;
end;
$$;

drop trigger if exists user_ranking_lists_set_type on public.user_ranking_lists;
create trigger user_ranking_lists_set_type
  before insert on public.user_ranking_lists
  for each row
  execute function public.set_custom_ranking_list_type();

alter table public.user_ranking_lists enable row level security;

drop policy if exists "Custom ranking lists readable" on public.user_ranking_lists;
create policy "Custom ranking lists readable"
  on public.user_ranking_lists for select
  to authenticated
  using (
    auth.uid() = user_id
    or public.is_friend_of(auth.uid(), user_id)
  );

drop policy if exists "Users create custom ranking lists" on public.user_ranking_lists;
create policy "Users create custom ranking lists"
  on public.user_ranking_lists for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users delete custom ranking lists" on public.user_ranking_lists;
create policy "Users delete custom ranking lists"
  on public.user_ranking_lists for delete
  to authenticated
  using (auth.uid() = user_id);

create or replace function public.delete_custom_ranking_list(p_list_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_list_type text;
begin
  select user_id, list_type
  into v_user_id, v_list_type
  from public.user_ranking_lists
  where id = p_list_id;

  if v_user_id is null then
    raise exception 'List not found';
  end if;

  if auth.uid() is distinct from v_user_id then
    raise exception 'Unauthorized';
  end if;

  delete from public.user_rankings
  where user_id = v_user_id
    and list_type = v_list_type;

  delete from public.user_ranking_lists
  where id = p_list_id;
end;
$$;

grant execute on function public.delete_custom_ranking_list(uuid) to authenticated;

create or replace function public.clear_ranking_list(p_user_id uuid, p_list_type text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is distinct from p_user_id then
    raise exception 'Unauthorized';
  end if;

  delete from public.user_rankings
  where user_id = p_user_id
    and list_type = p_list_type;
end;
$$;

grant execute on function public.clear_ranking_list(uuid, text) to authenticated;
