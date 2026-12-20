# UI review map

Which screens of Curator have been reviewed, and what was found on each.
Reviewed 2026-12-20 on Expo web (`npx expo start --web`, port 8090) at about
400–520px wide, dark mode, signed in as the owner's account. Nothing was sent,
posted or saved during the review. Web-only quirks are listed apart from real
problems. Finding numbers match the list at the bottom.

Status: ✅ reviewed · ◐ partly (seen, not every state) · ⬜ not yet · — skipped (why)

## Tabs

| Screen | Route / component | Status | Findings |
|---|---|---|---|
| Home · Films | `app/(tabs)/index.tsx` | ✅ | 1, 5 |
| Home · Rankings (Arena) | `RankingsArenaFeed` | ✅ | 8, 10 |
| Home · Journal | `CalibrationJournalPanel` | ✅ | 12 |
| Friends | `app/(tabs)/friends.tsx` | ✅ | 2, 4 |
| Put Me On | `app/(tabs)/search.tsx` | ✅ | 3, 6, 7 |
| Send | `app/(tabs)/send.tsx`, `SendHouse` | ✅ | 11 |
| Profile · Profile | `app/(tabs)/profile.tsx` | ✅ | 3, 9 |
| Profile · Rankings (your Top 10) | `RankingsPanel` | ◐ empty state only | 3 |
| Profile · Watchlist | `WatchlistPanel` | ◐ empty state only | fine |

## Stack screens

| Screen | Route | Status | Findings |
|---|---|---|---|
| Sign in | `app/auth/sign-in.tsx` | ◐ | fine at a glance |
| Sign up | `app/auth/sign-up.tsx` | ⬜ | needs signing out |
| Reset password | `app/auth/reset.tsx` | ⬜ | needs signing out |
| Onboarding | `app/onboarding.tsx` | — | only for new accounts |
| Friend profile · Profile | `app/user/[id].tsx` | ✅ | 14 |
| Friend profile · Rankings | `app/user/[id].tsx` | ◐ | web quirk (clipped cards) |
| Friend profile · Watchlist | `app/user/[id].tsx` | ⬜ | |
| Category | `app/category/[slug].tsx` | ✅ | good: titles, friends, sort |
| List | `app/list/[id].tsx` | — | lists are off in beta |
| Sent | `app/sent.tsx` | ⬜ | |
| Rated | `app/rated.tsx` | ⬜ | |
| Responses | `app/responses.tsx` | ⬜ | |

## Sheets and modals

| Sheet | Opened from | Status | Findings |
|---|---|---|---|
| Film detail | any poster | ✅ | 13 |
| Settings · Account, Theme, Splash, Data | Profile gear | ✅ | 15, 7 |
| Create Put Me On request | Put Me On "+ Create" | ✅ (not posted) | 16 |
| Synopsis preview | Friends feed | ⬜ | |
| Backdrop stills | film detail | ⬜ | |
| Recommendation action / Rating / Quick rating | Home inbox | ⬜ | |
| Film swap select | Home inbox swap | ⬜ | |
| Movie search | Send, Top 10 "+ Add film" | ⬜ | |
| Add friend | Friends header | ⬜ | |
| Rec of the Week detail | Put Me On | ⬜ | |
| Publish ranking / list type picker | Your Top 10 | ⬜ | |
| Blind rank / open rank sessions | Arena "Rank these" | ⬜ | saves results; open only |
| Taste match / Hot seat / published ranking / results sheets | Arena | ⬜ | |
| Create list | Profile | — | lists are off in beta |
| Featured ranking dev sheet | Arena | — | dev only |
| Friend profile modal | — | — | unused, slated for deletion |

## Findings

**Fixed 2026-12-20:** 1, 2, 3, 11 (checked on web; not yet on a phone).

**Must fix**
1. ✅ Poster buttons have no film title for VoiceOver ("4 friends · #1",
   "5.0 ★ · 3"). Add `accessibilityLabel` to FeedTitleCard, PosterCard,
   InboxFilmCard and the Arena cards.
2. ✅ Friends seat map: seats are about 20pt, far under 44pt. (They do have
   VoiceOver labels.) Enlarge the tap area and add a one-line hint.
11. ✅ Send: friends show only as an initial; the name appears only after you
    select one, and tapping it again doesn't deselect. Easy to send to the
    wrong person. Show names under the seats (or on the search results) and
    let a second tap deselect.

**Should fix**
3. ✅ Empty states are large blank boxes with no next step (Profile "+" boxes,
   ten "Tap + to add" boxes on your Top 10, black box on Put Me On).
4. Friends feed is mostly full TMDB synopses; three or four card layouts.
5. Home section names: two near-identical trust sections, "100% match" on
   every tile, Title Case against sentence case elsewhere.
6. Rec of the Week marks all three entries "This week's pick"; "server pick"
   is jargon.
7. Hidden hold gestures with no visible alternative: "Hold to delete" on Put
   Me On, "hold a line to play" in Settings › Splash, long-press stills.
12. Journal: garbled copy "Your trust in @gaminggod#1 Trust started at
    100%". Two rows of filter chips for one entry, and the sort row runs off
    screen ("Trust gai…") with no hint.
15. Settings: the only push toggle ("Put Me On requests") sits under Data.
    Recommendations, answers and new friends have no switch. Make a
    Notifications section with all four. The switch is iOS green while the
    app accent is red.
16. Create request: selected and unselected friend chips look the same, so
    you can't tell who will be notified.

**Nice to have**
8. Arena featured titles and synopses are cut off.
9. Profile stats are accent red even at 0.
10. Keep the plain subtitle under every theater-named section.
13. Film page opened from "In Friends' Top 10" never says which friends.
14. Friend profile: four "Not yet" trust rows take the most space when there
    is no data; still a boxed card while the rest uses open rows.

**Works well:** the Arena restyle, "Different seats" now shows data, the
category page, the film page, Home's poster rhythm.

## Web-only quirks (not real problems)

- Every reload replays the ~8 second splash; a phone-size window (<768px)
  gets the native manifest on reload, so resize after the app is open.
- Animations fall back to JavaScript; push notifications do nothing.
- Your Top 10 shows a second scrollbar inside the page.
- Top 10 cards are clipped on the left after resizing the window: width is
  read once at startup (`Dimensions.get` in `Top10RankingRow.tsx`). Phones
  don't resize, but iPad rotation would show the same thing.
- Hidden tabs stay in the accessibility tree on web.
- Dev panels ("Demo data", "Splash quotes (dev)", "Swap dev") show because
  web runs in development; release builds hide them (`SHOW_DEV_FEATURES`).
