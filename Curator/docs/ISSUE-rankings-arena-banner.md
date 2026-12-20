# Issue: "Rankings setup needed" banner shows even though setup is complete

> **Resolved 2026-12-20.** Cause: one failed TMDB lookup while building the Arena feed rejected the whole load, and the catch showed it as "setup needed". Fixed by skipping films whose lookup fails and showing a real "Couldn’t load rankings" error for other failures. Confirmed on device. Kept for the diagnosis notes and the two check scripts.

## Update: the database is fine; the likely cause is a TMDB lookup failing

`supabase/check-rankings-arena-calls.sql`, run as the affected user, made every call the tab makes without error: 115 arena rankings, 5 custom lists, 2 prompts, 5 published rankings. So the failure is in the app.

**Prime suspect:** `buildRankingsArenaFeed` hydrates every film through `getTmdbTitle` (`src/lib/tmdb.ts`), and `tmdbFetch` **throws** on any non-OK response. A single 429 (rate limit, from many parallel lookups across 115 rows) or 404 (removed title) rejects the whole build. `RankingsArenaFeed.load()` catches that and set `backendReady = false`, which showed the setup banner.

**Fixed in the working tree (uncommitted, not yet tested on a device):**
- `src/lib/rankingsArenaFeed.ts` `hydrateArenaFilm`: catches lookup errors, logs `Rankings arena: skipped <type> <id>: <message>`, and returns `null`. The builder already accepts null, so that film is skipped.
- `src/components/rankings/arena/RankingsArenaFeed.tsx`: a thrown load error now sets a new `loadError` state and shows a tappable "Couldn’t load rankings · Tap to try again (<message>)" banner instead of "Rankings setup needed". `backendReady` now only reflects real missing-setup results.

**To verify:** reload the app, open Rankings. The setup banner should be gone. If "Couldn’t load rankings" shows, its message is the real error. Check the Metro logs for `skipped` lines to confirm TMDB was the cause.

**Possible follow-up:** cap concurrency of TMDB hydration (e.g. batches of 8) so large rankings don't hit the rate limit and lose films.

---

## Original write-up

## Symptom

On the Rankings tab (Arena feed), the app shows:

> **Rankings setup needed**
> Run `supabase/rankings-arena.sql` in Supabase SQL Editor, then reload.

It keeps showing after `rankings-arena.sql` and `lock-down-rpcs.sql` were run again on the live Supabase project, and after the app was reopened.

## What we know

### The live database has everything the tab needs

`supabase/check-rankings-arena.sql` (read-only) was run on the live DB. Every item reported `ok`:

- Tables: `ranking_prompts`, `user_rankings`, `user_ranking_lists`
- All `ranking_prompts` columns the app selects: `title, subtitle, source, mode, films, is_featured, hook, active, sort_order, created_at`
- Functions: `get_rankings_arena_rankings`, `get_rankings_arena_custom_lists`, `require_viewer`, `viewer_friend_ids`

So the banner's message ("run the SQL file") is misleading. Something is failing at call time.

### The banner fires on almost any error, not only missing setup

- **Banner:** `src/components/rankings/arena/RankingsArenaFeed.tsx`, around line 661: `{!backendReady ? ( ...setupBanner ) : null}`
- **`backendReady` goes false in two ways** (`load()`, around line 473 in the same file):
  1. `loadRankingsArenaFeed()` returns `backendReady: false`.
  2. **Anything throws** inside the `Promise.all([loadRankingsArenaFeed(user.id), loadPublishedCatalog()])`. The `catch` sets `setBackendReady(false)` and only `console.warn`s `"Rankings arena load failed:"`.
- **`src/lib/rankingsArenaFeed.ts`, `loadRankingsArenaFeed()`** runs in parallel:
  - `fetchRankings` → RPC `get_rankings_arena_rankings({ p_user_id })`
  - `fetchCustomLists` → RPC `get_rankings_arena_custom_lists({ p_user_id })`
  - `fetchPrompts` → `from("ranking_prompts").select("id, title, subtitle, source, mode, films, is_featured, hook").eq("active", true)`
  - `getDevFeaturedRanking` (AsyncStorage only)
  - `getPublishedRankings()` → RPC `get_published_rankings({ p_query: null })` (`src/lib/publishedRankings.ts`). **Throws on any error that isn't "missing RPC"**, and a throw anywhere here takes the catch path above.
  - Then `buildRankingsArenaFeed(...)`, which hydrates films from TMDB. A throw there also shows the banner.
