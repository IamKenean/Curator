// Adds the trailer's cast to LOCAL Supabase only. Re-running replaces its own @trailer.test accounts, nothing else.
// Usage: node capture/seed.mjs   (needs npm run db:local:start)
import { execSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const APP = fileURLToPath(new URL("../../../Curator/", import.meta.url));
const { createClient } = createRequire(APP + "package.json")("@supabase/supabase-js");
const status = Object.fromEntries(
  execSync("npx --yes supabase@3.7.0 status -o env", { cwd: APP, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    .split(/\r?\n/).map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/)).filter(Boolean).map((m) => [m[1], m[2]])
);
if (!["127.0.0.1", "localhost"].includes(new URL(status.API_URL).hostname)) throw new Error("Refusing: not a local database");
const { password } = JSON.parse(fs.readFileSync(APP + "supabase/seed/test-accounts.json", "utf8"));
const tmdbKey = fs.readFileSync(APP + ".env", "utf8").match(/^(?:EXPO_PUBLIC_)?TMDB_API_KEY=(.+)$/m)[1].trim().replace(/^["']|["']$/g, "");
const db = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const must = async (label, q) => { const { data, error } = await q; if (error) throw new Error(`${label}: ${error.message}`); return data; };
const iso = (days) => new Date(Date.now() + days * 864e5).toISOString();

// key: [title, year]
const TITLES = {
  mood: ["In the Mood for Love", 2000], paradiso: ["Cinema Paradiso", 1988], stalker: ["Stalker", 1979], mulholland: ["Mulholland Drive", 2001],
  odyssey: ["2001: A Space Odyssey", 1968], paris: ["Paris, Texas", 1984], samurai: ["Seven Samurai", 1954], blade: ["Blade Runner", 1982],
  redshoes: ["The Red Shoes", 1948], perfectblue: ["Perfect Blue", 1998], dtrt: ["Do the Right Thing", 1989], aftersun: ["Aftersun", 2022],
  moonlight: ["Moonlight", 2016], blood: ["There Will Be Blood", 2007], haine: ["La Haine", 1995], chungking: ["Chungking Express", 1994],
  sunrise: ["Before Sunrise", 1995], whiplash: ["Whiplash", 2014], yiyi: ["Yi Yi", 2000], perfectdays: ["Perfect Days", 2023],
  pastlives: ["Past Lives", 2023], alien: ["Alien", 1979], taxi: ["Taxi Driver", 1976], psycho: ["Psycho", 1960], vertigo: ["Vertigo", 1958],
  casablanca: ["Casablanca", 1943], shining: ["The Shining", 1980], heat: ["Heat", 1995], burning: ["Burning", 2018], portrait: ["Portrait of a Lady on Fire", 2019],
  parasite: ["Parasite", 2019], spirited: ["Spirited Away", 2001], zodiac: ["Zodiac", 2007], nocountry: ["No Country for Old Men", 2007], godfather: ["The Godfather", 1972]
};
const films = Object.fromEntries(await Promise.all(Object.entries(TITLES).map(async ([k, [title, year]]) => {
  const r = await fetch(`https://api.themoviedb.org/3/search/movie?api_key=${tmdbKey}&query=${encodeURIComponent(title)}&primary_release_year=${year}`).then((x) => x.json());
  const hit = r.results?.find((m) => m.title === title) ?? r.results?.[0];
  if (!hit) throw new Error(`TMDB has no ${title} (${year})`);
  if (hit.title !== title) console.log(`  note: ${title} -> ${hit.title}`);
  return [k, { id: hit.id, media_type: "movie", title: hit.title, year: String(year), poster_path: hit.poster_path, backdrop: hit.backdrop_path }];
})));
const F = (k) => films[k];
const ref = (k) => ({ tmdb_id: F(k).id, media_type: "movie" });

// name: [bio, favourite, all-time Top 10]
const CAST = {
  iris: ["Front row, centre. Always.", "mood", "mood paris stalker mulholland blade chungking samurai alien whiplash moonlight"],
  theo: ["Will explain the ending. Didn't ask? Too late.", "blade", "blade alien stalker heat odyssey mood zodiac taxi blood samurai"],
  nadia: ["Cries at subtitles.", "portrait", "portrait mood pastlives aftersun moonlight paris yiyi redshoes sunrise mulholland"],
  marcus: ["Four hours is not long.", "samurai", "samurai godfather odyssey blood dtrt heat casablanca stalker paris vertigo"],
  june: ["Here for the last shot.", "aftersun", "aftersun chungking pastlives perfectdays sunrise mood whiplash haine yiyi spirited"],
  sol: ["Horror, then dessert.", "shining", "shining alien psycho perfectblue mulholland parasite burning blade nocountry vertigo"],
  wen: ["One more, then sleep.", "yiyi", "yiyi chungking mood burning parasite spirited perfectblue perfectdays paris samurai"],
  otto: ["Black and white is a colour.", "casablanca", "casablanca psycho vertigo samurai redshoes godfather taxi stalker alien whiplash"],
  lena: ["Stays for the credits.", "whiplash", "whiplash haine moonlight dtrt taxi mulholland blood heat paris portrait"]
};
const names = Object.keys(CAST);
const old = await must("list", db.auth.admin.listUsers({ perPage: 1000 }));
// One at a time: parallel deletes can deadlock on the rows friends share.
for (const u of old.users.filter((x) => x.email?.endsWith("@trailer.test"))) await must("remove", db.auth.admin.deleteUser(u.id));

const ids = {};
await Promise.all(names.map(async (n) => {
  const d = await must(`create ${n}`, db.auth.admin.createUser({ email: `${n}@trailer.test`, password, email_confirm: true, user_metadata: { username: n } }));
  ids[n] = d.user.id;
  const [bio, fav, top] = CAST[n];
  const keys = top.split(" ");
  await must(`profile ${n}`, db.from("users").update({
    username: n, bio, onboarded_at: iso(-60), swap_picks: keys.slice(0, 3).map(F),
    favorite_film_tmdb_id: F(fav).id, favorite_film_media_type: "movie", favorite_film_title: F(fav).title,
    favorite_film_year: F(fav).year, favorite_film_poster_path: F(fav).poster_path,
    profile_backdrops: { layout: "feature", slots: keys.slice(0, 3).map((k) => ({ tmdbId: F(k).id, mediaType: "movie", title: F(k).title, backdropPath: F(k).backdrop })), quote: null }
  }).eq("id", ids[n]));
}));
const pairs = names.flatMap((a, i) => names.slice(i + 1).map((b) => [a, b])).filter(([a], i) => a === "iris" || i % 2);
await must("friends", db.from("friendships").insert(pairs.map(([a, b]) => ({ user_id: ids[a], friend_id: ids[b], status: "accepted" }))));
await must("rankings", db.from("user_rankings").insert(names.flatMap((n) => CAST[n][2].split(" ").map((k, i) => ({ user_id: ids[n], list_type: "all-time", ...ref(k), rank_position: i + 1 })))));
await must("title ratings", db.from("title_ratings").insert(names.flatMap((n, u) => CAST[n][2].split(" ").map((k, i) => ({
  user_id: ids[n], ...ref(k), rating_value: [5, 5, 5, 4.5, 4.5, 4.5, 4, 4.5, 4, 4][i], is_favorite: i === 0, source: "standalone", rated_at: iso(-0.2 - i * 0.9 - u * 0.13)
})))));

// What friends sent Iris: [from, film, guessed stars, Iris's stars or null (still waiting), reason, her note]
const SENT = [
  ["nadia", "portrait", 5, 5, "Watch it alone. Then call me.", "I didn't call. I couldn't speak."],
  ["nadia", "pastlives", 4.5, 4.5, "The last walk home.", "The walk home."],
  ["nadia", "aftersun", 4.5, 5, "You'll get it at the very end.", "Under pressure, indeed."],
  ["theo", "heat", 4.5, 4, "The coffee scene.", "Fine. You were right."],
  ["theo", "zodiac", 4, 4, "The basement.", "Never going in a basement."],
  ["theo", "odyssey", 5, 4.5, "Biggest screen you can find.", "Bigger next time."],
  ["june", "sunrise", 4, 4.5, "Missed trains.", "Missed my train."],
  ["june", "perfectdays", 4.5, 4.5, "Slow down with this one.", "Bought a cassette."],
  ["june", "yiyi", 5, 5, "Three hours. You'll want four.", "Four."],
  ["sol", "burning", 4, 3, "Trust me.", "Still thinking about it."],
  ["sol", "perfectblue", 4.5, 4.5, "Don't read anything first.", "Glad I didn't."],
  ["sol", "psycho", 4, 4.5, "Yes, really. Again.", "Again."],
  ["wen", "parasite", 4.5, null, "Go in blind.", null],
  ["marcus", "godfather", 5, null, "It's time.", null],
  ["otto", "redshoes", 4.5, null, "Look at the colour.", null]
];
const byIris = [["nadia", "mood", 5, 5], ["theo", "paris", 4.5, 4.5], ["june", "chungking", 4.5, 5], ["sol", "mulholland", 4.5, 4.5], ["wen", "stalker", 4, null]];
const trust = new Map();
async function rec(from, to, k, est, got, reason, notes, n) {
  const [r] = await must(`rec ${k}`, db.from("recommendations").insert({
    from_user_id: ids[from], to_user_id: ids[to], ...ref(k), reason, estimated_rating: est, sender_rating: 5, status: got ? "watched" : "pending", created_at: iso(-30 + n)
  }).select("id"));
  if (!got) return;
  const rated = iso(-28 + n), acc = 1 - Math.abs(est - got) / 4.5;
  await must("rating", db.from("ratings").insert({ recommendation_id: r.id, user_id: ids[to], rating_value: got, notes, rated_at: rated }));
  const key = `${to}|${from}`, t = trust.get(key) ?? { sum: 0, n: 0 };
  const before = t.n ? t.sum / t.n : null; t.sum += acc; t.n++; trust.set(key, t);
  const after = t.sum / t.n;
  await must("journal", db.from("calibration_events").insert({
    recommendation_id: r.id, viewer_user_id: ids[to], friend_user_id: ids[from], event_type: "received", ...ref(k), estimated_rating: est, actual_rating: got,
    rec_accuracy: acc.toFixed(3), trust_before: before?.toFixed(3) ?? null, trust_after: after.toFixed(3),
    trust_delta_percent: Math.round((after - (before ?? after)) * 100), reason, notes, rated_at: rated
  }));
}
let n = 0;
for (const [from, k, est, got, reason, notes] of SENT) await rec(from, "iris", k, est, got, reason, notes, n++ * 1.7);
for (const [to, k, est, got] of byIris) await rec("iris", to, k, est, got, "For you.", null, n++ * 1.2);
// The cast swaps favourites this week, so these lead Home's "Popular This Week".
for (const [i, k] of ["paradiso", "blade", "spirited", "parasite", "whiplash"].entries())
  for (let j = 0; j < 4; j++) await rec(names[1 + ((i + j) % 8)], names[1 + ((i + j + 3) % 8)], k, 5, j ? 5 : 4.5, "This one.", null, 24 + j * 0.6 + i / 10);
await must("trust", db.from("trust_scores").insert([...trust].map(([key, t]) => { const [u, f] = key.split("|"); return { user_id: ids[u], friend_id: ids[f], score: (t.sum / t.n).toFixed(3), total_recs: t.n }; })));

const ask = (owner, prompt, genres, ex, audience = "all_friends") => ({ owner_id: ids[owner], prompt, audience, friend_ids: [], genres, example_films: ex.map(F), expires_at: iso(3) });
const reqs = await must("requests", db.from("put_me_on_requests").insert([
  ask("iris", "Something that ends on a perfect last shot", ["Drama"], ["paradiso", "portrait"]),
  ask("nadia", "A love story where nobody says it", ["Romance", "Drama"], ["mood", "pastlives"]),
  ask("sol", "Horror that never shows you the monster", ["Horror"], ["alien", "shining"]),
  ask("marcus", "Over three hours. Worth every minute", ["Drama"], ["samurai", "yiyi"])
]).select("id, owner_id"));
const mine = reqs.find((r) => r.owner_id === ids.iris).id;
await must("answers", db.from("put_me_on_responses").insert([["nadia", "aftersun"], ["marcus", "casablanca"], ["june", "paris"], ["lena", "whiplash"]].map(([u, k]) => ({ request_id: mine, from_user_id: ids[u], ...ref(k) }))));

const monday = new Date(); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
const week = monday.toISOString().slice(0, 10); // same key as weekStartKey() in Curator/scripts/local-db.mjs
const picks = await must("weekly picks", db.from("rec_of_week_submissions").insert([
  ["june", "paradiso", "For anyone who ever fell in love in the dark."], ["theo", "blade", "Tears in rain. Every time."], ["nadia", "portrait", "Turn around."]
].map(([u, k, pitch]) => ({ user_id: ids[u], ...ref(k), pitch, backdrop_path: F(k).backdrop, week_start: week }))).select("id, user_id"));
const pick = (u) => picks.find((p) => p.user_id === ids[u]).id;
await must("votes", db.from("rec_of_week_votes").insert([["nadia", "june"], ["sol", "june"], ["wen", "june"], ["otto", "june"], ["marcus", "theo"], ["lena", "theo"], ["june", "nadia"]]
  .map(([v, u]) => ({ voter_id: ids[v], submission_id: pick(u), week_start: week }))));
fs.writeFileSync(new URL("films.json", import.meta.url), JSON.stringify(films, null, 1));
console.log(`Cast ready: ${names.length} accounts, ${Object.keys(films).length} films.`);
