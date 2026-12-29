// Deploy the six sites to Cloudflare Pages.
//
//   node scripts/deploy.mjs [--only <site>] [--setup]
//
// --setup also creates the desk's spending table, which switches on the model the site pays for,
// and each database's table and, once, the records office's signing key.
// The key is generated here and piped straight to Cloudflare: it is never printed or saved.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateKeyPair } from "../packages/correction-notice/correction-notice.js";
import { D1Meter } from "../sites/desk/server/site-model.js";
import { loadConfig } from "./build.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const setup = args.includes("--setup");

function wrangler(parameters, options = {}) {
  return execFileSync("wrangler", parameters, { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", ...options });
}

async function deploy(config, id) {
  const site = config.sites[id];
  const folder = path.join(ROOT, "dist/prod/_deploy", id);
  await mkdir(folder, { recursive: true });
  const database = site.databaseId
    ? `\n[[d1_databases]]\nbinding = "DB"\ndatabase_name = "${site.database}"\ndatabase_id = "${site.databaseId}"\n`
    : "";
  // global_fetch_strictly_public: one sample site's server reads another's over the public internet.
  await writeFile(path.join(folder, "wrangler.toml"), `name = "${site.project}"\npages_build_output_dir = "../../${id}"\ncompatibility_date = "2026-12-01"\ncompatibility_flags = ["global_fetch_strictly_public"]\n${database}${id === "desk" ? "\n[ai]\nbinding = \"AI\"\n" : ""}`);
  if (setup && site.databaseId) {
    wrangler(["d1", "execute", site.database, "--remote", "--yes", "--command", id === "desk" ? D1Meter.SCHEMA : "CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, t INTEGER NOT NULL)"]);
    console.log(`${id}: table ready`);
  }
  if (setup && site.kind === "source") {
    const listed = wrangler(["pages", "secret", "list", "--project-name", site.project]);
    if (listed.includes("NOTICE_SIGNING_KEY")) {
      console.log(`${id}: signing key already set, left alone`);
    } else {
      const { privateJwk } = await generateKeyPair(`${id}-${new Date().toISOString().slice(0, 10)}`);
      const put = spawnSync("wrangler", ["pages", "secret", "put", "NOTICE_SIGNING_KEY", "--project-name", site.project], { input: JSON.stringify(privateJwk), encoding: "utf8" });
      if (put.status !== 0) {
        throw new Error(`Could not store the signing key for ${id}.`);
      }
      console.log(`${id}: signing key stored`);
    }
  }
  const out = wrangler(["pages", "deploy", "--branch", "main", "--commit-dirty=true"], { cwd: folder });
  console.log(`${id}: ${(out.match(/https:\/\/\S+/g) || []).at(-1) || "deployed"} -> ${site.prod}`);
}

/** Create the desk's database once and write its id to sites.config.json, as the others have theirs. */
async function createDeskDatabase() {
  const desk = (await loadConfig()).sites.desk;
  if (desk.databaseId) {
    return;
  }
  const find = () => JSON.parse(wrangler(["d1", "list", "--json"])).find(database => database.name === desk.database)?.uuid;
  let id = find();
  if (!id) {
    wrangler(["d1", "create", desk.database]);
    id = find();
  }
  if (!id) {
    throw new Error(`Cloudflare did not list the database ${desk.database} after creating it.`);
  }
  const file = path.join(ROOT, "sites.config.json");
  const text = await readFile(file, "utf8");
  await writeFile(file, text.replace(`"database": "${desk.database}"`, `"database": "${desk.database}",\n      "databaseId": "${id}"`));
  console.log("desk: database ready, id written to sites.config.json");
}

if (setup && (!only || only === "desk")) {
  await createDeskDatabase();
}
const config = await loadConfig();
execFileSync(process.execPath, [path.join(ROOT, "scripts/build.mjs"), "--target", "prod", ...(only ? ["--only", only] : [])], { stdio: "inherit" });
// The sample organisations first: the main site's assistant reads their public files.
for (const id of Object.keys(config.sites).filter(name => name !== "desk").concat("desk")) {
  if (!only || only === id) {
    await deploy(config, id);
  }
}
