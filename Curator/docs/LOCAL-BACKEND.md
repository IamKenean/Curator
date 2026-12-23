# Local backend

A throwaway Supabase on your machine (Docker), so sign-up, onboarding, friends, Put Me On and film swaps can be tested end to end without touching the live project or real users.

Needs Docker Desktop running. Commands work from the repo root or `Curator/`.

## Start, reset, seed

```powershell
npm run db:local:start   # first run downloads the Supabase images (a few GB)
npm run db:local:reset   # wipe, apply every supabase/*.sql, seed the test accounts
npm run dev:local        # Expo web on http://localhost:8091 against the local stack
```

- `db:local:reset` runs the SQL files in the order listed in `ORDER` in `scripts/local-db.mjs` (the README order, plus `title-stills`, `film-swap-fixes`, `profile-backdrops`, `quote-requests`, `title-search`, `starter-friends`, `daily-features`, then `lock-down-rpcs` and the dev-only `dev-film-swaps`). Any file that fails is printed with the Postgres error, and seeding is skipped. Add new SQL files to `ORDER`.
- `npm run db:local:seed` (from `Curator/`) re-seeds without a wipe. It fails if the accounts exist, so normally use `db:local:reset`.
- `npm run db:local:stop` stops the containers (data is kept until the next reset).
- Studio (table editor, SQL, auth users, logs): http://127.0.0.1:54323. Emails the app sends (password reset) land in Mailpit: http://127.0.0.1:54324.
- Server errors: `docker logs supabase_db_curator` (Postgres) and `docker logs supabase_auth_curator` (sign-up and sign-in).

## Test accounts

All in `supabase/seed/test-accounts.json`, password `curator-local-test`. Local only.

| Account | What it has |
|---|---|
| `ava@curator.test` … `juno@curator.test` (10 users, `*_test`) | Onboarded, friends with 4 others, 12 ratings each, an all-time Top 10, 3 sent recommendations (2 rated, so trust scores exist) |
| `ava@curator.test` | Open Put Me On request (friends) with one answer; Rec of the Week pick |
| `ben@curator.test` | Open Put Me On request (selected friends); Rec of the Week pick |
| `cleo@curator.test` | App-wide Put Me On request; Rec of the Week pick |
| two of the others (the seed prints which) | A film swap mid-week, one side already answered |
| `newbie@curator.test` | Nothing: not onboarded, no friends. Signing in runs onboarding and starter friends |

You can also sign up new accounts in the app: email confirmation is off locally, so they sign in immediately. Any email works; nothing is delivered except to Mailpit.

The films are real TMDB ids, so posters and details still load through the live TMDB key from `.env` (read-only). Picks stored as JSON (swap picks, Put Me On examples) have no poster path in the seed, so they show as blank tiles.

## Switching back to live

Nothing to undo. `npm run dev:local` points only that Expo process at local Supabase, through `LOCAL_SUPABASE_URL` / `LOCAL_SUPABASE_ANON_KEY` read in `app.config.ts`. Plain `npm start` (or the `curator-web` preview on :8090) uses the live keys in `.env` as before. If a live build ever shows local data, restart it with `npm run start:clear`.

In Claude Code, the `curator-web-local` entry in `.claude/launch.json` starts the local preview on port 8091; `curator-web` is the live one on 8090.
