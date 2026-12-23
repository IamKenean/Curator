// Applies every supabase/*.sql file, in README order, to an in-memory Postgres (PGlite)
// with Supabase's auth/storage layer stubbed, then checks the security rules:
//   1. lockdown    feed RPCs allow your own id, refuse others' ids and logged-out callers
//   2. moderation  block/unblock/report rules hold in the database itself
//   3. deletion    delete_my_account removes the caller and their data, nobody else's
//   4. push        the right people get pushes, tokens stay private, nobody can send pushes directly
// Exits 1 when any file fails to apply or any check fails.
//
// Usage: npm run test:db            (from Curator/)
//        node supabase/tests/db-test.mjs [--quiet]
//
// When you add a new SQL file, add it to ORDER below in the same place as the README table.
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SQL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const QUIET = process.argv.includes("--quiet");

// Same order as the README table. home-feed.sql appears twice on purpose (README step 2 and 12).
const ORDER = [
  "schema.sql", "home-feed.sql", "lists.sql", "put-me-on.sql", "calibration-events.sql",
  "title-ratings.sql", "user-rankings.sql", "ranking-list-types.sql", "custom-ranking-lists.sql",
  "published-rankings.sql", "rankings-arena.sql", "home-feed.sql", "friend-reviews-feed.sql",
  "put-me-on-leaderboard.sql", "trust-score-precision.sql", "recalculate-trust.sql",
  "rec-of-week.sql", "rec-of-week-still.sql", "title-stills.sql", "notifications-realtime.sql",
  "instant-friends.sql", "onboarding-swaps.sql", "film-swap-week.sql",
  "delete-account.sql", "moderation.sql", "push-notifications.sql", "lock-down-rpcs.sql"
];

// What Supabase provides before any of our files run.
const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create table auth.users (
  id uuid primary key, instance_id uuid, aud text, role text, email text,
  encrypted_password text, email_confirmed_at timestamptz,
  raw_app_meta_data jsonb, raw_user_meta_data jsonb,
  created_at timestamptz default now(), updated_at timestamptz default now(),
  confirmation_token text, recovery_token text, email_change_token_new text, email_change text
);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select current_user::text $$;
grant usage on schema auth to anon, authenticated;
grant execute on all functions in schema auth to anon, authenticated;
-- Supabase's defaults: new public functions and tables are open to anon and authenticated.
alter default privileges in schema public grant execute on functions to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
grant usage on schema public to anon, authenticated;
create publication supabase_realtime;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as
  $$ select string_to_array(name, '/') $$;
grant usage on schema storage to anon, authenticated;
-- pg_net stand-in: records each request instead of sending it.
create schema net;
create table net._http_response (id bigint primary key, status_code int, content text, created timestamptz default now());
create table net.test_calls (id bigserial primary key, url text, body jsonb);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}',
  headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint
  language sql as $$ insert into net.test_calls (url, body) values (url, body) returning id $$;
`;

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";
const CAROL = "33333333-3333-4333-8333-333333333333";
const DAVE = "44444444-4444-4444-8444-444444444444";
const ERIN = "55555555-5555-4555-8555-555555555555";
const FRANK = "66666666-6666-4666-8666-666666666666";
const GRACE = "77777777-7777-4777-8777-777777777777";

const db = new PGlite({ extensions: { pgcrypto, pg_trgm } });
const failures = [];
const log = (line = "") => {
  if (!QUIET) console.log(line);
};
function record(pass, label, detail = "") {
  if (!pass) failures.push(`${label}${detail ? ` (${detail})` : ""}`);
  log(`  ${pass ? "PASS" : "FAIL"} ${label.padEnd(46)} ${detail}`);
}

/** Run sql as a Supabase role, signed in as `userId` (null = logged out). */
async function as(role, userId, sql, params = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userId ?? ""}', false);`);
  await db.exec(`set role ${role};`);
  try {
    const result = await db.query(sql, params);
    return { ok: true, rows: result.rows };
  } catch (error) {
    return { ok: false, err: error.message.split("\n")[0] };
  } finally {
    await db.exec("reset role;");
  }
}
const asUser = (userId, sql, params) => as("authenticated", userId, sql, params);
const asAnon = (sql, params) => as("anon", null, sql, params);
const outcome = (r) => (r.ok ? "allowed" : `refused: ${r.err}`);

