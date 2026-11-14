#!/usr/bin/env node
// Static fixture server for the e2e suite. It listens on 127.0.0.1 only, on PORT (chosen by
// e2e/ports.ts and set by playwright.config.ts; 4010 when run by hand).
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const root = resolve(process.cwd(), "e2e/fixtures/offers");
const port = Number(process.env.PORT ?? "4010");

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
};

const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
  if (url.pathname === "/offers/redirect-169") {
    response.writeHead(302, { Location: "http://169.254.169.254/" });
    response.end();
    return;
  }
  const requested = url.pathname.startsWith("/offers/")
    ? url.pathname.slice("/offers/".length)
    : url.pathname;
  const filePath = normalize(join(root, requested));
  if (!filePath.startsWith(root) || !existsSync(filePath) || !statSync(filePath).isFile()) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }
  response.writeHead(200, {
    "Content-Type": CONTENT_TYPES[extname(filePath)] ?? "application/octet-stream",
    "Cache-Control": "no-store",
  });
  createReadStream(filePath).pipe(response);
});

server.listen(port, "127.0.0.1", () => {
  process.stdout.write(`fixtures server on http://127.0.0.1:${port}\n`);
});

const stop = () => {
  server.close(() => process.exit(0));
};

process.on("SIGTERM", stop);
process.on("SIGINT", stop);
