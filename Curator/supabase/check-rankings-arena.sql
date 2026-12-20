-- Read-only check: what the Rankings Arena tab needs. Every row should say ok.
with need(kind, name) as (
  values
    ('table',    'ranking_prompts'),
    ('table',    'user_rankings'),
    ('table',    'user_ranking_lists'),
    ('column',   'ranking_prompts.title'),
    ('column',   'ranking_prompts.subtitle'),
    ('column',   'ranking_prompts.source'),
    ('column',   'ranking_prompts.mode'),
    ('column',   'ranking_prompts.films'),
    ('column',   'ranking_prompts.is_featured'),
    ('column',   'ranking_prompts.hook'),
    ('column',   'ranking_prompts.active'),
    ('column',   'ranking_prompts.sort_order'),
    ('column',   'ranking_prompts.created_at'),
    ('function', 'get_rankings_arena_rankings'),
    ('function', 'get_rankings_arena_custom_lists'),
    ('function', 'require_viewer'),
    ('function', 'viewer_friend_ids')
)
select kind, name,
  case
    when kind = 'table' and to_regclass('public.' || name) is not null then 'ok'
    when kind = 'column' and exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = split_part(name, '.', 1)
        and column_name = split_part(name, '.', 2)) then 'ok'
    when kind = 'function' and exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = name) then 'ok'
    else 'MISSING'
  end as status
from need
order by status desc, kind, name;
