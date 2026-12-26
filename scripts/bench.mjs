import { writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import os from "node:os";
import { serve } from "./serve.mjs";

import { chromium } from "playwright-core";

const here = resolve(import.meta.dirname, "..");
const dist = join(here, "dist");
const results = join(here, "results");
mkdirSync(results, { recursive: true });

const only = process.argv[2];
const browser = await chromium.launch({ headless: true, args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu-rasterization"] });
const env = { browser: `Chromium ${browser.version()}`, cpu: os.cpus()[0].model, cores: os.cpus().length, os: `macOS ${os.release()}`, date: new Date().toISOString() };
console.log(env);

const stats = xs => {
  const s = [...xs].sort((a, b) => a - b);
  const q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, mean: s.reduce((a, b) => a + b, 0) / s.length, median: q(0.5), p95: q(0.95), p99: q(0.99), max: s[s.length - 1] };
};

if (!only || only === "hud") {
  const server = await serve(dist, 4401);
  const apps = ["hud-vanilla", "hud-nova-signals", "hud-nova", "hud-react-memo", "hud-react-store"];
  const ks = [1, 100, 1000];
  const RUNS = 5, WARMUP = 120, FRAMES = 600;
  const samples = {};
  for (let run = 0; run < RUNS; run++) {
    const order = apps.map((_, i) => apps[(i + run) % apps.length]);
    for (const app of order) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.goto(`http://localhost:4401/${app}/`, { waitUntil: "load" });
      await page.waitForFunction(() => window.bench);
      const isolated = await page.evaluate(() => crossOriginIsolated);
      if (!isolated) throw new Error("page is not cross-origin isolated; timer would be coarse");
      for (const k of ks) {
        const r = await page.evaluate(
          ({ k, WARMUP, FRAMES }) =>
            new Promise(done => {
              const out = [];
              let f = 1;
              const total = WARMUP + FRAMES;
              const tick = () => {
                const dt = window.bench.update(k, f);
                if (f > WARMUP) out.push(dt);
                if (++f <= total) requestAnimationFrame(tick);
                else {
                  // Every row the last frame wrote must now show that frame's value.
                  const last = f - 1;
                  const cells = document.querySelectorAll(".r b");
                  let bad = 0;
                  for (let j = 0; j < k; j++) if (cells[(last * k + j) % 1000].textContent !== String(last)) bad++;
                  done({ out, bad, cells: cells.length });
                }
              };
              requestAnimationFrame(tick);
            }),
          { k, WARMUP, FRAMES }
        );
        if (r.bad || r.cells !== 1000) throw new Error(`${app} k=${k}: ${r.bad} rows wrong, ${r.cells} cells`);
        (samples[app] ??= {})[k] ??= [];
        samples[app][k].push(...r.out);
      }
      await page.close();
    }
    console.log(`hud run ${run + 1}/${RUNS} done`);
  }
  const hud = {};
  for (const app of apps) for (const k of ks) (hud[app] ??= {})[k] = stats(samples[app][k]);
  writeFileSync(join(results, "hud.json"), JSON.stringify({ env, runs: RUNS, framesPerRun: FRAMES, warmup: WARMUP, rows: 1000, hud }, null, 2));
  for (const app of apps) console.log(app, ks.map(k => `k=${k} med ${hud[app][k].median.toFixed(3)} p95 ${hud[app][k].p95.toFixed(3)} mean ${hud[app][k].mean.toFixed(4)}`).join(" | "));
  server.close();
}

if (!only || only === "game") {
  const server = await serve(join(dist, "game-profile"), 4402, { spa: true });
  const GAME_RUNS = 3, SECONDS = 30;
  const cat = node => {
    const { url, functionName } = node.callFrame;
    if (/nova-[\w-]+\.js/.test(url)) return "NovaJS";
    if (/three-[\w-]+\.js/.test(url)) return "Three.js";
    if (/(Engine|index)-[\w-]+\.js/.test(url)) return "Game code";
    if (functionName === "(idle)") return "Idle";
    if (functionName === "(garbage collector)") return "GC";
    if (functionName === "(program)") return "Browser (program)";
    if (!url) return "Browser (native)";
    return "Other";
  };
  const ms = {}, perRun = [], frames = [], errors = [];
  let mutations = 0;
  for (let run = 0; run < GAME_RUNS; run++) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on("pageerror", e => errors.push(e.message));
    await page.goto("http://localhost:4402/night/3", { waitUntil: "networkidle" });
    await page.waitForTimeout(8000);
    await page.evaluate(() => {
      window.__frames = [];
      window.__mut = 0;
      let last = performance.now();
      const loop = t => {
        window.__frames.push(t - last);
        last = t;
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      new MutationObserver(list => (window.__mut += list.length)).observe(document.querySelector(".ui"), { subtree: true, childList: true, characterData: true, attributes: true });
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 100 });
    await cdp.send("Profiler.start");
    const t0 = Date.now();
    while (Date.now() - t0 < SECONDS * 1000) {
      const t = (Date.now() - t0) / 1000;
      await page.mouse.move(720 + Math.sin(t * 0.7) * 420, 380 + Math.sin(t * 1.4) * 140);
      await page.waitForTimeout(50);
    }
    const { profile } = await cdp.send("Profiler.stop");
    const f = await page.evaluate(() => window.__frames.slice(1));
    mutations += await page.evaluate(() => window.__mut);
    const byId = new Map(profile.nodes.map(n => [n.id, n]));
    const runMs = {};
    for (let i = 0; i < profile.samples.length; i++) {
      const dt = (profile.timeDeltas[i + 1] ?? 0) / 1000;
      const c = cat(byId.get(profile.samples[i]));
      runMs[c] = (runMs[c] ?? 0) + dt;
      ms[c] = (ms[c] ?? 0) + dt;
    }
    perRun.push({ frames: f.length, novaUsPerFrame: ((runMs.NovaJS ?? 0) / f.length) * 1000, threeUsPerFrame: ((runMs["Three.js"] ?? 0) / f.length) * 1000 });
    frames.push(...f);
    await page.close();
    console.log(`game run ${run + 1}/${GAME_RUNS}`, perRun.at(-1));
  }
  const total = Object.values(ms).reduce((a, b) => a + b, 0);
  const game = {
    env,
    runs: GAME_RUNS,
    seconds: SECONDS,
    frames: stats(frames),
    frameCount: frames.length,
    fps: frames.length / (frames.reduce((a, b) => a + b, 0) / 1000),
    over20ms: frames.filter(f => f > 20).length,
    domMutationsPerSecond: mutations / (SECONDS * GAME_RUNS),
    msByCategory: ms,
    msPerFrameByCategory: Object.fromEntries(Object.entries(ms).map(([k, v]) => [k, v / frames.length])),
    shareByCategory: Object.fromEntries(Object.entries(ms).map(([k, v]) => [k, v / total])),
    perRun,
    errors
  };
  writeFileSync(join(results, "game.json"), JSON.stringify(game, null, 2));
  console.log(game);
  server.close();
}

await browser.close();
