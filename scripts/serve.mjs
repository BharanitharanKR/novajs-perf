import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".json": "application/json" };

// Serves dist/ cross-origin isolated, so performance.now() has 5 µs resolution instead of 100 µs.
export function serve(root, port, { spa = false } = {}) {
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let file = normalize(join(root, url));
    if (!file.startsWith(root)) return res.writeHead(403).end();
    try {
      if ((await stat(file)).isDirectory()) file = join(file, "index.html");
    } catch {
      // The game's client-side routes all serve its index.html.
      file = spa ? join(root, "index.html") : file;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, {
        "content-type": types[extname(file)] ?? "application/octet-stream",
        "cross-origin-opener-policy": "same-origin",
        "cross-origin-embedder-policy": "require-corp",
        "cache-control": "no-store"
      });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise(r => server.listen(port, () => r(server)));
}
