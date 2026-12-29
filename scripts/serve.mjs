// Serve the built sites on this machine, each on its own origin, with the sample
// organisations' servers running in this process.
//
//   node scripts/serve.mjs [--target local] [--only desk,bank]
//
// To try the assistant without a key, name a model server on this machine that speaks the
// chat-completions format, for the build and for this script:
//   SITE_MODEL_URL=http://127.0.0.1:8099/v1 npm start
//
// Static files get the headers in each site's _headers file, as Cloudflare Pages applies them.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { generateKeyPair } from "../packages/correction-notice/correction-notice.js";
import { Institution, MemoryStore } from "../institution/server/core.js";
import { DeskServer } from "../sites/desk/server/desk.js";
import { MemoryMeter } from "../sites/desk/server/site-model.js";
import { declaredModels } from "./build-desk.mjs";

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

/** The desk's server on this machine. The site's model is a local one, or off. */
async function localDesk(config, upstream) {
  const rules = JSON.parse(await readFile(path.join(ROOT, "sites/desk/data/real-rules.json"), "utf8"));
  const run = async (model, body) => {
    const reply = await fetch(`${upstream}/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model, ...body }) });
    if (!reply.ok) {
      throw new Error(`The local model answered ${reply.status}.`);
    }
    return reply.body;
  };
  return new DeskServer({ config, target: "local", rules, declared: await declaredModels(ROOT), model: upstream ? { run, meter: new MemoryMeter() } : {} });
}

export async function startSites({ target = "local", only = null, quiet = false, siteModelUrl = process.env.SITE_MODEL_URL } = {}) {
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
    const api = institution || await localDesk(config, siteModelUrl);
    const rules = parseHeaders(path.join(root, "_headers"));
    const handler = async (request, response) => {
      const url = new URL(request.url, site.local);
      try {
        if (institution || url.pathname.startsWith("/api/")) {
          const chunks = [];
          for await (const chunk of request) {
            chunks.push(chunk);
          }
          const answer = await api.handle(new Request(url, {
            method: request.method,
            headers: request.headers,
            body: ["GET", "HEAD"].includes(request.method) ? undefined : Buffer.concat(chunks),
          }));
          if (answer) {
            response.writeHead(answer.status, Object.fromEntries(answer.headers));
            if (answer.body) {
              // A model's answer arrives in pieces, so pass each piece on as it comes.
              await pipeline(Readable.fromWeb(answer.body), response).catch(error => {
                if (error.code !== "ERR_STREAM_PREMATURE_CLOSE") {
                  throw error;
                }
              });
            } else {
              response.end();
            }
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
        if (response.headersSent) {
          response.destroy();
        } else {
          response.writeHead(500).end("Server error");
        }
      }
    };
    // "localhost" may resolve to either loopback address, so listen on both.
    const hosts = origin.hostname === "localhost" ? ["127.0.0.1", "::1"] : [origin.hostname];
    for (const host of hosts) {
      // SERVE_DELAY_MS answers every request late, to try the sites on a slow connection.
      const late = Number(process.env.SERVE_DELAY_MS) || 0;
      const server = createServer(late ? (request, response) => setTimeout(handler, late, request, response) : handler);
      const listening = await new Promise((resolve, reject) => {
        // Some machines and containers have no IPv6. The other address is then enough.
        server.once("error", error => (host === "::1" && ["EAFNOSUPPORT", "EADDRNOTAVAIL"].includes(error.code) ? resolve(false) : reject(error)));
        server.listen(Number(origin.port), host, () => resolve(true));
      });
      if (listening) {
        servers.push(server);
      }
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
