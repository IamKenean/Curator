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
  "delete-account.sql", "moderation.sql", "push-notifications.sql", "film-swap-fixes.sql",
  "profile-backdrops.sql", "quote-requests.sql", "title-search.sql", "starter-friends.sql",
  "daily-features.sql", "lock-down-rpcs.sql", "release-hardening.sql",
  "report-alerts.sql"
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
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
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
    // Direct db.query calls below act as the SQL editor: no signed-in user.
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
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
for (const type of ["review", "recommendation", "list", "ranking", "weekly_pick", "swap"]) {
  expect(`a ${type} can be reported`,
    await asUser(ALICE, `insert into public.content_reports (reported_user_id, content_type, content_id, reason) values ($1, $2, 'x', 'spam')`, [CAROL, type]), true);
}
expect("an unknown report type is refused",
  await asUser(ALICE, `insert into public.content_reports (reported_user_id, content_type, reason) values ($1, 'nonsense', 'spam')`, [CAROL]), false);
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
log("\n5. Release hardening (release-hardening.sql)");
const [HANA, IVAN, JUDE, KAI, LENA] = [1, 2, 3, 4, 5].map((n) => `88888888-8888-4888-8888-88888888888${n}`);
for (const [id, name] of [[HANA, "hana"], [IVAN, "ivan"], [JUDE, "jude"], [KAI, "kai"], [LENA, "lena"]]) await addUser(id, name);
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const near = (a, b) => a != null && Math.abs(Number(a) - b) < 0.0005;

// Friendships and recommendations can't be repointed or rewritten.
await befriend(HANA, IVAN);
await befriend(IVAN, JUDE);
expect("hana can't turn her friendship with ivan into one with kai",
  await asUser(HANA, "update public.friendships set friend_id = $1 where user_id = $2 and friend_id = $3", [KAI, HANA, IVAN]), false);
await db.query("insert into public.friendships (user_id, friend_id, status) values ($1, $2, 'pending')", [HANA, LENA]);
expect("an old pending request can still be accepted",
  await asUser(LENA, "update public.friendships set status = 'accepted' where user_id = $1 and friend_id = $2", [HANA, LENA]), true);
await db.query("delete from public.friendships where user_id = $1 and friend_id = $2", [HANA, LENA]);

expect("hana can't recommend to a stranger", await recommend(HANA, KAI), false);
const sendRec = async (from, to, tmdb, estimate) =>
  asUser(from, `insert into public.recommendations (from_user_id, to_user_id, tmdb_id, media_type, reason, estimated_rating)
    values ($1, $2, $3, 'movie', 'trust me', $4) returning id`, [from, to, tmdb, estimate]);
const rec1 = await sendRec(HANA, IVAN, 603, 4);
expect("hana recommends to her friend ivan", rec1, true);
const rec1Id = rec1.rows?.[0]?.id;
expect("ivan can't rewrite hana's estimate or reason",
  await asUser(IVAN, "update public.recommendations set estimated_rating = 1, reason = 'x' where id = $1", [rec1Id]), false);

// Journal and trust.
const journal = (user, recId, viewer, friend, type, extra = "'nice'") =>
  asUser(user, `insert into public.calibration_events (recommendation_id, viewer_user_id, friend_user_id, event_type, tmdb_id,
      media_type, actual_rating, rec_accuracy, trust_after, trust_delta_percent, notes, rated_at)
    values ($1, $2, $3, $4, 999, 'tv', 0.5, 0, 0, -100, ${extra}, now())`, [recId, viewer, friend, type]);
expect("jude can't write in other people's journals", await journal(JUDE, rec1Id, IVAN, HANA, "received"), false);
expect("the sender can't write it either", await journal(HANA, rec1Id, IVAN, HANA, "received"), false);
expect("nothing to log before it is rated", await journal(IVAN, rec1Id, IVAN, HANA, "received"), false);
const rate = (user, recId, stars, notes = null) =>
  asUser(user, `insert into public.ratings (recommendation_id, user_id, rating_value, notes, is_favorite) values ($1, $2, $3, $4, true)`,
    [recId, user, stars, notes]);
