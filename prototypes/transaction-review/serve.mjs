import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(fileURLToPath(import.meta.url));
const allowed = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/style.css", ["style.css", "text/css; charset=utf-8"]],
  ["/hearth.svg", ["hearth.svg", "image/svg+xml"]],
]);
const server = createServer(async (req, res) => {
  const item = allowed.get(new URL(req.url, "http://127.0.0.1").pathname);
  if (!item || !["GET", "HEAD"].includes(req.method)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  try {
    const content = await readFile(join(root, item[0]));
    res.writeHead(200, {
      "Content-Type": item[1],
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
    res.end(req.method === "HEAD" ? undefined : content);
  } catch {
    res.writeHead(500);
    res.end("Could not load this prototype file. Restart the local server.");
  }
});
server.listen(4175, "127.0.0.1", () =>
  console.log("Hearth review prototypes: http://127.0.0.1:4175/"),
);
server.on("error", (error) => {
  console.error(`Prototype server: ${error.code}`);
  process.exitCode = 1;
});
