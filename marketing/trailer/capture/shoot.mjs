// Taps land on multiples of 18 frames: one beat at 100 BPM (src/timeline.json).
// Films the trailer's shots. Usage: node capture/shoot.mjs splash send ...   (no names = all)
import { open, ease } from "./rig.mjs";
const lerp = (a, b, t) => a + (b - a) * ease(t);
const all = (...fns) => async (i) => { for (const f of fns) await f(i); };

// Lines played from the app's "Your lines" screen: shot name -> [how the line starts or its film, frames]
const LINES = {
  sunset: ["I am big", 130], yiyi: ["Yi Yi", 168], blade: ["All those moments", 120],
  prestige: ["You want to be fooled", 80], jaws: ["Jaws", 80], hot: ["Some Like It Hot", 70], t2: ["Hasta la vista", 70], bingo: ["That's a bingo", 70],
  oz: ["There's no place like home", 80], louis: ["Louis, I think", 118], blood: ["I have a competition", 118], paradiso: ["Cinema Paradiso", 100],
  // montage: only the still is on screen long enough to read
  portrait: ["Portrait of a Lady on Fire", 40], godfather: ["The Godfather", 40],
  space: ["2001: A Space Odyssey", 40], sunrise: ["Before Sunrise", 40], sunset2: ["Before Sunset", 40]
};
async function playLines(names) {
  const { keyOf } = await import("./rig.mjs");
  const c = await open({ lines: names.map((n) => LINES[n][0]) }); const p = c.page;
  await c.splashGone(); await p.goto(c.base + "/lines"); await c.splashGone(); await c.settle(2500); await c.freeze();
  for (const n of names) {
    await p.getByText(keyOf(LINES[n][0]).split("::")[0], { exact: true }).first().dispatchEvent("click");
    await p.waitForTimeout(700);
    await c.roll(n, LINES[n][1]);
    for (let k = 0; k < 20; k++) { await p.clock.runFor(600); await p.waitForTimeout(30); }
  }
  await c.close();
}

