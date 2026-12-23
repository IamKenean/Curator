# Curator (Expo app)

This folder contains the Expo React Native app. Full setup, Supabase migration order, and run instructions are in the [root README](../README.md).

## Quick start

```bash
npm install
cp .env.example .env
# Fill in Supabase + TMDB keys, then run supabase/*.sql (see root README)
npm start
```

## Supabase SQL (minimum)

Run in the Supabase SQL editor, in order:

1. `supabase/schema.sql`
2. `supabase/home-feed.sql`
3. `supabase/lists.sql`
4. `supabase/put-me-on.sql`
5. `supabase/calibration-events.sql`
6. `supabase/title-ratings.sql` — standalone server ratings + unlock count RPC
7. `supabase/user-rankings.sql` — Top 10 canon + reorder RPC
8. `supabase/ranking-list-types.sql` — genre/theme lists (run after user-rankings on existing DBs)
9. `supabase/custom-ranking-lists.sql` — user-created custom ranking lists
10. `supabase/published-rankings.sql` — publish rankings to the arena feed
11. `supabase/rankings-arena.sql` — arena prompts, edges, taste match
12. Re-run `supabase/home-feed.sql` (adds `friends_top_10` to feed bundle on existing DBs)
13. `supabase/friend-reviews-feed.sql` — friend activity feed includes rating notes
14. `supabase/put-me-on-leaderboard.sql` — Put Me On friend leaderboards
15. `supabase/trust-score-precision.sql` (existing DBs only — fixes 10% trust jumps)
16. `supabase/recalculate-trust.sql` (optional — rebuilds trust + journal from old ratings)
17. `supabase/instant-friends.sql` (existing DBs — Add is mutual, no request)
18. `supabase/onboarding-swaps.sql` — first-run favorite picks, app-wide Put Me On, stranger film swaps
19. `supabase/film-swap-week.sql` — Sun→Sun swap weeks + select partner picks into inbox
20. `supabase/starter-friends.sql` — people with no friends get the most active users added for them
21. `supabase/daily-features.sql` — server-wide Top 3 titles, used when Rec of the Week has no submissions yet
22. `supabase/dev-film-swaps.sql` — **dev databases only**: leave/reset helpers behind the Put Me On "Swap dev" panel

Optional: `rec-of-week.sql`, `rec-of-week-still.sql` (existing Rec of the Week DBs), `notifications-realtime.sql`, and upgrade scripts for existing databases.

## Tunnel mode

Phone on a different network:

```bash
npm run start:tunnel
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm start` | Expo dev server (LAN) |
| `npm run start:clear` | Expo with cleared Metro cache |
| `npm run start:tunnel` | Expo tunnel mode |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run eas:build:preview` | Internal iOS distribution build |
| `npm run eas:build:ios` | App Store / TestFlight iOS build |
| `npm run eas:submit:ios` | Upload latest production build to TestFlight |
| `npm run eas:build:submit` | Build production + auto-submit to TestFlight |

## TestFlight (EAS)

Config lives in `eas.json` + `app.config.ts`. Icon/splash: `assets/images/`.

### One-time setup

1. Apple Developer Program membership + an App Store Connect app (bundle id `com.curator.mvp` unless you change it).
2. Expo account: `npx eas-cli login`
3. From `Curator/`: `npx eas-cli init` (links `extra.eas.projectId`)
4. Create EAS env vars for **production** (and **preview** if you use that profile).

Correct shape (`production` is positional; name/value are flags):

```bash
npx eas-cli env:set production --name EXPO_PUBLIC_SUPABASE_URL --value "YOUR_URL" --visibility plaintext --non-interactive
npx eas-cli env:set production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "YOUR_ANON_KEY" --visibility sensitive --non-interactive
npx eas-cli env:set production --name EXPO_PUBLIC_TMDB_API_KEY --value "YOUR_TMDB_KEY" --visibility sensitive --non-interactive
```

Local `.env` is gitignored and is **not** uploaded to EAS. Cloud builds only see EAS env vars.

### Build + submit

```bash
cd Curator
npm run eas:build:ios
npm run eas:submit:ios
# or one shot:
npm run eas:build:submit
```

After Apple processing (~10–15 min), the build appears under TestFlight in App Store Connect.

**Note:** `com.curator.mvp` is fine for beta. Changing the bundle id later means a new App Store Connect app.
