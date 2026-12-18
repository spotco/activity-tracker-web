// Minimal zero-dependency static server for local calendar verification.
import { createReadStream, existsSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";

const root = path.resolve("public");
const port = Number(process.env.PORT || process.argv[2] || 4173);
const host = process.env.HOST || "127.0.0.1";
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  // Support testing under either / or /life-games-time-rotation/ to mirror GitHub Pages subpath.
  const stripped = urlPath.replace(/^\/life-games-time-rotation(?=\/|$)/, "") || "/";
  const rel = stripped.endsWith("/") ? `${stripped}index.html` : stripped;
  const fullPath = path.resolve(root, `.${rel}`);
  if (!fullPath.startsWith(root) || !existsSync(fullPath) || !statSync(fullPath).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": "no-store",
  });
  createReadStream(fullPath).pipe(res);
});

server.listen(port, host, () => {
  console.log(`Serving public/ at http://${host}:${port}/ and http://${host}:${port}/life-games-time-rotation/`);
});
