// Local Supabase for testing (see docs/LOCAL-BACKEND.md). Never touches the live project.
//
//   node scripts/local-db.mjs reset   wipe the local DB, apply every supabase/*.sql in ORDER, then seed
//   node scripts/local-db.mjs seed    add the test accounts and their data (after a reset)
//   node scripts/local-db.mjs dev     Expo web on :8091 pointed at the local stack
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SQL_DIR = path.join(APP_DIR, "supabase");
const SUPABASE = ["--yes", "supabase@3.7.0"];
const DB_CONTAINER = "supabase_db_curator";

// README table order, plus the files it lists as optional that the app needs.
// home-feed.sql runs twice on purpose (README steps 2 and 12). One fix to the README order for a
// fresh DB: film-swap-fixes.sql runs after push-notifications.sql, which creates the private schema
// it uses. lock-down-rpcs.sql must follow every file that defines a function; dev-film-swaps.sql is
// dev-only and comes after it.
const ORDER = [
  "schema.sql", "home-feed.sql", "lists.sql", "put-me-on.sql", "calibration-events.sql",
  "title-ratings.sql", "user-rankings.sql", "ranking-list-types.sql", "custom-ranking-lists.sql",
  "published-rankings.sql", "rankings-arena.sql", "home-feed.sql", "friend-reviews-feed.sql",
  "put-me-on-leaderboard.sql", "trust-score-precision.sql", "recalculate-trust.sql",
  "rec-of-week.sql", "rec-of-week-still.sql", "title-stills.sql", "notifications-realtime.sql",
  "instant-friends.sql", "onboarding-swaps.sql", "film-swap-week.sql",
  "delete-account.sql", "moderation.sql", "push-notifications.sql", "film-swap-fixes.sql", "profile-backdrops.sql",
  "quote-requests.sql", "title-search.sql", "starter-friends.sql", "daily-features.sql", "lock-down-rpcs.sql",
  "release-hardening.sql", "report-alerts.sql", "dev-film-swaps.sql"
];

function supabaseCli(args, opts = {}) {
  const r = spawnSync(["npx", ...SUPABASE, ...args].join(" "), { cwd: APP_DIR, shell: true, encoding: "utf8", ...opts });
  if (r.status !== 0) {
    throw new Error(`supabase ${args.join(" ")} failed:\n${r.stdout ?? ""}${r.stderr ?? ""}`);
  }
  return r.stdout ?? "";
}

/** API_URL, ANON_KEY, SERVICE_ROLE_KEY, ... from `supabase status`. */
function localStatus() {
  const out = supabaseCli(["status", "-o", "env"], { stdio: ["ignore", "pipe", "pipe"] });
  const vars = {};
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m) vars[m[1]] = m[2];
  }
  if (!vars.API_URL || !vars.ANON_KEY) {
    throw new Error("Local Supabase is not running. Start it with: npm run db:local:start");
  }
  return vars;
}

