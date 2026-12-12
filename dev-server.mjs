// Local dev server: serves the static site and runs api/*.js like Vercel does. `npm run dev`
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const PORT = Number(process.env.PORT) || 5180;
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json" };

if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    const api = url.pathname.match(/^\/api\/([a-z-]+)$/);
    if (api) {
      const file = join(ROOT, "api", `${api[1]}.js`);
      if (!existsSync(file)) return send(res, 404, "Not found");
      const handler = (await import(pathToFileURL(file).href))[req.method];
      if (!handler) return send(res, 405, "Method not allowed");
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const response = await handler(new Request(url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      return res.end(Buffer.from(await response.arrayBuffer()));
    }
    const path = normalize(join(ROOT, url.pathname === "/" ? "index.html" : url.pathname));
    if (!path.startsWith(ROOT) || path.includes(`${ROOT}\\api`) || path.includes(".env")) return send(res, 404, "Not found");
    const body = await readFile(path);
    res.writeHead(200, { "Content-Type": TYPES[extname(path)] || "application/octet-stream" });
    res.end(body);
  } catch (e) {
    if (e.code === "ENOENT") return send(res, 404, "Not found");
    console.error(e);
    send(res, 500, "Server error");
  }
}).listen(PORT, () => console.log(`Expense Tracker running at http://localhost:${PORT}`));

function send(res, status, text) {
  res.writeHead(status, { "Content-Type": "text/plain" });
  res.end(text);
}
