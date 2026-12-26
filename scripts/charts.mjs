import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

import { chromium } from "playwright-core";

const here = resolve(import.meta.dirname, "..");
const read = f => JSON.parse(readFileSync(join(here, "results", f), "utf8"));
const hud = read("hud.json");
const game = read("game.json");
const size = read("size.json");
const outDir = join(here, "images");
mkdirSync(outDir, { recursive: true });

const versions = {
  nova: JSON.parse(readFileSync(join(here, "node_modules/@nova_js/core/package.json"), "utf8")).version,
  react: JSON.parse(readFileSync(join(here, "node_modules/react/package.json"), "utf8")).version,
  vite: JSON.parse(readFileSync(join(here, "node_modules/vite/package.json"), "utf8")).version
};
const machine = `${hud.env.cpu} · ${hud.env.browser.replace(/(\d+)\.[\d.]+$/, "$1")} headless`;
const REPO = "github.com/BharanitharanKR/novajs-perf";

const fmtMs = v => (v < 0.1 ? v.toFixed(3) : v.toFixed(2)) + " ms";
const kB = b => (b / 1000).toFixed(1) + " kB";
const times = (a, b) => {
  const x = a / b;
  return (x >= 10 ? Math.round(x) : x.toFixed(1)) + "×";
};

const med = (app, k) => hud.hud[app][k].median;
const novaBest = k => Math.min(med("hud-nova-signals", k), med("hud-nova", k));
const reactBest = k => Math.min(med("hud-react-memo", k), med("hud-react-store", k));

const css = `
@font-face { font-family: Archivo; src: url(../charts/fonts/archivo-latin.woff2) format("woff2"); font-weight: 100 900; font-stretch: 62% 125%; }
* { box-sizing: border-box; margin: 0; }
:root {
  --surface: #0d0f14; --raise: #151821; --hair: #242833;
  --text-1: #efefef; --text-2: #9c9c9c; --text-3: #6f7480;
  --nova: #d28e05; --context: #5d6370;
  --s1: #338ced; --s2: #e76624; --s3: #00a888; --s4: #d28e05;
}
html, body { width: 1080px; height: 1350px; background: var(--surface); color: var(--text-1); font-family: Archivo, system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
.card { position: relative; width: 1080px; height: 1350px; padding: 72px 80px 64px; display: flex; flex-direction: column; overflow: hidden; }
.card::before { content: ""; position: absolute; inset: 0 0 auto 0; height: 6px; background: var(--nova); }
.top { display: flex; justify-content: space-between; align-items: baseline; font-size: 20px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--text-2); font-weight: 600; }
.top b { color: var(--text-1); letter-spacing: 0.04em; text-transform: none; font-size: 24px; font-weight: 750; font-stretch: 112%; }
h1 { margin-top: 48px; font-size: 54px; line-height: 1.02; font-weight: 800; font-stretch: 112%; letter-spacing: -0.01em; }
.sub { margin-top: 18px; font-size: 24px; line-height: 1.4; color: var(--text-2); max-width: 44ch; }
.sub + .body { margin-top: 36px; }
.body { flex: 1; display: flex; flex-direction: column; justify-content: center; }
.foot { margin-top: 28px; border-top: 1px solid var(--hair); padding-top: 22px; font-size: 18px; line-height: 1.5; color: var(--text-3); }
.foot b { color: var(--text-2); font-weight: 600; }

.panel + .panel { margin-top: 44px; }
.panel:has(.ref) { padding-bottom: 26px; }
.ph { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 18px; }
.ph h2 { font-size: 26px; font-weight: 700; }
.ph span { font-size: 22px; color: var(--text-2); }
.ph span b { color: var(--text-1); font-weight: 700; }
.rows { position: relative; }
.row { display: grid; grid-template-columns: 250px 1fr; align-items: center; height: 40px; }
.row .name { font-size: 20px; color: var(--text-2); }
.row .name.n { color: var(--text-1); font-weight: 650; }
.track { position: relative; height: 22px; display: flex; align-items: center; }
.bar { height: 22px; border-radius: 0 4px 4px 0; background: var(--context); min-width: 3px; }
.bar.n { background: var(--nova); }
.val { margin-left: 12px; font-size: 20px; font-variant-numeric: tabular-nums; color: var(--text-1); white-space: nowrap; }
.ref { position: absolute; top: 0; bottom: -10px; border-left: 1.5px dashed var(--text-2); }
.ref span { position: absolute; bottom: -26px; left: 8px; font-size: 17px; color: var(--text-2); white-space: nowrap; }
.legend { display: flex; gap: 28px; margin-top: 30px; font-size: 19px; color: var(--text-2); }
.legend i { display: inline-block; width: 14px; height: 14px; border-radius: 3px; margin-right: 10px; vertical-align: -1px; }

.tiles { display: grid; gap: 26px; }
.tile { background: var(--raise); padding: 34px 40px; border-left: 4px solid var(--nova); }
.tile .v { font-size: 92px; line-height: 1; font-weight: 750; font-stretch: 108%; letter-spacing: -0.02em; }
.tile .l { margin-top: 14px; font-size: 27px; line-height: 1.35; color: var(--text-1); }
.tile .c { margin-top: 8px; font-size: 20px; color: var(--text-2); }

.hero { font-size: 168px; line-height: 0.95; font-weight: 800; font-stretch: 108%; letter-spacing: -0.03em; }
.hero-l { margin-top: 18px; font-size: 30px; line-height: 1.35; max-width: 34ch; }
.facts { display: flex; gap: 48px; margin-top: 30px; }
.facts div { font-size: 20px; color: var(--text-2); }
.facts b { display: block; font-size: 34px; color: var(--text-1); font-weight: 700; margin-bottom: 4px; }

.seg { display: flex; gap: 2px; height: 28px; margin-top: 8px; }
.seg div { border-radius: 4px; display: flex; align-items: center; padding-left: 10px; font-size: 17px; font-weight: 650; color: #0d0f14; white-space: nowrap; overflow: visible; }
.seglegend { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 32px; margin-top: 22px; font-size: 20px; color: var(--text-2); }
.seglegend i { display: inline-block; width: 14px; height: 14px; border-radius: 3px; margin-right: 10px; vertical-align: -1px; }
.seglegend b { color: var(--text-1); font-weight: 650; margin-left: 6px; }
.sec { font-size: 30px; font-weight: 750; font-stretch: 108%; }
.secsub { margin-top: 6px; font-size: 20px; color: var(--text-2); }
section.s2 { margin-top: 38px; padding-top: 30px; border-top: 1px solid var(--hair); }
.pair { margin-top: 18px; }
.pair .ph { margin-bottom: 6px; }
.pair h3 { font-size: 21px; font-weight: 600; color: var(--text-2); }
.pair .ph span { font-size: 21px; }
.pair .row { height: 34px; grid-template-columns: 150px 1fr; }
.pair .row .name { font-size: 20px; }
.pair .bar { height: 18px; }
.divider { height: 1px; background: var(--hair); margin: 54px 0 44px; }
`;