expect("ivan rates it", await rate(IVAN, rec1Id, 3, "good one"), true);
const after = await one(
  `select (select status from public.recommendations where id = $1) as status,
          (select rating_value from public.title_ratings where user_id = $2 and tmdb_id = 603) as title_rating,
          (select score from public.trust_scores where user_id = $2 and friend_id = $3) as trust,
          (select count(*)::int from public.calibration_events where recommendation_id = $1) as events`, [rec1Id, IVAN, HANA]);
record(after.status === "watched" && Number(after.title_rating) === 3 && near(after.trust, 0.75) && after.events === 2,
  "one rating saves status, title rating, trust, journal", JSON.stringify(after));
// The calls installed app versions make next must not fail or change anything.
expect("old app: marks it watched", await asUser(IVAN, "update public.recommendations set status = 'watched' where id = $1", [rec1Id]), true);
const upsertTrust = (user, friend, score) =>
  asUser(user, `insert into public.trust_scores (user_id, friend_id, score, total_recs) values ($1, $2, $3, 50)
    on conflict (user_id, friend_id) do update set score = excluded.score, total_recs = excluded.total_recs`, [user, friend, score]);
expect("old app: saves a trust score", await upsertTrust(IVAN, HANA, 1), true);
let trust = await one("select score, total_recs from public.trust_scores where user_id = $1 and friend_id = $2", [IVAN, HANA]);
record(near(trust.score, 0.75) && trust.total_recs === 1, "a made-up trust score is replaced", JSON.stringify(trust));
await upsertTrust(JUDE, HANA, 1);
record(!(await one("select 1 from public.trust_scores where user_id = $1", [JUDE])), "no trust score without a rating");
expect("old app: logs both journal rows",
  await asUser(IVAN, `insert into public.calibration_events (recommendation_id, viewer_user_id, friend_user_id, event_type, tmdb_id,
      media_type, actual_rating, rec_accuracy, trust_after, trust_delta_percent, rated_at)
    values ($1, $2, $3, 'received', 603, 'movie', 3, 0.75, 0.75, 75, now()), ($1, $3, $2, 'sent_response', 603, 'movie', 3, 0.75, 0.75, 75, now())`,
    [rec1Id, IVAN, HANA]), true);
const rec2Id = (await sendRec(HANA, IVAN, 680, 5)).rows?.[0]?.id;
await rate(IVAN, rec2Id, 5, "wow");
const events = (await db.query(`select * from public.calibration_events where recommendation_id = any($1) order by rated_at, event_type`, [[rec1Id, rec2Id]])).rows;
const second = events.find((e) => e.recommendation_id === rec2Id && e.event_type === "received");
const secondSent = events.find((e) => e.recommendation_id === rec2Id && e.event_type === "sent_response");
record(events.length === 4 && second?.viewer_user_id === IVAN && second.friend_user_id === HANA && Number(second.actual_rating) === 5
    && near(second.trust_before, 0.75) && near(second.trust_after, 0.875) && second.notes === "wow" && second.reason === "trust me",
  "journal values come from the real rating", JSON.stringify({ n: events.length, before: second?.trust_before, after: second?.trust_after }));
record(secondSent?.viewer_user_id === HANA && secondSent.friend_user_id === IVAN && secondSent.notes === null,
  "the sender's journal gets its row, without notes");
await asUser(IVAN, "delete from public.calibration_events where recommendation_id = $1", [rec2Id]);
await journal(IVAN, rec2Id, KAI, JUDE, "received", "'forged'");
const redone = await one("select * from public.calibration_events where recommendation_id = $1 and event_type = 'received'", [rec2Id]);
record(redone?.viewer_user_id === IVAN && redone.friend_user_id === HANA && redone.tmdb_id === 680 && redone.notes === "wow"
    && !!(await one("select 1 from public.calibration_events where recommendation_id = $1 and event_type = 'sent_response'", [rec2Id])),
  "forged journal fields are overwritten; delete reaches only your own", JSON.stringify(redone ?? null).slice(0, 80));
