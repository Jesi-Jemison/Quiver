import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const host = "127.0.0.1";
const port = Number(process.env.PORT || 4173);
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml" };

const server = http.createServer(async (request, response) => {
  const pathname = new URL(request.url, `http://${host}:${port}`).pathname;
  if (pathname === "/api/local-snapshot") {
    if (process.env.NODE_ENV === "production") {
      response.writeHead(404).end();
      return;
    }
    try {
      const body = await fs.readFile(path.join(root, ".private-data", "quiver-snapshot.json.gz"));
      response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Content-Encoding": "gzip", "Cache-Control": "no-store" }).end(body);
    } catch {
      response.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" }).end("Create the local private snapshot with scripts/prepare_snapshot.py first.");
    }
    return;
  }
  const relative = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
  const target = path.resolve(root, relative);
  if (!target.startsWith(root + path.sep) && target !== path.join(root, "index.html")) {
    response.writeHead(403).end();
    return;
  }
  try {
    const body = await fs.readFile(target);
    response.writeHead(200, { "Content-Type": types[path.extname(target)] || "application/octet-stream", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" }).end(body);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
  }
});
server.listen(port, host, () => console.log(`Quiver local preview: http://${host}:${port}`));