const page = (inner, n) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div class="card">
<div class="top"><b>NovaJS</b><span>${n ? `Performance · ${n}/3` : "Performance, measured"}</span></div>${inner}</div></body></html>`;

const bars = (items, refItem, sharedMax) => {
  const max = sharedMax ?? Math.max(...items.map(i => i.v));
  const f = v => v / max;
  // The track keeps 110px past the longest bar for its value label; bar length stays proportional.
  return `<div class="rows">${items
    .map(
      i => `<div class="row"><div class="name ${i.nova ? "n" : ""}">${i.label}</div><div class="track">
      <div class="bar ${i.nova ? "n" : ""}" style="width:calc((100% - 110px) * ${f(i.v)})"></div><span class="val">${i.fmt(i.v)}</span></div></div>`
    )
    .join("")}${
    refItem ? `<div class="ref" style="left:calc(250px + (100% - 360px) * ${f(refItem.v)})"><span>${refItem.label} ${refItem.fmt(refItem.v)}</span></div>` : ""
  }</div>`;
};

// The one-image summary.
const novaUs = game.msPerFrameByCategory.NovaJS * 1000;
const threeUs = game.msPerFrameByCategory["Three.js"] * 1000;
const usFmt = v => (v * 1000 < 10 ? (v * 1000).toFixed(1) : Math.round(v * 1000).toLocaleString("en-US")) + " µs";
const pair = (k, title) => `<div class="pair"><div class="ph"><h3>${title}</h3><span><b>${times(reactBest(k), novaBest(k))}</b> less work</span></div>${bars(
  [
    { label: "NovaJS", v: novaBest(k), nova: true, fmt: fmtMs },
    { label: "React", v: reactBest(k), nova: false, fmt: fmtMs }
  ],
  null,
  reactBest(1000)
)}</div>`;
const summary = page(
  `<h1 style="margin-top:44px;font-size:54px">NovaJS vs React 19, measured</h1>
  <p class="sub" style="font-size:22px;margin-top:16px;max-width:none">${machine} · production builds · identical markup and CSS in every test</p>
  <div class="body" style="justify-content:flex-start;margin-top:40px">
    <section>
      <h2 class="sec">Updating a live 1,000-value HUD, every frame</h2>
      <p class="secsub">JavaScript per frame, median, lower is better. Best of two idioms each.</p>
      ${pair(1, "1 value changes")}${pair(100, "100 values change")}${pair(1000, "All 1,000 change")}
    </section>
    <section class="s2">
      <h2 class="sec">Hello-world bundle, gzipped</h2>
      <div class="pair"><div class="ph"><h3>One component, one counter</h3><span><b>${times(size["counter-react"].gzip, size["counter-nova"].gzip)}</b> smaller</span></div>${bars([
        { label: "NovaJS", v: size["counter-nova"].gzip, nova: true, fmt: kB },
        { label: "React", v: size["counter-react"].gzip, nova: false, fmt: kB }
      ])}</div>
    </section>
    <section class="s2">
      <h2 class="sec">Inside a live WebGL game</h2>
      <div class="pair"><div class="ph"><h3>Main-thread time per frame, Gullstone Light</h3><span><b>${(game.shareByCategory.NovaJS * 100).toFixed(2)}%</b> of the main thread</span></div>${bars([
        { label: "NovaJS UI", v: novaUs / 1000, nova: true, fmt: usFmt },
        { label: "Three.js", v: threeUs / 1000, nova: false, fmt: usFmt }
      ])}</div>
    </section>
  </div>
  <div class="foot">HUD: ${hud.runs} runs × ${hud.framesPerRun} frames, NovaJS signals or store vs React memo or per-row store · bundle: Vite ${versions.vite}, gzip 9<br>Game: CPU profile, ${game.runs} × ${game.seconds} s of play · NovaJS ${versions.nova}, React ${versions.react} · code and raw data: ${REPO}</div>`
);

// Card 2: update cost
const ks = [
  [1, "1 value changes per frame"],
  [100, "100 values change per frame"],
  [1000, "All 1,000 values change"]
];
const variants = [
  ["hud-nova-signals", "NovaJS · signals", true],
  ["hud-nova", "NovaJS · store", true],
  ["hud-react-memo", "React · memo", false],
  ["hud-react-store", "React · per-row store", false]
];
const update = page(
  `<h1>Updating a 1,000-value HUD, every frame</h1>
  <p class="sub">JavaScript time from the state write to the updated DOM, median per frame. Lower is better. A 60 fps frame has 16.7 ms for everything.</p>
  <div class="body">${ks
    .map(([k, title]) => {
      const ratio = reactBest(k) / novaBest(k);
      const note = ratio >= 1.15 ? `React's best: <b>${times(reactBest(k), novaBest(k))}</b> more` : ratio <= 0.87 ? `NovaJS's best: <b>${times(novaBest(k), reactBest(k))}</b> more` : `<b>About even</b>`;
      return `<div class="panel"><div class="ph"><h2>${title}</h2><span>${note}</span></div>${bars(
        variants.map(([app, label, nova]) => ({ label, v: med(app, k), nova, fmt: fmtMs })),
        { label: "Vanilla DOM", v: med("hud-vanilla", k), fmt: fmtMs }
      )}</div>`;
    })
    .join("")}
    <div class="legend"><span><i style="background:var(--nova)"></i>NovaJS ${versions.nova}</span><span><i style="background:var(--context)"></i>React ${versions.react}</span><span><i style="border:1.5px dashed var(--text-2);background:none"></i>Hand-written DOM writes, the floor</span></div>
  </div>
  <div class="foot"><b>${machine}</b> · ${hud.runs} runs × ${hud.framesPerRun} frames after ${hud.warmup} warm-up · cross-origin isolated timer (5 µs)<br>Same markup and CSS in all five. Each scale is per panel. Code and raw data: ${REPO}</div>`,
  1
);

// Card 3: size
const g = Object.fromEntries(Object.entries(size).filter(([k]) => k.startsWith("game/")).map(([k, v]) => [k.replace(/^game\/|-[\w-]+\.js$/g, ""), v.gzip]));
const parts = [
  ["Three.js", g.three, "var(--s1)"],
  ["Game engine", g.Engine, "var(--s2)"],
  ["Game UI and state", g.index, "var(--s3)"],
  ["NovaJS + router", g.nova, "var(--s4)"]
];
const total = parts.reduce((a, p) => a + p[1], 0);
const sizes = page(
  `<h1>Small enough to disappear next to Three.js</h1>
  <p class="sub">Gzipped JavaScript, production builds.</p>
  <div class="body">
    <div class="panel"><div class="ph"><h2>Hello-world counter</h2><span><b>${times(size["counter-react"].gzip, size["counter-nova"].gzip)}</b> smaller</span></div>${bars([
      { label: `NovaJS ${versions.nova}`, v: size["counter-nova"].gzip, nova: true, fmt: kB },
      { label: `React ${versions.react}`, v: size["counter-react"].gzip, nova: false, fmt: kB }
    ])}</div>
    <div class="divider"></div>
    <div class="panel"><div class="ph"><h2>Gullstone Light, the whole game</h2><span><b>${kB(total)}</b> total</span></div>
      <div class="seg">${parts.map(([name, v, c]) => `<div style="flex:${v};background:${c}">${v / total > 0.1 ? Math.round((v / total) * 100) + "%" : ""}</div>`).join("")}</div>
      <div class="seglegend">${parts.map(([name, v, c]) => `<span><i style="background:${c}"></i>${name}<b>${kB(v)}</b></span>`).join("")}</div>
      <p class="sub" style="font-size:22px;margin-top:28px">NovaJS core, DOM runtime and router together: ${Math.round((g.nova / total) * 100)}% of the download. Three.js loads in its own chunk through a dynamic import().</p>
    </div>
  </div>
  <div class="foot"><b>Vite ${versions.vite}</b> production builds, gzip level 9 · counters: one component, one piece of state, one button<br>Code and raw data: ${REPO}</div>`,
  2
);

// Card 4: game profile
const per = game.msPerFrameByCategory;
const modules = [
  ["Three.js", per["Three.js"]],
  ["Browser internals", (per["Browser (program)"] ?? 0) + (per["Browser (native)"] ?? 0)],
  ["Game code", per["Game code"]],
  ["Garbage collector", per.GC ?? 0],
  ["NovaJS", per.NovaJS, true]
];
const profile = page(
  `<div class="body" style="justify-content:flex-start;margin-top:64px">
    <div class="hero">${usFmt(per.NovaJS)}</div>
    <p class="hero-l">NovaJS time per frame in Gullstone Light's Squall night: 11 boats, rain, lightning and bloom, with the HUD live.</p>
    <div class="facts">
      <div><b>${(game.shareByCategory.NovaJS * 100).toFixed(2)}%</b>of main-thread time</div>
      <div><b>${game.domMutationsPerSecond.toFixed(1)}/s</b>DOM changes by the HUD</div>
      <div><b>${Math.round(game.shareByCategory.Idle * 100)}%</b>main thread idle</div>
    </div>
    <div class="divider" style="margin:52px 0 36px"></div>
    <div class="panel"><div class="ph"><h2>Main-thread JavaScript per frame</h2><span>a 60 fps frame: <b>16,667 µs</b></span></div>
    ${bars(modules.map(([label, v, nova]) => ({ label, v, nova: !!nova, fmt: usFmt })))}</div>
  </div>
  <div class="foot"><b>${machine}</b> · Chrome DevTools Protocol CPU profile, 100 µs sampling, ${game.runs} × ${game.seconds} s of play, ${game.frameCount} frames<br>Time attributed by bundle chunk: NovaJS, Three.js and game code built as separate files. Code and raw data: ${REPO}</div>`,
  3
);

const cards = { "novajs-performance": summary, "detail-1-update-cost": update, "detail-2-bundle-size": sizes, "detail-3-in-the-game": profile };
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 });
for (const [name, html] of Object.entries(cards)) {
  const file = join(outDir, `${name}.html`);
  writeFileSync(file, html);
  await p.goto(`file://${file}`);
  await p.evaluate(() => document.fonts.ready);
  const overflow = await p.evaluate(() => [...document.querySelectorAll("*")].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible").map(e => e.className));
  if (overflow.length) console.log(name, "overflow:", overflow);
  await p.screenshot({ path: join(outDir, `${name}.png`) });
  console.log("wrote", name);
}
await browser.close();