const SHOTS = {
  reel1: () => playLines(["sunset", "yiyi", "blade", "prestige", "jaws"]),
  reel2: () => playLines(["hot", "t2", "bingo", "oz", "louis", "blood", "paradiso"]),
  reel3: () => playLines(["portrait", "godfather", "space", "sunrise", "sunset2"]),
  async lines() {
    const c = await open({ lines: ["Whiplash", "Before Sunrise", "Portrait of a Lady on Fire", "Good Will Hunting", "Casablanca", "Blade Runner", "Yi Yi", "Sunset Boulevard"] }); const p = c.page;
    await c.splashGone(); await p.goto(c.base + "/lines"); await c.splashGone(); await c.settle(3000);
    const max = await c.findScroller();
    for (let y = 0; y < 1600; y += 400) { await c.scrollTo(y); await p.waitForTimeout(200); }
    await c.scrollTo(0); await c.settle(500); await c.freeze();
    await c.roll("lines", 150, (i) => c.scrollTo(lerp(0, Math.min(max, 1300), (i - 30) / 115))); await c.close();
  },
  // The app's ceremony for a finished collection.
  async gold() {
    const c = await open({ complete: true }); const p = c.page;
    await p.reload({ waitUntil: "commit" }); await c.freeze();
    for (let k = 0; k < 300 && !(await p.getByText("We're all stories").count()); k++) { await p.clock.runFor(20); await p.waitForTimeout(40); }
    await c.roll("gold", 290); await c.close();
  },
  // One take: Home, tap a poster, its page, down to the line.
  async film() {
    const c = await open(); const p = c.page; await c.splashGone();
    const poster = p.getByLabel(/Casablanca/).first();
    await poster.click(); await c.settle(2500); await p.goto(c.base); await c.splashGone(); // once, so the page's pictures are cached
    await c.findScroller(); await c.scrollTo(400); await c.settle(400); const [x, y] = await c.centre(p.getByLabel(/Casablanca/).first()); await c.scrollTo(380); await c.settle(300);
    await c.freeze(); const tap = c.press(54, x, y); let modal = 0;
    await c.roll("film", 235, async (i) => {
      if (i <= 45) await c.scrollTo(lerp(380, 400, i / 42));
      await tap(i);
      if (i === 60) await p.waitForTimeout(900);
      if (i === 126) modal = await c.findScroller();
      if (i > 126) await c.scrollTo(lerp(0, Math.min(modal, 300), (i - 126) / 50));
    });
    c.saveTaps("film"); await c.close();
  },
  async taste() {
    const c = await open(); const p = c.page; await c.splashGone();
    await p.getByText("Rankings", { exact: true }).first().click(); await c.settle(2000);
    await p.getByText("You & @otto").first().dispatchEvent("click"); await c.settle(2000);
    const max = await c.findScroller(); await c.freeze();
    await c.roll("taste", 110, (i) => c.scrollTo(lerp(0, Math.min(max, 170), (i - 25) / 60))); await c.close();
  },
  async nadia() {
    const c = await open(); const p = c.page; await c.splashGone(); await c.tab("Profile");
    await p.getByText("@nadia", { exact: true }).last().click(); await c.settle(2500);
    const max = await c.findScroller(); await c.freeze();
    await c.roll("nadia", 110, (i) => c.scrollTo(lerp(0, Math.min(max, 260), (i - 20) / 80))); await c.close();
  },
  async send() {
    const c = await open(); const p = c.page; await c.splashGone(); await c.tab("Send");
    await p.getByLabel(/^Change /).click();
    await p.locator("input:visible").first().fill("Moonlight");
    await c.settle(1500); await c.still("send-search");
    await p.getByText(/2016/).locator("visible=true").first().click(); await c.settle(2500);
    const theirs = await box(p.getByText("How will they take it?").last()), mine = await box(p.getByText("Your rating").last());
    const seat = await c.centre(p.getByLabel("@june").last()), send = await c.centre(p.getByText("Send", { exact: true }).first());
    await c.freeze();
    await c.roll("send", 175, all(c.press(18, ...seat), c.press(54, theirs.x + theirs.w / 2 + 52, theirs.y - 24), c.press(90, mine.x + mine.w / 2 + 52, mine.y - 24), c.press(126, ...send)));
    c.saveTaps("send"); await c.close();
  },
  async friends() {
    const c = await open(); const p = c.page; await c.splashGone(); await c.tab("Friends");
    await c.freeze(); const max = await c.findScroller();
    const seat = (n) => c.centre(p.getByLabel(new RegExp(`@?${n}\\b`)).first());
    const taps = [];
    for (const [at, n] of [[18, "theo"], [54, "june"], [90, "sol"]]) taps.push(c.press(at, ...(await seat(n))));
    await c.roll("friends", 175, all(...taps, (i) => i >= 112 && c.scrollTo(lerp(0, Math.min(max, 330), (i - 112) / 55))));
    c.saveTaps("friends"); await c.close();
  },
  async blind() {
    const c = await open(); const p = c.page; await c.splashGone();
    await p.getByText("Rankings", { exact: true }).first().click(); await c.settle(2000);
    await p.getByText("Take a seat", { exact: true }).first().dispatchEvent("click"); await c.settle(2000);
    await c.still("blind-start"); await c.freeze();
    const slots = []; for (let n = 1; n <= 5; n++) slots.push(await c.centre(p.getByText(`#${n}`, { exact: true }).last()));
    const from = [196, 415], path = [];
    const drag = (start, slot) => async (i) => {
      const t = i - start, to = [slots[slot][0], slots[slot][1] + 58];
      if (t < 0 || t > 24) return;
      const x = lerp(from[0], to[0], t / 20), y = lerp(from[1], to[1], t / 20);
      await p.mouse.move(x, y); path.push({ i, x, y });
      if (t === 0) await p.mouse.down();
      if (t === 24) { await p.mouse.up(); await p.waitForTimeout(120); }
    };
    await c.roll("blind", 220, all(drag(12, 2), drag(48, 0), drag(84, 4), drag(120, 1), drag(156, 3)));
    (await import("node:fs")).writeFileSync(new URL("../public/shots/blind.json", import.meta.url), JSON.stringify(path)); await c.close();
  },
  async vote() {
    const c = await open(); const p = c.page; await c.splashGone(); await c.tab("Put Me On"); await c.settle(1000);
    const at = await c.centre(p.getByText("Vote for this pick")); await c.freeze();
    await c.roll("vote", 110, c.press(36, ...at)); c.saveTaps("vote"); await c.close();
  },
};
const box = async (l) => { const b = await l.boundingBox(); return { x: b.x, y: b.y, w: b.width }; };
for (const name of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SHOTS)) {
  const t = Date.now();
  try { await SHOTS[name](); console.log(`ok ${name} ${((Date.now() - t) / 1000).toFixed(0)}s`); }
  catch (e) { console.log(`FAILED ${name}: ${e.message.split("\n").slice(0, 4).join(" ")}`); process.exitCode = 1; }
}
process.exit();
