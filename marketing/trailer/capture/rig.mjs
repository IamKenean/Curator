// Camera rig: the real app (release web build, local database) on an iPhone-sized page.
// Build first (see README). Frames are stepped on a fake clock, so app animations never drop frames.
import { chromium } from "playwright-core";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const FPS = 30;
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const RAW = path.join(HERE, "../public/shots");
const BUILD = process.env.WEB_BUILD ?? path.join(HERE, "../out/web");
const { password } = JSON.parse(fs.readFileSync(path.join(HERE, "../../../Curator/supabase/seed/test-accounts.json"), "utf8"));
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".ttf": "font/ttf", ".csv": "text/csv", ".png": "image/png", ".json": "application/json" };

function serve() {
  const server = http.createServer((req, res) => {
    const file = path.join(BUILD, decodeURIComponent(req.url.split("?")[0]));
    const hit = file.startsWith(path.resolve(BUILD)) && fs.existsSync(file) && fs.statSync(file).isFile() ? file : path.join(BUILD, "index.html");
    res.writeHead(200, { "content-type": MIME[path.extname(hit)] ?? "application/octet-stream" });
    fs.createReadStream(hit).pipe(res);
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

/** The app's own quotes, in file order. Rows are quote,source or quote,translation,source. */
export const QUOTES = (() => {
  const text = fs.readFileSync(path.join(HERE, "../../../Curator/assets/splash-quotes.csv"), "utf8").replace(/^\uFEFF/, "");
  const rows = [...text.matchAll(/(?:^|\r?\n)((?:"(?:[^"]|"")*"|[^",\r\n]*)(?:,(?:"(?:[^"]|"")*"|[^",\r\n]*))*)/g)]
    .map((m) => [...m[1].matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^",]*))/g)].map((c) => (c[1]?.replace(/""/g, '"') ?? c[2]).trim()));
  return rows.slice(1).filter((r) => r[0]).map((r) => ({ quote: r[0], source: r.slice(1).filter(Boolean).at(-1) ?? "" }));
})();
export const keyOf = (start) => {
  const q = QUOTES.find((x) => x.quote.startsWith(start) || x.source === start);
  if (!q) throw new Error(`No quote: ${start}`);
  return `${q.source}::${q.quote.replace(/\s+/g, " ").trim()}`;
};

/** Midnight theme, plus which lines this phone has collected (last = latest). */
const storage = ({ lines = [], complete = false }) => {
  const every = QUOTES.map((q) => `${q.source}::${q.quote.replace(/\s+/g, " ").trim()}`), chosen = lines.map(keyOf);
  const seen = complete ? every : [...every.filter((k) => !chosen.includes(k)).slice(0, 118), ...chosen];
  return {
    "curator.splashPrefs.v1": JSON.stringify({ mode: "random", celebratedMilestones: [10, 25, 50, 75, 100], collectionCompleteCelebrated: false }),
    "curator.splashQuotesSeen": JSON.stringify(seen),
    "curator.themeMode": "app", "curator.appThemeId": "midnight"
  };
};

export async function open({ user = "iris", lines, complete, scale = 3 } = {}) {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: "chrome" });
  const taps = [];
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: scale, colorScheme: "dark" });
  // Same pictures, larger files: the shots push in closer than a phone does.
  await ctx.route(/image\.tmdb\.org\/t\/p\/w(185|342|500|780)\//, (route) => {
    const url = route.request().url();
    route.continue({ url: url.replace(/\/w(\d+)\//, (_, w) => (w === "780" ? "/w1280/" : "/w780/")) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("pageerror:", e.message.slice(0, 200)));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, bottom: 34 } });

  await page.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, storage({ lines, complete }));
  await page.addInitScript(() => addEventListener("DOMContentLoaded", () => {
    const s = document.createElement("style"); s.textContent = "*{scrollbar-width:none!important}::-webkit-scrollbar{display:none!important}*{caret-color:transparent!important}img{-webkit-user-drag:none!important}[role=tab] *{overflow:visible!important}"; document.head.append(s);
  }));

  await page.clock.install();
  // Sign in quickly, then reload so the shot starts from a cold launch.
  await page.goto(base);
  await page.locator("input").first().waitFor({ timeout: 12000 });
  await page.locator("input").nth(0).fill(`${user}@trailer.test`);
  await page.locator("input").nth(1).fill(password);
  await page.getByText("Sign in", { exact: true }).last().dispatchEvent("click");
  await page.getByRole("tab", { name: "Friends" }).first().waitFor({ state: "attached", timeout: 12000 })
    .catch(async (e) => { await page.screenshot({ path: path.join(HERE, "../out/signin-failed.png") }); throw e; });

  const cam = {
    page, cdp, base,
    async settle(ms = 1500) { await page.waitForTimeout(ms); await page.waitForLoadState("networkidle").catch(() => {}); },
    async splashGone() { await page.waitForTimeout(6500); await cam.settle(800); },
    async tab(name) { await page.getByRole("tab", { name }).last().click(); await cam.settle(1200); },
    async still(name) {
      fs.mkdirSync(RAW, { recursive: true });
      const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 95 });
      fs.writeFileSync(path.join(RAW, `${name}.jpg`), Buffer.from(data, "base64"));
    },
    /** Step the fake clock one video frame at a time. `act(i)` runs before frame i. Needs page.clock installed + paused. */
    async roll(name, frames, act = () => {}) {
      const dir = path.join(RAW, name);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      let ms = 0;
      for (let i = 0; i < frames; i++) {
        await act(i);
        const next = Math.round(((i + 1) * 1000) / FPS);
        await page.clock.runFor(next - ms);
        ms = next;
        const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 93 });
        fs.writeFileSync(path.join(dir, `${String(i).padStart(4, "0")}.jpg`), Buffer.from(data, "base64"));
      }
      console.log(`${name}: ${frames} frames`);
    },
    /** Real-time setup is over: freeze the clock so roll() can step it. */
    async freeze() { await page.clock.pauseAt(Date.now() + 1000); },
    async centre(locator) { const b = await locator.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; },
    /** Returns an act() step that presses at frame `at` and lifts 3 frames later. Logged so the edit can draw the finger. */
    press(at, x, y) {
      taps.push({ at, x, y });
      return async (i) => {
        if (i === at) { await page.mouse.move(x, y); await page.mouse.down(); }
        if (i === at + 3) { await page.mouse.up(); await page.waitForTimeout(150); }
      };
    },
    /** Tags the biggest scroll area under a point; scrollTo(y) then moves it exactly. */
    async findScroller(x = 196, y = 500) {
      return page.evaluate(([x, y]) => {
        let best = null; // topmost element only: hidden tabs sit underneath at the same spot
        for (let el = document.elementFromPoint(x, y); el; el = el.parentElement)
          if (el.scrollHeight > el.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(el).overflowY) && (!best || el.clientHeight > best.clientHeight)) best = el;
        document.querySelectorAll("[data-cam]").forEach((e) => e.removeAttribute("data-cam"));
        best?.setAttribute("data-cam", "1");
        return best ? best.scrollHeight - best.clientHeight : 0;
      }, [x, y]);
    },
    scrollTo: (y) => page.evaluate((y) => { const e = document.querySelector("[data-cam]"); if (e) e.scrollTop = y; }, y),
    saveTaps(name) { fs.writeFileSync(path.join(RAW, `${name}.json`), JSON.stringify(taps.splice(0))); },
    async close() { await browser.close(); server.close(); }
  };
  return cam;
}
export const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
