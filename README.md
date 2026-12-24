# Curator

Curator is an iOS-focused Expo app for sharing movie and TV recommendations with friends. It uses Supabase for auth and data, TMDB for title search and metadata, and Expo Router for navigation.

Repository: https://github.com/IamKenean/Curator

## Features

- **Home feed** — Category rows, inbox recommendations, curator lists, and sub-tabs (Films, Rankings, Lists, Journal)
- **Film detail** — TMDB-backed detail sheet with backdrop, poster, director, runtime, trailer, and overview
- **Send & receive** — Recommend titles to friends; rate and review after watching
- **Put Me On** — Post open requests; friends respond with picks (synced via Supabase)
- **Curator lists** — Create, share, and browse ranked title lists
- **Friends** — Sort/filter friends, trust scores, and profile insights
- **Themes** — Default palette, **Midnight** app theme, and poster-derived color themes
- **Journal** — Taste ledger of completed recommendation cycles with trust delta
- **Rec of the Week** — Weekly recommendation leaderboard (requires Supabase migration)
- **Opening splash** — Curtain splash with rotating quotes on launch

## Project layout

```
Curator/                 # repo root (npm scripts live here)
  package.json
  README.md
  Curator/               # Expo app
    app/                 # routes (expo-router)
    assets/              # static assets (e.g. splash quotes CSV)
    src/                 # components, hooks, lib, providers
    supabase/            # SQL migrations / schema
    .env.example         # copy to .env and fill in keys
    metro.config.js      # Metro config (CSV asset support)
```

## Prerequisites

