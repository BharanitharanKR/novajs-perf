# novajs-perf

Reproducible performance measurements for [NovaJS](https://github.com/BharanitharanKR/NovaJS).

Three measurements, each one script, with the raw numbers committed in [`results/`](results/).

![NovaJS vs React 19, measured](images/novajs-performance.png)

## Results

Apple M3, headless Chromium 161, production builds with Vite 8. Median milliseconds per frame (lower is better).

| Values changed per frame | Vanilla DOM | NovaJS · signals | NovaJS · store | React · memo | React · per-row store |
| ------------------------ | ----------: | ---------------: | -------------: | -----------: | --------------------: |
| 1                        |       0.010 |            0.030 |          0.040 |        0.315 |                 0.250 |
| 100                      |       0.030 |            0.070 |          0.170 |        0.370 |                 0.370 |
| 1,000 (all of them)      |       0.150 |            0.340 |          0.730 |        0.825 |                 1.050 |

Comparing each framework's faster variant, NovaJS is 8.3× faster than React when one value changes, 5.3× at 100 and 2.4× when everything changes. Vanilla DOM is still 2–3× faster than NovaJS.

| Bundle, gzip level 9 | Size    |
| -------------------- | ------: |
| Counter, NovaJS      | 11.7 kB |
| Counter, React       | 67.5 kB |

| Inside Gullstone Light, per frame | CPU time |
| --------------------------------- | -------: |
| Three.js                          |   483 µs |
| Browser (program and native)      |   310 µs |
| Game code                         |    56 µs |
| Garbage collection                |   5.5 µs |
| NovaJS                            |   3.3 µs |

The game's UI made about 3 DOM changes per second, and the CPU sat idle 96% of the time. The per-measurement charts are in [`images/`](images/).

## 1. Update cost: a 1,000-value HUD, updated every frame

The scene a 3D app's UI lives in: a panel of live readouts whose values change while the scene renders. Each implementation renders the same 1,000 rows with the same markup and CSS. Then, once per `requestAnimationFrame`, it changes 1, 100 or all 1,000 values. The timer covers the state write through to the updated DOM, done synchronously (`flush()` in NovaJS, `flushSync()` in React).

| Implementation        | How it holds state                                    |
| --------------------- | ----------------------------------------------------- |
| Vanilla DOM           | direct `Text.data` writes, the floor                  |
| NovaJS · signals      | one `createSignal` per row                            |
| NovaJS · store        | one `createStore`, draft setter                       |
| React · memo          | one `useState` array, rows in `React.memo`            |
| React · per-row store | an external store, one `useSyncExternalStore` per row |

Five runs, 120 warm-up frames, then 600 measured frames per case. The pages are cross-origin isolated, so `performance.now()` resolves to 5 µs instead of 100 µs. After every case the harness checks that each written row shows the right value.

## 2. Bundle size

A counter (one component, one piece of state, one button) built for production with Vite, gzip level 9. Also, the production chunks of Gullstone Light, built with NovaJS, Three.js and game code in separate files.

## 3. Inside a game

[Gullstone Light](https://gullstone-light.vercel.app) is a WebGL game: Three.js renders the scene, and NovaJS renders the HUD, menus and routing. The harness opens its third night (rain, lightning, bloom, 11 boats), sweeps the beam with the mouse for 30 s, and records a CPU profile through the Chrome DevTools Protocol (100 µs sampling). This happens three times. Samples are attributed by file: the build puts NovaJS, Three.js and game code in separate chunks.

The game's source isn't public yet, so this part runs only where `GAME_DIR` points at it. [`results/game.json`](results/game.json) holds the numbers from the runs above.

## Run it

```sh
npm install
npm run build   # builds every app; set GAME_DIR to the game's source to include it
npm run bench   # writes results/hud.json and results/game.json (about 15 minutes)
npm run charts  # renders images/*.png from results/
```

Chromium comes from Playwright: run `npx playwright-core install chromium` if it isn't already cached.

## Caveats

- One machine: an Apple M3 laptop, headless Chromium. Expect a phone to be several times slower in absolute terms. The ratios are what carry over.
- The update benchmark times JavaScript only. Every implementation makes the same DOM changes, so style, layout and paint cost the same for all of them and are left out.
- React is measured without the React Compiler.
- A sampling profiler can miss work shorter than its interval. Over 30 s, three times, the totals are stable, but the NovaJS figure in the game is an estimate at microsecond scale.
- In the game, the HUD writes to the UI only when a value changes. The NovaJS figure reflects that design as much as the framework.

Found a flaw in the method? [Open an issue](https://github.com/BharanitharanKR/novajs-perf/issues).

## License

Code: [MIT](LICENSE). The Archivo font in `charts/fonts/` is under the [SIL Open Font License](charts/fonts/OFL.txt).