expect("rating the same recommendation twice is refused", await rate(IVAN, rec1Id, 5), false);

// Totals.
const totals = await asUser(JUDE, "select * from public.get_profile_stats($1)", [HANA]);
record(totals.ok && totals.rows[0].sent === 2 && totals.rows[0].responses === 2, "a friend of a friend sees hana's real totals", JSON.stringify(totals.rows));
expect("logged out can't read totals", await asAnon("select * from public.get_profile_stats($1)", [HANA]), false);

// Film swaps.
const picksOf = (...films) => JSON.stringify(films.map(([id, title]) => ({ id, media_type: "movie", title, poster_path: "/p.jpg" })));
await db.query("update public.users set swap_picks = $2 where id = $1", [JUDE, picksOf([11, "Star Wars"])]);
await db.query("update public.users set swap_picks = $2 where id = $1", [KAI, picksOf([12, "Finding Nemo"])]);
await asUser(JUDE, "select public.register_push_token('ExponentPushToken[jude-phone]')");
expect("no saved picks (said no at setup): can't be put in a swap", await asUser(LENA, "select public.join_film_swap()"), false);
expect("jude waits for a swap", await asUser(JUDE, "select public.join_film_swap()"), true);
const swap = await asUser(KAI, "select public.join_film_swap('UTC') as id");
const swapId = swap.rows?.[0]?.id;
record(!!swapId, "kai is matched with jude");
const respond = (user, response, fn = "respond_film_swap") =>
  asUser(user, `select public.${fn}($1, $2)`, [swapId, JSON.stringify(response)]);
const goodAnswer = { tmdb_id: 11, media_type: "movie", title: "CLICK evil.example", poster_path: "x", action: "rated", stars: 4.5, seen_all: false };
expect("a film outside the swap is refused", await respond(KAI, { ...goodAnswer, tmdb_id: 99 }), false);
expect("made-up stars are refused", await respond(KAI, { ...goodAnswer, stars: "5 visit evil.example" }), false);
expect("9 stars are refused", await respond(KAI, { ...goodAnswer, stars: 9 }), false);
expect("junk from the inbox is a quiet no-op", await respond(KAI, { ...goodAnswer, tmdb_id: 99 }, "respond_film_swap_if_open"), true);
expect("kai puts jude's film in the inbox",
  await asUser(KAI, "select public.select_film_swap_inbox($1, $2)", [swapId, picksOf([11, "Star Wars"])]), true);
mark = await lastCall();
const swapRec = await one("select id from public.recommendations where film_swap_id = $1 and to_user_id = $2", [swapId, KAI]);
expect("kai rates it from the inbox", await rate(KAI, swapRec?.id, 4.5), true);
got = await pushesSince(mark);
record(got.length === 1 && got[0].body === "@kai rated Star Wars 4.5★.", "the push names the real film and stars", JSON.stringify(got));
expect("kai changes the answer to a save", await respond(KAI, { ...goodAnswer, action: "saved", stars: null, seen_all: true }), true);
const stored = (await one("select coalesce(a_response, b_response) as r from public.film_swaps where id = $1", [swapId])).r;
record(stored.title === "Star Wars" && stored.poster_path === "/p.jpg" && stored.action === "saved" && stored.seen_all === true && stored.stars === null,
  "the answer keeps the pick's own title", JSON.stringify(stored));
expect("jude adds extra picks", await asUser(JUDE, "select public.add_film_swap_extra_picks($1, $2)", [swapId, picksOf([13, "Up"])]), true);
expect("kai can answer with an extra pick", await respond(KAI, { ...goodAnswer, tmdb_id: 13, stars: 5 }), true);

// Public request from a stranger, then the recommendation that goes with the answer.
const publicRequest = async (owner) => (await asUser(owner,
  `insert into public.put_me_on_requests (owner_id, prompt, audience, expires_at) values ($1, 'surprise me', 'public', now() + interval '7 days') returning id`, [owner])).rows?.[0]?.id;