function psqlFile(file) {
  // Like db-test.mjs: bodies are checked at call time, because home-feed.sql and user-rankings.sql
  // call each other's functions. lock-down-rpcs.sql is checked, as on live.
  const checkBodies = file === "lock-down-rpcs.sql" ? "on" : "off";
  return spawnSync(
    "docker",
    ["exec", "-i", "-e", `PGOPTIONS=-c check_function_bodies=${checkBodies}`, DB_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-q", "-v", "ON_ERROR_STOP=1"],
    { input: fs.readFileSync(path.join(SQL_DIR, file)), encoding: "utf8" }
  );
}

function reset() {
  console.log("Wiping local database (supabase db reset)...");
  supabaseCli(["db", "reset"], { stdio: "inherit" });
  const failed = [];
  for (const file of ORDER) {
    const r = psqlFile(file);
    if (r.status === 0) {
      console.log(`  ok    ${file}`);
    } else {
      failed.push(file);
      console.log(`  FAIL  ${file}\n${(r.stderr || r.stdout || r.error?.message || "").trim().replace(/^/gm, "        ")}`);
    }
  }
  if (failed.length) {
    console.error(`\n${failed.length} SQL file(s) failed: ${failed.join(", ")}. Not seeding.`);
    process.exit(1);
  }
}

// --- seed -------------------------------------------------------------------

const FILMS = [
  [278, "The Shawshank Redemption", "1994"], [238, "The Godfather", "1972"], [155, "The Dark Knight", "2008"],
  [680, "Pulp Fiction", "1994"], [550, "Fight Club", "1999"], [13, "Forrest Gump", "1994"],
  [129, "Spirited Away", "2001"], [496243, "Parasite", "2019"], [27205, "Inception", "2010"],
  [603, "The Matrix", "1999"], [157336, "Interstellar", "2014"], [424, "Schindler's List", "1993"],
  [769, "GoodFellas", "1990"], [120, "The Lord of the Rings: The Fellowship of the Ring", "2001"],
  [389, "12 Angry Men", "1957"], [372058, "Your Name.", "2016"], [1124, "The Prestige", "2006"],
  [274, "The Silence of the Lambs", "1991"], [807, "Se7en", "1995"], [545611, "Everything Everywhere All at Once", "2022"]
].map(([id, title, year]) => ({ id, media_type: "movie", title, year, poster_path: null }));

const film = (i) => FILMS[i % FILMS.length];

/** Same week key as getCurrentWeekBounds() in src/lib/recOfWeek.ts. */
function weekStartKey(now = new Date()) {
  const local = new Date(now);
  local.setHours(0, 0, 0, 0);
  const day = local.getDay();
  local.setDate(local.getDate() + (day === 0 ? -6 : 1 - day));
  return local.toISOString().slice(0, 10);
}

async function seed() {
  const { createClient } = await import("@supabase/supabase-js");
  const status = localStatus();
  const db = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { password, accounts } = JSON.parse(fs.readFileSync(path.join(SQL_DIR, "seed", "test-accounts.json"), "utf8"));

  const must = async (label, promise) => {
    const { data, error } = await promise;
    if (error) throw new Error(`${label}: ${error.message}`);
    return data;
  };

  const ids = {};
  for (const a of accounts) {
    const data = await must(`create ${a.username}`, db.auth.admin.createUser({
      email: a.email, password, email_confirm: true, user_metadata: { username: a.username }
    }));
    ids[a.username] = data.user.id;
  }
  const users = accounts.filter((a) => a.onboarded).map((a) => a.username);
  const now = Date.now();
  const iso = (days) => new Date(now + days * 86400000).toISOString();

  // Profiles: everyone but the new user has finished onboarding.
  for (const [n, name] of users.entries()) {
    const fav = film(n * 3);
    await must(`profile ${name}`, db.from("users").update({
      bio: `Test account ${name}. Seeded for local testing.`,
      favorite_film_tmdb_id: fav.id, favorite_film_media_type: "movie",
      favorite_film_title: fav.title, favorite_film_year: fav.year,
      onboarded_at: iso(-30 + n), swap_picks: [film(n), film(n + 5), film(n + 11)]
    }).eq("id", ids[name]));
  }

  // Friends: a ring plus a few chords, one accepted row per pair (instant-friends.sql).
  const pairs = new Set();
  users.forEach((u, n) => {
    pairs.add([u, users[(n + 1) % users.length]].sort().join("|"));
    pairs.add([u, users[(n + 3) % users.length]].sort().join("|"));
  });
  const friendsOf = (u) => [...pairs].map((p) => p.split("|")).filter((p) => p.includes(u)).map((p) => p[0] === u ? p[1] : p[0]);
  await must("friendships", db.from("friendships").insert(
    [...pairs].map((p) => { const [a, b] = p.split("|"); return { user_id: ids[a], friend_id: ids[b], status: "accepted" }; })
  ));

  // Ratings and Top 10s.
  const titleRatings = [];
  const rankings = [];
  users.forEach((u, n) => {
    for (let k = 0; k < 12; k++) {
      titleRatings.push({
        user_id: ids[u], tmdb_id: film(n * 2 + k).id, media_type: "movie",
        rating_value: [5, 4.5, 4, 3.5, 3, 4.5, 2.5, 4, 5, 3.5, 2, 4][(k + n) % 12],
        is_favorite: k === 0, source: "standalone", rated_at: iso(-k - n)
      });
    }
    for (let r = 1; r <= 10; r++) {
      rankings.push({ user_id: ids[u], list_type: "all-time", tmdb_id: film(n * 2 + r - 1).id, media_type: "movie", rank_position: r });
    }
  });
  await must("title_ratings", db.from("title_ratings").insert(titleRatings));
  await must("user_rankings", db.from("user_rankings").insert(rankings));

  // Recommendations: each user sends 3 to friends; the first two get rated, which sets trust.
  const trust = new Map();
  for (const [n, from] of users.entries()) {
    const friends = friendsOf(from);
    for (let k = 0; k < 3; k++) {
      const to = friends[k % friends.length];
      const f = film(n * 5 + k + 7);
      const estimated = [4.5, 4, 3.5][k];
      const rec = await must(`rec ${from}->${to}`, db.from("recommendations").insert({
        from_user_id: ids[from], to_user_id: ids[to], tmdb_id: f.id, media_type: "movie",
        reason: `You'd love ${f.title}.`, estimated_rating: estimated, sender_rating: 4.5,
        status: k < 2 ? "watched" : "pending", created_at: iso(-10 + k)
      }).select("id").single());
      if (k < 2) {
        const value = k === 0 ? estimated : estimated - 1.5;
        await must("rating", db.from("ratings").insert({
          recommendation_id: rec.id, user_id: ids[to], rating_value: value, notes: k === 0 ? "Spot on." : "Not for me.", rated_at: iso(-7.5 + k + n / 24)
        }));
        const key = `${to}|${from}`;
        const t = trust.get(key) ?? { sum: 0, count: 0 };
        t.sum += 1 - Math.abs(estimated - value) / 4.5;
        t.count += 1;
        trust.set(key, t);
      }
    }
  }
  await must("trust_scores", db.from("trust_scores").insert([...trust].map(([key, t]) => {
    const [user, friend] = key.split("|");
    return { user_id: ids[user], friend_id: ids[friend], score: (t.sum / t.count).toFixed(3), total_recs: t.count };
  })));

  // Open Put Me On requests: friends-only, selected, and app-wide; one already has an answer.
  const [a, b, c] = users;
  const requests = await must("put_me_on_requests", db.from("put_me_on_requests").insert([
    { owner_id: ids[a], prompt: "Something cozy for a rainy Sunday", audience: "all_friends", friend_ids: [], genres: ["Comedy", "Drama"], example_films: [film(6)], expires_at: iso(3) },
    { owner_id: ids[b], prompt: "A thriller that actually surprised you", audience: "selected", friend_ids: friendsOf(b).map((u) => ids[u]), genres: ["Thriller"], example_films: [film(18), film(16)], expires_at: iso(2) },
    { owner_id: ids[c], prompt: "Best animated film I haven't seen", audience: "public", friend_ids: [], genres: ["Animation"], example_films: [film(15)], expires_at: iso(4) }
  ]).select("id, owner_id"));
  await must("put_me_on_responses", db.from("put_me_on_responses").insert({
    request_id: requests[0].id, from_user_id: ids[friendsOf(a)[0]], tmdb_id: film(6).id, media_type: "movie"
  }));

  // Rec of the Week: three picks this week, most votes on the first.
  const week = weekStartKey();
  const subs = await must("rec_of_week_submissions", db.from("rec_of_week_submissions").insert(
    users.slice(0, 3).map((u, n) => ({ user_id: ids[u], tmdb_id: film(n + 8).id, media_type: "movie", pitch: `Watch ${film(n + 8).title} this week.`, week_start: week }))
  ).select("id"));
  await must("rec_of_week_votes", db.from("rec_of_week_votes").insert(
    users.slice(3, 8).map((u, n) => ({ voter_id: ids[u], submission_id: subs[n < 3 ? 0 : n - 2].id, week_start: week }))
  ));

  // Film swap mid-week between two strangers: both sides picked, one side answered.
  const [s1, s2] = users.filter((u) => !friendsOf(users[0]).includes(u) && u !== users[0]).slice(0, 2);
  await must("film_swaps", db.from("film_swaps").insert({
    user_a: ids[s1], user_b: ids[s2],
    a_picks: [film(1), film(4), film(9)], b_picks: [film(2), film(12), film(19)],
    a_response: { tmdb_id: film(2).id, media_type: "movie", title: film(2).title, poster_path: null, action: "rated", stars: 4, seen_all: false },
    created_at: iso(-2)
  }));

  console.log(`Seeded ${accounts.length} accounts (password "${password}"); film swap: ${s1} <-> ${s2}.`);
}

function dev() {
  const status = localStatus();
  console.log(`Expo web on http://localhost:8091 -> local Supabase ${status.API_URL}`);
  const child = spawn("node", ["node_modules/expo/bin/cli", "start", "--web", "--port", "8091", "--clear"], {
    cwd: APP_DIR, stdio: "inherit",
    env: { ...process.env, LOCAL_SUPABASE_URL: status.API_URL, LOCAL_SUPABASE_ANON_KEY: status.ANON_KEY }
  });
  child.on("exit", (code) => process.exit(code ?? 0));
}

const cmd = process.argv[2];
try {
  if (cmd === "reset") { reset(); await seed(); }
  else if (cmd === "seed") await seed();
  else if (cmd === "dev") dev();
  else { console.error("Usage: node scripts/local-db.mjs reset|seed|dev"); process.exit(1); }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