async function addUser(id, username) {
  await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${username}@test.dev`]);
  await db.query(
    `insert into public.users (id, username) values ($1, $2)
     on conflict (id) do update set username = excluded.username`,
    [id, username]
  );
}
const befriend = (a, b) =>
  db.query(`insert into public.friendships (user_id, friend_id, status) values ($1, $2, 'accepted')`, [a, b]);

// ---------------------------------------------------------------------------
log("Applying SQL files");
await db.exec(SUPABASE_STUB);
// Function bodies are checked at call time, like a pg_dump restore: the README order has a
// circular dependency (home-feed.sql <-> user-rankings.sql) that fails otherwise.
await db.exec("set check_function_bodies = off;");
for (const file of ORDER) {
  const full = path.join(SQL_DIR, file);
  if (!fs.existsSync(full)) {
    record(false, `apply ${file}`, "file missing");
    continue;
  }
  // lock-down-rpcs.sql is run on its own against live databases, where Supabase checks bodies.
  if (file === "lock-down-rpcs.sql") await db.exec("set check_function_bodies = on;");
  try {
    await db.exec(fs.readFileSync(full, "utf8"));
    log(`  ok   ${file}`);
  } catch (error) {
    record(false, `apply ${file}`, error.message.split("\n")[0]);
    try {
      await db.exec("rollback");
    } catch {}
  }
}
const unlisted = fs
  .readdirSync(SQL_DIR)
  .filter((name) => name.endsWith(".sql") && !ORDER.includes(name) && !name.startsWith("dev-"));
if (unlisted.length) log(`  note: not in ORDER (not tested): ${unlisted.join(", ")}`);

await addUser(ALICE, "alice");
await addUser(BOB, "bob");

// ---------------------------------------------------------------------------
log("\n1. Lockdown: own id allowed, other ids and logged-out callers refused");
const GUARDED = [
  ["get_home_feed_bundle", "select public.get_home_feed_bundle($1)"],
  ["get_new_from_friends", "select * from public.get_new_from_friends($1)"],
  ["get_friends_top_10_picks", "select * from public.get_friends_top_10_picks($1)"],
  ["get_user_rating_count", "select public.get_user_rating_count($1)"],
  ["get_put_me_on_leaderboard", "select * from public.get_put_me_on_leaderboard($1)"],
  ["get_rankings_arena_rankings", "select * from public.get_rankings_arena_rankings($1)"],
  ["get_rankings_arena_custom_lists", "select * from public.get_rankings_arena_custom_lists($1)"],
  ["get_taste_match_picks", "select * from public.get_taste_match_picks($1)"],
  ["get_high_trust_friends_picks", "select * from public.get_high_trust_friends_picks($1)"],
  ["get_friends_rated_highly", "select * from public.get_friends_rated_highly($1)"],
  ["viewer_friend_ids", "select * from public.viewer_friend_ids($1)"]
];
for (const [name, sql] of GUARDED) {
  const self = await asUser(ALICE, sql, [ALICE]);
  const other = await asUser(ALICE, sql, [BOB]);
  const anon = await asAnon(sql, [ALICE]);
  const pass = self.ok && !other.ok && !anon.ok;
  const detail = pass
    ? ""
    : `self ${outcome(self)}; other ${other.ok ? "ALLOWED" : "refused"}; anon ${anon.ok ? "ALLOWED" : "refused"}`;
  record(pass, name, detail);
}
const anonExecutable = await db.query(`
  select p.oid::regprocedure::text as sig
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype
    and has_function_privilege('anon', p.oid, 'execute')`);
record(
  anonExecutable.rows.length === 0,
  "no security-definer function open to anon",
  anonExecutable.rows.map((r) => r.sig).join(", ")
);
const noRls = await db.query(`
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
record(noRls.rows.length === 0, "row-level security on for every table", noRls.rows.map((r) => r.relname).join(", "));

// ---------------------------------------------------------------------------
log("\n2. Report and block");
await addUser(CAROL, "carol");
await befriend(BOB, CAROL);
await befriend(ALICE, CAROL);
const request = await db.query(
  `insert into public.put_me_on_requests (owner_id, prompt, expires_at)
   values ($1, 'slow-burn thriller', now() + interval '3 days') returning id`,
  [CAROL]
);
const requestId = request.rows[0].id;
const expect = (label, r, shouldAllow) => record(r.ok === shouldAllow, label, outcome(r));
const recommend = (from, to) =>
  asUser(from, `insert into public.recommendations (from_user_id, to_user_id, tmdb_id, media_type) values ($1, $2, 603, 'movie')`, [from, to]);
const answer = (from) =>
  asUser(from, `insert into public.put_me_on_responses (request_id, from_user_id, tmdb_id, media_type) values ($1, $2, 603, 'movie')`, [requestId, from]);

expect("logged out cannot block", await asAnon("select public.block_user($1)", [BOB]), false);
expect("cannot block yourself", await asUser(CAROL, "select public.block_user($1)", [CAROL]), false);
expect("carol blocks bob", await asUser(CAROL, "select public.block_user($1)", [BOB]), true);
const pair = await db.query(
  `select count(*)::int as n from public.friendships
   where (user_id = $1 and friend_id = $2) or (user_id = $2 and friend_id = $1)`,
  [BOB, CAROL]
);
record(pair.rows[0].n === 0, "blocking removes the friendship", `${pair.rows[0].n} rows left`);
expect("bob cannot recommend to carol", await recommend(BOB, CAROL), false);
expect("carol cannot recommend to bob", await recommend(CAROL, BOB), false);
expect("bob cannot re-add carol",
  await asUser(BOB, `insert into public.friendships (user_id, friend_id, status) values ($1, $2, 'accepted')`, [BOB, CAROL]), false);
expect("bob cannot answer carol's request", await answer(BOB), false);
expect("alice can still answer carol's request", await answer(ALICE), true);
expect("the same film can't be put on twice for one request", await answer(ALICE), false);
expect("alice hides a poster without picking a still",
  await asUser(ALICE, `insert into public.user_title_stills (user_id, tmdb_id, media_type, hide_poster) values ($1, 603, 'movie', true)`, [ALICE]), true);
expect("bob cannot change alice's stills",
  await asUser(BOB, `insert into public.user_title_stills (user_id, tmdb_id, media_type, hide_poster) values ($1, 604, 'movie', true)`, [ALICE]), false);
const bobSeesBlocks = await asUser(BOB, "select * from public.user_blocks");
record(bobSeesBlocks.ok && bobSeesBlocks.rows.length === 0, "blocked person can't see the block", `${bobSeesBlocks.rows?.length ?? "?"} rows`);
expect("alice reports carol's request",
  await asUser(ALICE, `insert into public.content_reports (reported_user_id, content_type, content_id, reason) values ($1, 'put_me_on_request', $2, 'spam')`, [CAROL, requestId]), true);
expect("cannot file a report as someone else",
  await asUser(ALICE, `insert into public.content_reports (reporter_id, reported_user_id, content_type, reason) values ($1, $2, 'user', 'spam')`, [BOB, CAROL]), false);
expect("cannot file a report already actioned",
  await asUser(ALICE, `insert into public.content_reports (reported_user_id, content_type, reason, status) values ($1, 'user', 'spam', 'actioned')`, [CAROL]), false);
const carolSeesReports = await asUser(CAROL, "select * from public.content_reports");
record(carolSeesReports.ok && carolSeesReports.rows.length === 0, "reported person can't see reports", `${carolSeesReports.rows?.length ?? "?"} rows`);
expect("carol unblocks bob", await asUser(CAROL, "select public.unblock_user($1)", [BOB]), true);
expect("bob can add carol again",
  await asUser(BOB, `insert into public.friendships (user_id, friend_id, status) values ($1, $2, 'accepted')`, [BOB, CAROL]), true);

// ---------------------------------------------------------------------------
log("\n3. Account deletion");
await addUser(DAVE, "dave");
await befriend(DAVE, BOB);
const rec = await db.query(
  `insert into public.recommendations (from_user_id, to_user_id, tmdb_id, media_type) values ($1, $2, 680, 'movie') returning id`,
  [DAVE, BOB]
);
await db.query(`insert into public.ratings (recommendation_id, user_id, rating_value) values ($1, $2, 4)`, [rec.rows[0].id, BOB]);
const usersBefore = (await db.query(`select count(*)::int as n from public.users`)).rows[0].n;

expect("logged out cannot delete", await asAnon("select public.delete_my_account()"), false);
expect("dave deletes his account", await asUser(DAVE, "select public.delete_my_account()"), true);
const leftovers = (
  await db.query(
    `select (select count(*) from auth.users where id = $1)::int as auth_user,
            (select count(*) from public.users where id = $1)::int as profile,
            (select count(*) from public.friendships where user_id = $1 or friend_id = $1)::int as friendships,
            (select count(*) from public.recommendations where from_user_id = $1 or to_user_id = $1)::int as recs,
            (select count(*) from public.ratings where recommendation_id = $2)::int as ratings_on_his_recs`,
    [DAVE, rec.rows[0].id]
  )
).rows[0];
const leftoverTotal = Object.values(leftovers).reduce((sum, n) => sum + n, 0);
record(leftoverTotal === 0, "all of dave's data is gone", leftoverTotal ? JSON.stringify(leftovers) : "");
const usersAfter = (await db.query(`select count(*)::int as n from public.users`)).rows[0].n;
record(usersAfter === usersBefore - 1, "nobody else was deleted", `${usersBefore} -> ${usersAfter} users`);

// ---------------------------------------------------------------------------
log("\n4. Push notifications");
await addUser(ERIN, "erin");
await addUser(FRANK, "frank");
await addUser(GRACE, "grace");
const ERIN_TOKEN = "ExponentPushToken[erin-phone]";
const FRANK_TOKEN = "ExponentPushToken[frank-phone]";
const lastCall = async () => (await db.query(`select coalesce(max(id), 0)::int as id from net.test_calls`)).rows[0].id;
/** Who got a push since call id `after`: [{to, title, body, type}] */
const pushesSince = async (after) =>
  (await db.query(`select body from net.test_calls where id > $1 order by id`, [after])).rows.flatMap((r) =>
    r.body.map((m) => ({ to: m.to, title: m.title, body: m.body, type: m.data?.type }))
  );

expect("logged out cannot register a token", await asAnon("select public.register_push_token($1)", [ERIN_TOKEN]), false);
expect("junk token refused", await asUser(ERIN, "select public.register_push_token($1)", ["hello"]), false);
expect("erin registers her phone", await asUser(ERIN, "select public.register_push_token($1, 'ios')", [ERIN_TOKEN]), true);
expect("frank registers his phone", await asUser(FRANK, "select public.register_push_token($1, 'ios')", [FRANK_TOKEN]), true);
const frankSees = await asUser(FRANK, "select token from public.push_tokens");
record(frankSees.ok && frankSees.rows.length === 1 && frankSees.rows[0].token === FRANK_TOKEN,
  "tokens are private to their owner", `${frankSees.rows?.length ?? "?"} visible`);
expect("cannot write tokens directly",
  await asUser(FRANK, "insert into public.push_tokens (token, user_id) values ('ExponentPushToken[x]', $1)", [ERIN]), false);
expect("cannot call send_push",
  await asUser(FRANK, "select private.send_push($1, 't', 'b', '{}')", [ERIN]), false);

let mark = await lastCall();
await asUser(FRANK, `insert into public.friendships (user_id, friend_id, status) values ($1, $2, 'accepted')`, [FRANK, ERIN]);
let got = await pushesSince(mark);
record(got.length === 1 && got[0].to === ERIN_TOKEN && got[0].type === "new_friend" && got[0].body.includes("@frank"),
  "new friend: erin is told frank added her", JSON.stringify(got));

mark = await lastCall();
expect("frank recommends to erin", await recommend(FRANK, ERIN), true);
got = await pushesSince(mark);
record(got.length === 1 && got[0].to === ERIN_TOKEN && got[0].type === "received",
  "recommendation: only erin is pushed", JSON.stringify(got));

await befriend(FRANK, GRACE);
expect("grace registers her phone",
  await asUser(GRACE, "select public.register_push_token($1)", ["ExponentPushToken[grace-phone]"]), true);
expect("erin turns off Put Me On pushes",
  await asUser(ERIN, "update public.users set push_put_me_on = false where id = $1", [ERIN]), true);
mark = await lastCall();
const frankRequest = await asUser(FRANK,
  `insert into public.put_me_on_requests (owner_id, prompt, expires_at) values ($1, 'cozy anime', now() + interval '3 days') returning id`, [FRANK]);
got = await pushesSince(mark);
record(got.length === 1 && got[0].to === "ExponentPushToken[grace-phone]" && got[0].type === "put_me_on_request",
  "request: friends pushed, opted-out erin skipped", JSON.stringify(got));
expect("erin turns Put Me On pushes back on",
  await asUser(ERIN, "update public.users set push_put_me_on = true where id = $1", [ERIN]), true);

mark = await lastCall();
await asUser(FRANK,
  `insert into public.put_me_on_requests (owner_id, prompt, audience, friend_ids, expires_at)
   values ($1, 'one for grace', 'selected', array[$2::uuid], now() + interval '3 days')`, [FRANK, GRACE]);
got = await pushesSince(mark);
record(got.length === 1 && got[0].to === "ExponentPushToken[grace-phone]",
  "selected request: only the chosen friend", JSON.stringify(got.map((g) => g.to)));

mark = await lastCall();
expect("erin answers frank's request",
  await asUser(ERIN, `insert into public.put_me_on_responses (request_id, from_user_id, tmdb_id, media_type) values ($1, $2, 129, 'movie')`,
    [frankRequest.rows?.[0]?.id, ERIN]), true);
got = await pushesSince(mark);
record(got.length === 1 && got[0].to === FRANK_TOKEN && got[0].type === "put_me_on_response" && got[0].body.includes("cozy anime"),
  "answer: request owner frank is pushed", JSON.stringify(got));

// Expo says erin's phone is gone: the next send removes her token.
const erinSend = (await db.query(`select request_id from private.push_sends where $1 = any(tokens) order by request_id desc limit 1`, [ERIN_TOKEN])).rows[0];
await db.query(`insert into net._http_response (id, status_code, content) values ($1, 200, $2)`, [
  erinSend?.request_id ?? -1,
  JSON.stringify({ data: [{ status: "error", details: { error: "DeviceNotRegistered" } }] })
]);
await recommend(ERIN, FRANK);
const erinTokens = (await db.query(`select count(*)::int as n from public.push_tokens where token = $1`, [ERIN_TOKEN])).rows[0].n;
record(erinTokens === 0, "unregistered phones are pruned", `${erinTokens} left`);

expect("frank cannot remove grace's token (no error, no effect)",
  await asUser(FRANK, "select public.unregister_push_token($1)", ["ExponentPushToken[grace-phone]"]), true);
const graceLeft = (await db.query(`select count(*)::int as n from public.push_tokens where user_id = $1`, [GRACE])).rows[0].n;
record(graceLeft === 1, "other people's tokens survive unregister", `${graceLeft} left`);
expect("frank signs out", await asUser(FRANK, "select public.unregister_push_token($1)", [FRANK_TOKEN]), true);
const frankLeft = (await db.query(`select count(*)::int as n from public.push_tokens where user_id = $1`, [FRANK])).rows[0].n;
record(frankLeft === 0, "sign-out removes your token", `${frankLeft} left`);

// ---------------------------------------------------------------------------
if (failures.length) {
  console.log(`\nDB TEST: FAIL (${failures.length})`);
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
}
console.log("\nDB TEST: PASS");