const lenaRequest = await publicRequest(LENA);
const reply = (from, req, tmdb) =>
  asUser(from, `insert into public.put_me_on_responses (request_id, from_user_id, tmdb_id, media_type) values ($1, $2, $3, 'movie')`, [req, from, tmdb]);
for (const [who, film] of [[HANA, 21], [IVAN, 22], [JUDE, 23]]) await reply(who, lenaRequest, film);
expect("kai gives the 4th and last answer to a stranger", await reply(KAI, lenaRequest, 24), true);
expect("and can send that film", await sendRec(KAI, LENA, 24, 4), true);
expect("but not another film", await sendRec(KAI, LENA, 25, 4), false);
expect("a request can't stay open for a year",
  await asUser(LENA, `insert into public.put_me_on_requests (owner_id, prompt, expires_at) values ($1, 'x', now() + interval '1 year')`, [LENA]), false);

// Blocks.
const count = async (user, sql, params) => (await asUser(user, sql, params)).rows?.length ?? -1;
await db.query(`insert into public.published_rankings (user_id, list_type, title, films_snapshot) values ($1, 'all-time', 'Kai top 10', '[]')`, [KAI]);
await db.query(`insert into public.curator_lists (owner_id, name, visibility) values ($1, 'Public list', 'public')`, [KAI]);
const kaiRequest = await publicRequest(KAI);
const sees = async (who) => [
  await count(who, "select 1 from public.users where id = $1", [KAI]),
  await count(who, "select 1 from public.put_me_on_requests where id = $1", [kaiRequest]),
  await count(who, "select 1 from public.published_rankings where user_id = $1", [KAI]),
  await count(who, "select 1 from public.get_published_rankings() where user_id = $1", [KAI]),
  await count(who, "select 1 from public.curator_lists where owner_id = $1", [KAI])
].join();
record((await sees(JUDE)) === "1,1,1,1,1", "before a block jude sees kai everywhere", await sees(JUDE));
await db.query("update public.film_swaps set status = 'active' where id = $1", [swapId]);
expect("kai blocks jude", await asUser(KAI, "select public.block_user($1)", [JUDE]), true);
record((await sees(JUDE)) === "0,0,0,0,0", "after it jude sees nothing of kai", await sees(JUDE));
record((await count(KAI, "select 1 from public.users where id = $1", [JUDE])) === 1, "kai still finds jude, to unblock");
record((await one("select status from public.film_swaps where id = $1", [swapId])).status === "expired", "the block ends their swap");
await db.query("delete from public.film_swaps");
await asUser(JUDE, "select public.join_film_swap()");
const rematch = await asUser(KAI, "select public.join_film_swap() as id");
record(rematch.ok && rematch.rows[0].id === null, "blocked people aren't matched again", JSON.stringify(rematch.rows ?? rematch.err));
expect("a client can't ask who blocked them", await asUser(JUDE, "select private.is_blocked_pair($1, $2)", [KAI, JUDE]), false);
const rec3Id = (await sendRec(HANA, IVAN, 550, 4)).rows?.[0]?.id;
await asUser(HANA, "select public.block_user($1)", [IVAN]);
expect("ivan can still rate an older rec after hana blocked him", await rate(IVAN, rec3Id, 4), true);
record((await db.query("select 1 from public.calibration_events where recommendation_id = $1", [rec3Id])).rows.length === 1, "but hana's journal gets nothing");
await asUser(HANA, "select public.unblock_user($1)", [IVAN]);
await befriend(HANA, IVAN);

// Rec of the Week.
const pick = (user, day) => asUser(user,
  `insert into public.rec_of_week_submissions (user_id, tmdb_id, media_type, week_start) values ($1, 603, 'movie', current_date + $2::int) returning id`, [user, day]);
const hanaPick = (await pick(HANA, 0)).rows?.[0]?.id;
expect("no picks for next month", await pick(HANA, 30), false);
const voteFor = (user, submission, day = 0) => asUser(user,
  `insert into public.rec_of_week_votes (voter_id, submission_id, week_start) values ($1, $2, current_date + $3::int)`, [user, submission, day]);
