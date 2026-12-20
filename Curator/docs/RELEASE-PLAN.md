# Release plan

From the first full review on 2026-12-19. Work top to bottom; tick items off as they land.

## 1. Lock down Supabase security-definer RPCs (half a day)
- [x] Add `if auth.uid() is distinct from p_user_id then raise exception 'Unauthorized'` (or equivalent `where p_user_id = auth.uid()`) to:
  `get_friends_rated_highly`, `get_friends_top_10_picks`, `get_high_trust_friends_picks`, `get_home_feed_bundle`,
  `get_new_from_friends`, `get_put_me_on_leaderboard`, `get_rankings_arena_custom_lists`,
  `get_rankings_arena_rankings`, `get_taste_match_picks`, `get_user_rating_count`
- [x] `revoke execute ... from public, anon` on every security-definer function; grant only to `authenticated`
- [ ] **You:** run `supabase/lock-down-rpcs.sql` (after `delete-account.sql` and `moderation.sql`) in the live SQL editor. Tested locally on Postgres: own id allowed, other ids and logged-out callers refused

## 2. Get `npm run typecheck` passing (half a day)
- [x] Fix React Native 0.88 ref typings (`useRef<View>` / `useRef<ScrollView>`), mostly in `BlindRankSession` and `OpenRankSession`
- [x] Replace `StyleSheet.absoluteFillObject` with `StyleSheet.absoluteFill`

## 3. App Store must-haves (1–2 days)
- [x] In-app account deletion: Settings → Delete account, `delete-account.sql` (avatar files removed first, then everything cascades) — guideline 5.1.1(v)
- [x] Report and block: profile "…" menu (report, block, unblock), "…" on Put Me On requests, long-press on reviews; `moderation.sql` blocks friending, picks and replies between blocked pairs — guideline 1.2
- [ ] **You:** check `content_reports` daily (Apple expects action within 24 hours) and add a contact email to the App Store listing

## 4. UI pass (1 day)
- [x] Tab bar icons (none are set today)
- [ ] Trim Home from 7 feed rows to ~4; shorter row titles
- [ ] One home for Journal (currently on Home and Friends)
- [ ] Make the no-friends first-run Home inviting

## 5. Ship
- [ ] Privacy policy URL + App Privacy answers in App Store Connect
- [ ] Real App Store screenshots
- [ ] Fix "ready for beta" copy in Settings
- [ ] Push `main`, decide on `origin/Cookie`, TestFlight build, submit for review

## 6. After launch
- [ ] Real push notifications (currently local-only)
- [ ] Convert `supabase/*.sql` into Supabase CLI migrations
- [ ] Tests for trust scoring and ranking reorder
- [ ] Crash reporting