- `isMissingRpc` / `isMissingTable` treat **any** error whose message contains "does not exist" as "not set up". That includes missing columns and missing functions referenced inside a function body.

### Recent changes that could be involved

- **Commit 6c93bb4** (release blockers) added a guard to both arena RPCs: the first statement is `select public.require_viewer(p_user_id);`, which raises `Unauthorized` (42501) if `p_user_id is distinct from auth.uid()`. The app passes `user.id`, so this should pass, unless the session or `auth.uid()` isn't what we expect.
- **`supabase/lock-down-rpcs.sql`** drops and recreates 11 RPCs, then revokes `execute` on all `security definer` functions in `public` from `public` and `anon`, and grants it to `authenticated`. Worth confirming `authenticated` actually has execute on every function the tab calls (`get_published_rankings` too), and that the client's request is authenticated.

## Most likely causes, in order

1. **A call throws rather than returning "missing"**, for example `get_published_rankings`, a permission error, or an `Unauthorized` from `require_viewer`. The catch turns it into the setup banner and only logs a warning.
2. **A "does not exist" error from inside a function body** (a referenced column or function), which the app reads as "not set up".
3. **PostgREST schema cache** still serving the old function definitions after the drop/recreate. Try `notify pgrst, 'reload schema';` in the SQL editor.
4. **The app build is stale or points at a different Supabase project** than the one the SQL was run on. Check `EXPO_PUBLIC_SUPABASE_URL` in the running build.

## How to find the real error

1. **Run the calls as the user.** Run `supabase/check-rankings-arena-calls.sql` in the Supabase SQL editor after replacing `USERNAME`. It's read-only and ends in `rollback`. It signs in as that user and makes the same calls the app does. An error there is the error the app is hitting.
   - First attempt returned `42501 Unauthorized` from `require_viewer`, but the username lookup matched 0 rows, so that run never signed in. The script now matches case-insensitively and raises "No Curator user named ..." when nothing matches. Re-run it before reading anything into `Unauthorized`.
   - If it *does* find the user and still says `Unauthorized`, the app is probably hitting the same thing: the `p_user_id` it sends doesn't equal `auth.uid()` for the session's JWT. Check that `user.id` in `AuthProvider` is the Supabase auth user id and the session token is fresh.
2. **Read the app logs.** Look for `Rankings arena load failed:` (thrown errors) and `Rankings arena setup:` (errors treated as "missing", logging added in the uncommitted change below) in the Expo / Metro console.
3. **If both are clean,** log `rankingsResult.ready`, `customListsResult.ready` and `promptsResult.ready` separately in `loadRankingsArenaFeed` to see which one is false.

## Uncommitted changes already in the working tree

- `supabase/rankings-arena.sql`: adds every `ranking_prompts` column with `add column if not exists`, so re-running it upgrades an older table (`create table if not exists` skipped it before).
- `src/lib/rankingsArenaFeed.ts`: `console.warn("Rankings arena setup:", error.message)` in the three "missing" branches.
- `supabase/check-rankings-arena.sql`: read-only check that the tables, columns and functions exist.
- `supabase/check-rankings-arena-calls.sql`: read-only check that runs the tab's calls as a given user.

Typecheck passes (`npx tsc --noEmit`) and `npm run test:db` passes with these changes.

## Suggested fix once the cause is known

- Fix the underlying error (SQL, grants or client).
- Make the banner honest: show "Rankings setup needed" only for real missing-setup errors (`PGRST202`, `42883`, `42P01`). Show a normal "Couldn't load rankings, pull to retry" state for everything else, and don't let `getPublishedRankings` failing blank the whole Arena feed.

## Context

- Expo SDK 58 / React Native, iOS only. Supabase with hand-applied SQL files in README order. `lock-down-rpcs.sql` must run last.
- The local DB test (`npm run test:db`, PGlite with stubbed `auth.uid()`) applies all SQL files and passes, so the SQL itself is valid. The difference is in the live project or the client.