- [Node.js](https://nodejs.org/) 20+ and npm
- [Expo Go](https://expo.dev/go) on your iPhone (for device testing)
- A [Supabase](https://supabase.com/) project
- A [TMDB](https://www.themoviedb.org/settings/api) API key (for search and film detail)

## Setup

1. Clone the repo:

   ```bash
   git clone https://github.com/IamKenean/Curator.git
   cd Curator
   ```

2. Install dependencies:

   ```bash
   cd Curator
   npm install
   ```

3. Create your env file:

   ```bash
   cp .env.example .env
   ```

   Edit `Curator/.env` and set:

   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   EXPO_PUBLIC_TMDB_API_KEY=your-tmdb-api-key
   ```

4. Apply Supabase SQL in order (SQL editor or CLI). Run each file once on a fresh project:

   | Order | File | Purpose |
   |------:|------|---------|
   | 1 | `schema.sql` | Core tables, profiles, recommendations, friendships |
   | 2 | `home-feed.sql` | Homepage feed RPCs and categories |
   | 3 | `lists.sql` | Curator lists tables and RLS |
   | 4 | `put-me-on.sql` | Put Me On requests (cross-device sync) |
   | 5 | `calibration-events.sql` | Journal / calibration feed with trust delta |
   | 6 | `title-ratings.sql` | Standalone server ratings + unlock count RPC |
   | 7 | `user-rankings.sql` | Top 10 canon + reorder RPC |
   | 8 | `ranking-list-types.sql` | Genre/theme ranking lists |
   | 9 | `custom-ranking-lists.sql` | User-created custom ranking lists |
   | 10 | `published-rankings.sql` | Publish rankings to the arena feed |
   | 11 | `rankings-arena.sql` | Rankings Arena prompts, edges, taste match |
   | 12 | Re-run `home-feed.sql` | Adds `friends_top_10` to feed bundle (existing DBs) |
   | 13 | `friend-reviews-feed.sql` | Friend activity feed includes rating notes |
   | 14 | `put-me-on-leaderboard.sql` | Put Me On friend leaderboards RPC |
   | 15 | `trust-score-precision.sql` | Fix trust score rounding (existing DBs only) |
   | 16 | `recalculate-trust.sql` | Rebuild trust + journal (optional) |
   | 17 | `rec-of-week.sql` | Rec of the Week tables (optional) |
   | 17b | `rec-of-week-still.sql` | Existing DBs: shared Rec of the Week backdrop |
   | 18 | `notifications-realtime.sql` | Realtime inbox notifications (optional) |
   | 19 | `rating-upgrade.sql` / `sender-rating-upgrade.sql` | Rating schema upgrades (existing DBs only) |
   | 20 | `fix-auth.sql` | Auth fixes (only if needed) |
   | 21 | `instant-friends.sql` | Existing DBs: Add is mutual, no request (fresh installs get this from `schema.sql`) |
   | 22 | `onboarding-swaps.sql` | First-run favorite picks, app-wide Put Me On requests, stranger film swaps |
   | 23 | `film-swap-week.sql` | Sun→Sun swap weeks + select partner picks into the inbox |
   | 24 | `delete-account.sql` | **Required.** In-app account deletion RPC + users can delete their own avatar files |
   | 25 | `moderation.sql` | **Required.** Block users and report content; blocked pairs can't friend, recommend or reply |
   | 26 | `push-notifications.sql` | Push notifications for recs, Put Me On requests and answers, and new friends (Expo push via pg_net) |
   | 27 | `profile-backdrops.sql` | **Required.** Saves profile stills, layout and line to your account so friends see them (without it they stay on the phone) |
   | 28 | `quote-requests.sql` | Line requests from Settings › Splash; review them in the table editor |
   | 29 | `lock-down-rpcs.sql` | **Required.** Feed RPCs refuse other users' ids; logged-out clients can't call security-definer functions. Run after every file above, and again after re-running any of them |
   | 30 | `release-hardening.sql` | **Required.** Closes the gaps from the release audit: forged friendships, journal entries, trust scores and swap answers; blocks everywhere; daily limits; text filter; size limits. Run last, and again after re-running any file above. Ends with a checklist that should be all true |
   | 31 | `report-alerts.sql` | **Required.** Pushes an alert to the moderators' phones when someone files a report. Name the moderator once with the insert at the top of the file, which also explains how to handle a report |

   **Minimum for local dev:** run at least `schema.sql`, `home-feed.sql`, `lists.sql`, `put-me-on.sql`, `calibration-events.sql`, `title-ratings.sql`, `user-rankings.sql`, `ranking-list-types.sql`, `friend-reviews-feed.sql`, and `trust-score-precision.sql` (if upgrading an existing DB).

   **For Rankings Arena + publish:** also run `custom-ranking-lists.sql`, `published-rankings.sql`, `rankings-arena.sql`, and `put-me-on-leaderboard.sql`.

   **Test before running SQL live:** `npm run test:db` (in `Curator/`) applies these files in order to an in-memory Postgres and checks that feed RPCs refuse other users' ids and logged-out callers, that blocking and reporting hold, and that account deletion removes only the caller's data. A new SQL file must be added to `ORDER` in `supabase/tests/db-test.mjs`. In Claude Code, a project hook (`.claude/settings.json`) reruns it after every edit to a `supabase/*.sql` file, and another keeps Claude out of `.env` files.

## Run locally (LAN)

From the repo root:

```bash
npm start
```

Or from `Curator/`:

```bash
npm start
```

This runs `expo start` on your local network. Open Expo Go on your phone and scan the QR code. Your phone and computer must be on the same Wi‑Fi.

Other useful commands from the repo root:

```bash
npm run ios          # open iOS simulator (macOS only)
npm run typecheck    # TypeScript check
npm run lint         # ESLint
```

Clear Metro cache if the bundler acts stale:

```bash
cd Curator
npm run start:clear
```

## Run with tunnel (remote / different network)

Use tunnel mode when your phone is not on the same network as your dev machine, or when LAN discovery fails.

From the repo root:

```bash
npm run start:tunnel
```

Or from `Curator/`:

```bash
npm run start:tunnel
```

This runs `expo start --tunnel`. `@expo/ngrok` is included as a dev dependency for tunnel support.

**Notes:**

- Tunnel startup is slower than LAN mode.
- You may be prompted to log in to Expo (`npx expo login`) the first time.
- If tunnel fails, try clearing cache: `cd Curator && npx expo start --tunnel -c`.
- If you see ngrok connection errors, fall back to LAN mode or configure ngrok manually.
- Firewall or corporate networks sometimes block tunnel connections; LAN mode is faster when both devices share Wi‑Fi.

## Environment validation

The app reads config from `Curator/.env` via `app.config.ts`. Missing Supabase values block auth; a missing TMDB key disables search and film detail but the rest of the app can still run.

For **EAS / TestFlight** builds, set the same `EXPO_PUBLIC_*` keys as EAS project environment variables (local `.env` is not uploaded). See [`Curator/README.md`](Curator/README.md#testflight-eas).

## Tech stack

- Expo SDK 54, React Native, TypeScript
- Expo Router (file-based routes)
- Supabase (auth, database, realtime, RLS)
- TMDB API (posters, backdrops, credits, trailers)
- EAS Build / Submit (iOS TestFlight)

## Branches

- `main` — stable baseline
- `cursor/put-me-on-requests` — Put Me On Supabase sync, film detail modal, lists feed, theme system, friends/search/send UI polish, splash, and Rec of the Week