expect("no voting for yourself", await voteFor(HANA, hanaPick), false);
expect("no voting on another week", await voteFor(IVAN, hanaPick, -1), false);
expect("no voting for a stranger's pick", await voteFor(LENA, hanaPick), false);
expect("ivan votes for his friend hana", await voteFor(IVAN, hanaPick), true);
expect("and can move the vote", await asUser(IVAN, "update public.rec_of_week_votes set submission_id = $1 where voter_id = $2", [hanaPick, IVAN]), true);
record((await count(HANA, "select 1 from public.rec_of_week_votes")) === 1 && (await count(LENA, "select 1 from public.rec_of_week_votes")) === 0,
  "votes show only on picks you can see");

// Text filter, names and sizes.
const bio = (text) => asUser(HANA, "update public.users set bio = $1 where id = $2", [text, HANA]);
expect("a slur in a bio is refused", await bio("you f4ggot"), false);
expect("a threat in a note is refused", await rate(IVAN, (await sendRec(HANA, IVAN, 13, 4)).rows?.[0]?.id, 4, "kill yourself"), false);
const ordinary = ["Kill Bill, Dick Van Dyke, Dressed to Kill", "a raccoon sniggers at spicy food", "Shaft, Django Unchained, Moby Dick", "Niger, Nigeria, niggling doubts"];
const blockedOrdinary = [];
for (const text of ordinary) if (!(await bio(text)).ok) blockedOrdinary.push(text);
record(blockedOrdinary.length === 0, "ordinary film talk passes", blockedOrdinary.join(" | "));
const csv = fs.readFileSync(path.join(SQL_DIR, "..", "assets", "splash-quotes.csv"), "utf8").split("\n");
const caught = (await db.query("select line from unnest($1::text[]) as line where private.has_banned_text(line)", [csv])).rows.map((r) => r.line);
record(caught.length === 0, "every splash line can go on a profile", caught.join(" | "));
const rename = (name) => asUser(HANA, "update public.users set username = $1 where id = $2 returning username", [name, HANA]);
expect("a name with spaces and symbols is refused", await rename("cu\u0433ator team!"), false);
expect("a 25-letter name is refused", await rename("a".repeat(25)), false);
const renamed = await rename(" Hana_2 ");
record(renamed.ok && renamed.rows[0].username === "hana_2", "capitals and outer spaces are tidied", outcome(renamed));
await db.query("update public.users set username = 'Old.Name' where id = $1", [LENA]);
expect("an older odd name doesn't block saving a bio",
  await asUser(LENA, "update public.users set username = 'Old.Name', bio = 'hi' where id = $1", [LENA]), true);
expect("a giant profile is refused",
  await asUser(HANA, "update public.users set profile_backdrops = to_jsonb(repeat('x', 9000)) where id = $1", [HANA]), false);

// Sign-up names.
const signUp = async (n, meta) => {
  const id = `${n}9999999-9999-4999-8999-999999999999`;
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [id, `real.name${n}@test.dev`, meta]);
  return (await one("select username from public.users where id = $1", [id])).username;
};
record((await signUp(1, null)) === "curator_199999999999", "no name at sign-up: never the email");
record((await signUp(2, { username: "Mia_K" })) === "mia_k", "a normal sign-up name is kept");
record((await signUp(3, { username: "faggot" })).startsWith("curator_"), "a slur at sign-up gets a neutral name");

