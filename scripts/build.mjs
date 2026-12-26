import { build } from "vite";
import nova from "@nova_js/vite-plugin";
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from "node:fs";
import { gzipSync, brotliCompressSync, constants } from "node:zlib";
import { join, resolve } from "node:path";

const here = resolve(import.meta.dirname, "..");
const out = join(here, "dist");
const results = join(here, "results");
mkdirSync(results, { recursive: true });

const apps = {
  "hud-nova": "nova",
  "hud-nova-signals": "nova",
  "hud-react-memo": "react",
  "hud-react-store": "react",
  "hud-vanilla": "vanilla",
  "counter-nova": "nova",
  "counter-react": "react"
};

for (const [app, kind] of Object.entries(apps)) {
  await build({
    root: join(here, "apps", app),
    base: "./",
    logLevel: "warn",
    plugins: kind === "nova" ? [nova()] : [],
    oxc: kind === "react" ? { jsx: { runtime: "automatic", importSource: "react" } } : undefined,
    build: { outDir: join(out, app), emptyOutDir: true }
  });
}

// The game, split so a CPU profile can attribute time to NovaJS, Three.js and game code.
const game = resolve(process.env.GAME_DIR ?? join(here, "..", "gullstone-light"));
const hasGame = existsSync(join(game, "index.html"));
if (hasGame)
  await build({
  root: game,
  configFile: false,
  logLevel: "warn",
  plugins: [nova()],
  build: {
    outDir: join(out, "game-profile"),
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "nova", test: /node_modules[\\/]@nova_js[\\/]/ },
            { name: "three", test: /node_modules[\\/]three[\\/]/ }
          ]
        }
      }
    }
  }
});

const jsSize = dir => {
  let raw = 0, gz = 0, br = 0;
  const walk = d => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".js")) {
        const b = readFileSync(p);
        raw += b.length;
        gz += gzipSync(b, { level: 9 }).length;
        br += brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
      }
    }
  };
  walk(dir);
  return { raw, gzip: gz, brotli: br };
};

const sizes = {
  "counter-nova": jsSize(join(out, "counter-nova")),
  "counter-react": jsSize(join(out, "counter-react"))
};
if (hasGame) for (const f of readdirSync(join(out, "game-profile", "assets")).filter(f => f.endsWith(".js"))) {
  const b = readFileSync(join(out, "game-profile", "assets", f));
  sizes[`game/${f}`] = { raw: b.length, gzip: gzipSync(b, { level: 9 }).length };
}
writeFileSync(join(results, "size.json"), JSON.stringify(sizes, null, 2));
console.log(JSON.stringify(sizes, null, 2));
