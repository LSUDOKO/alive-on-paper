// Serve the built sites on this machine, each on its own origin, with the sample
// organisations' servers running in this process.
//
//   node scripts/serve.mjs [--target local] [--only desk,bank]
//
// Static files get the headers in each site's _headers file, as Cloudflare Pages applies them.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateKeyPair } from "../packages/correction-notice/correction-notice.js";
import { Institution, MemoryStore } from "../institution/server/core.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8",
  ".mp4": "video/mp4", ".webm": "video/webm", ".hocon": "text/plain; charset=utf-8", ".pdf": "application/pdf",
};

function parseHeaders(file) {
  const rules = [];
  if (!existsSync(file)) {
    return rules;
  }
  let current = null;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) {
      continue;
    }
    if (!/^\s/.test(line)) {
      current = { pattern: line.trim(), headers: [] };
      rules.push(current);
    } else if (current) {
      const index = line.indexOf(":");
      current.headers.push([line.slice(0, index).trim(), line.slice(index + 1).trim()]);
    }
  }
  return rules;
}

function matches(pattern, pathname) {
  return pattern.endsWith("*") ? pathname.startsWith(pattern.slice(0, -1)) : pattern === pathname;
}

export async function startSites({ target = "local", only = null, quiet = false } = {}) {
  const config = JSON.parse(await readFile(path.join(ROOT, "sites.config.json"), "utf8"));
  const { privateJwk } = await generateKeyPair("calderbrook-local");
  const servers = [];
  for (const [id, site] of Object.entries(config.sites)) {
    if (only && !only.includes(id)) {
      continue;
    }
    const root = path.join(ROOT, "dist", target, id);
    if (!existsSync(root)) {
      continue;
    }
    const origin = new URL(site.local);
    const institution = site.kind
      ? new Institution({ id, config, target: "local", store: new MemoryStore(), privateJwk: id === "records" ? privateJwk : null })
      : null;
    const rules = parseHeaders(path.join(root, "_headers"));
    const handler = async (request, response) => {
      const url = new URL(request.url, site.local);
      try {
        if (institution) {
          const chunks = [];
          for await (const chunk of request) {
            chunks.push(chunk);
          }
          const answer = await institution.handle(new Request(url, {
            method: request.method,
            headers: request.headers,
            body: ["GET", "HEAD"].includes(request.method) ? undefined : Buffer.concat(chunks),
          }));
          if (answer) {
            response.writeHead(answer.status, Object.fromEntries(answer.headers));
            response.end(Buffer.from(await answer.arrayBuffer()));
            return;
          }
        }
        let pathname = decodeURIComponent(url.pathname);
        if (pathname.endsWith("/")) {
          pathname += "index.html";
        }
        const file = path.join(root, pathname);
        if (!file.startsWith(root + path.sep) || path.basename(file).startsWith("_")) {
          response.writeHead(404).end("Not found");
          return;
        }
        const info = await stat(file).catch(() => null);
        if (!info?.isFile()) {
          response.writeHead(404, { "content-type": "text/plain" }).end("Not found");
          return;
        }
        const headers = { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" };
        for (const rule of rules) {
          if (matches(rule.pattern, pathname)) {
            for (const [name, value] of rule.headers) {
              headers[name.toLowerCase()] = value;
            }
          }
        }
        response.writeHead(200, headers);
        response.end(await readFile(file));
      } catch (error) {
        console.error(`${id}: ${error.stack || error}`);
        response.writeHead(500).end("Server error");
      }
    };
    // "localhost" may resolve to either loopback address, so listen on both.
    const hosts = origin.hostname === "localhost" ? ["127.0.0.1", "::1"] : [origin.hostname];
    for (const host of hosts) {
      // SERVE_DELAY_MS answers every request late, to try the sites on a slow connection.
      const late = Number(process.env.SERVE_DELAY_MS) || 0;
      const server = createServer(late ? (request, response) => setTimeout(handler, late, request, response) : handler);
      await new Promise((resolve, reject) => server.once("error", reject).listen(Number(origin.port), host, resolve));
      servers.push(server);
    }
    if (!quiet) {
      console.log(`${site.name.padEnd(34)} ${site.local}`);
    }
  }
  return { config, stop: () => Promise.all(servers.map(server => new Promise(resolve => server.close(resolve)))) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
  await startSites({ only });
  console.log("ready");
}