// Limits.
const spam = [];
for (let i = 0; i < 101; i++) spam.push((await sendRec(IVAN, HANA, 1000 + i, 4)).ok);
record(spam.slice(0, 100).every(Boolean) && !spam[100], "100 recommendations a day, not 101", `${spam.filter(Boolean).length} sent`);
await asUser(IVAN, "delete from public.recommendations where from_user_id = $1 and status = 'pending'", [IVAN]);
expect("deleting them doesn't reset the limit", await sendRec(IVAN, HANA, 2000, 4), false);
await asUser(KAI, "select public.register_push_token('ExponentPushToken[kai-phone]')");
mark = await lastCall();
await befriend(LENA, KAI);
for (let i = 0; i < 25; i++) await sendRec(LENA, KAI, 3000 + i, 4);
record((await pushesSince(mark)).length === 21, "20 pushes a day from one person", `${(await pushesSince(mark)).length} incl. 1 server push`);

// Report alerts (report-alerts.sql).
const report = (from, about, type = "review") => asUser(from,
  `insert into public.content_reports (reported_user_id, content_type, content_id, content_excerpt, reason) values ($1, $2, 'x', 'private words', 'harassment')`, [about, type]);
await db.query("delete from public.user_blocks");
mark = await lastCall();
expect("a report goes through with no moderator set", await report(IVAN, LENA), true);
record((await pushesSince(mark)).length === 0, "and nobody is pushed");
expect("users can't make themselves moderators",
  await asUser(IVAN, "insert into private.moderators (user_id) values ($1)", [IVAN]), false);
await db.query("insert into private.moderators (user_id) values ($1)", [KAI]);
mark = await lastCall();
await report(IVAN, HANA, "weekly_pick");
got = await pushesSince(mark);
record(got.length === 1 && got[0].to === "ExponentPushToken[kai-phone]" && got[0].type === "report"
  && got[0].body === `Harassment: weekly pick by @${(await one("select username from public.users where id = $1", [HANA])).username}. Review it within 24 hours.`,
  "a report alerts only the moderator, without the reporter or the text", JSON.stringify(got));
mark = await lastCall();
await asUser(JUDE, "select public.block_user($1)", [KAI]);
await report(JUDE, KAI, "user");
await report(LENA, IVAN);
record((await pushesSince(mark)).length === 2, "blocking the moderator or the 20-push limit doesn't stop the alert",
  JSON.stringify(await pushesSince(mark)));
await db.exec("alter function net.http_post rename to http_post_off");
expect("a report still saves when the alert can't be sent", await report(IVAN, LENA), true);
await db.exec("alter function net.http_post_off rename to http_post");
await db.query("delete from public.user_blocks");

// Avatars, and running the file twice.
await db.query("insert into storage.objects (bucket_id, name) values ('avatars', $1), ('avatars', $2)", [`${HANA}/a.jpg`, `${IVAN}/a.jpg`]);
await db.exec("grant select on storage.objects to anon, authenticated");
record((await count(HANA, "select 1 from storage.objects")) === 1 && (await asAnon("select 1 from storage.objects")).rows?.length === 0,
  "you can list only your own avatar files");
expect("hana can still delete her account", await asUser(HANA, "select public.delete_my_account()"), true);
const rerun = await db.exec(fs.readFileSync(path.join(SQL_DIR, "release-hardening.sql"), "utf8"));
const checklist = rerun.at(-1).rows;
record(checklist.length === 7 && checklist.every((row) => row.ok), "re-running is safe and its checklist is all true",
  checklist.filter((row) => !row.ok).map((row) => row.check).join("; "));

// An out-of-date database is told every file it still needs, and nothing changes.
await db.exec(`alter table public.rec_of_week_submissions drop column backdrop_path;
  alter table public.users drop column profile_backdrops;
  drop table public.quote_requests; drop function public.film_swap_week_end(text, timestamptz);`);
let stopped = "";
await db.exec(fs.readFileSync(path.join(SQL_DIR, "release-hardening.sql"), "utf8")).catch((error) => (stopped = error.message));
await db.exec("rollback");
record(stopped.includes("order: rec-of-week-still.sql, film-swap-fixes.sql, profile-backdrops.sql, quote-requests.sql. Then"),
  "an out-of-date database gets the full list", stopped);

// ---------------------------------------------------------------------------
if (failures.length) {
  console.log(`\nDB TEST: FAIL (${failures.length})`);
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
}
console.log("\nDB TEST: PASS");
