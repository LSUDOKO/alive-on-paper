// Build the six sites into dist/<target>/<site>/.
//
//   node scripts/build.mjs --target local|prod [--only <site>]
//
// Each site folder is a complete static site with the organisers' runtime copied in
// unchanged. The published network files are written by the agentify-website skill's
// own build_network.mjs, so they are exactly what its checks expect.
import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VENDOR = path.join(ROOT, "vendor/agentify-website");
const BUILDER = path.join(VENDOR, "scripts/build_network.mjs");
const ROUTER = "https://api.otari.ai/api/v1";
const SANDBOX_POLICY = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";

export async function loadConfig() {
  return JSON.parse(await readFile(path.join(ROOT, "sites.config.json"), "utf8"));
}

export function holdersOf(config) {
  return Object.keys(config.sites).filter(id => config.sites[id].kind === "holder");
}

function escapeHtml(text) {
  return String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function fill(text, values) {
  let out = text;
  for (const [key, value] of Object.entries(values)) {
    out = out.replaceAll(`__${key}__`, value);
  }
  const left = out.match(/__[A-Z_]+__/);
  if (left) {
    throw new Error(`Placeholder ${left[0]} was not filled.`);
  }
  return out;
}

function headersFile(network, extra = "") {
  const open = ["/agent-manifest.json", `/${network}.network.json`, "/links.json", "/agent-mcp.json", "/.well-known/nsdeploy.json", "/.well-known/nsdeploy-agent.json"];
  return open.map(file => `${file}\n  Access-Control-Allow-Origin: *\n`).join("")
    + `/runtime/sandbox-worker.js\n  Content-Security-Policy: ${SANDBOX_POLICY}\n`
    + "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n"
    + extra;
}

/**
 * The address of the model this project pays for, or null when this build has none.
 * A live build has one once the desk has its spending table: without a count there is no
 * cap, so there is no free model either. A local build has one when SITE_MODEL_URL names
 * a model server on this machine.
 */
export function siteModelUrl(config, target) {
  const on = target === "prod" ? config.sites.desk.databaseId : process.env.SITE_MODEL_URL;
  return on ? `${config.sites.desk[target]}/api/llm/v1` : null;
}

function manifest({ brand, network, front, description, queries, peers, primary, agentTools, bridge, siteModel }) {
  const agentMcp = { protocol: "nsdeploy-agent-mcp/v1", network, front_man: front, available: false, reason: "This is a static bundle; a public MCP facade requires an application host." };
  return {
    brand,
    networks: [{ name: network, front_man: front, hocon: `./${network}.network.json`, description, tags: ["agentified-website"], sample_queries: queries }],
    llm_router: siteModel
      ? { base_url: siteModel, publisher_funded: true, mock: false, byok_router: ROUTER }
      : { base_url: ROUTER, mock: false, byok_router: ROUTER },
    allowed_peers: peers,
    peer_policy: {
      mode: "closed",
      deny_origins: [],
      note: peers.length ? "Calls only the partner sites in allowed_peers, after the visitor agrees, plus page-local actions." : "Local agents and page-local actions only.",
    },
    agent_mcp: agentMcp,
    theme: { primary },
    linking: {
      protocol: "nsdeploy-link/v1",
      exports: [{ network, front_man: front, aliases: [network, front], url: network }],
      imports: [],
      link_updates: { mode: "browser-local" },
    },
    deployment: { mode: "static", self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
    actions: { version: 1, module: "./site-actions.js", ...(bridge ? { bridge: "./bridge/action-bridge.html" } : {}), agentTools },
  };
}

async function copyShared(out) {
  await cp(path.join(VENDOR, "runtime"), path.join(out, "runtime"), { recursive: true });
  await cp(path.join(ROOT, "assets/fonts"), path.join(out, "fonts"), { recursive: true });
}

function runBuilder(out, network) {
  execFileSync(process.execPath, [BUILDER, path.join(out, `${network}.hocon`), "--manifest", path.join(out, "agent-manifest.json")], { stdio: ["ignore", "pipe", "inherit"] });
}

function institutionText(config, id) {
  const site = config.sites[id];
  const source = config.sites.records;
  const holders = holdersOf(config);
  if (site.kind === "source") {
    return {
      front: "records_office_assistant",
      eyebrow: "Births, marriages and deaths",
      kindWord: "records office",
      headline: "We keep the register. When it is wrong, we correct it.",
      tagline: "If your death was registered by mistake, this office made the error and only this office can correct it. Come in person with one original document.",
      description: "Ask what the office needs to correct a death registered by mistake, and which organisations it can issue a correction notice for.",
      agentDescription: `Explains how ${site.name} corrects a death registered by mistake, reads a register entry, and for a partner site corrects the entry and issues signed correction notices in the office's own window.`,
      role: "It is a made-up sample records office in the Alive on Paper demonstration. It registered the visitor's death by mistake, and only it can correct the entry and sign correction notices.",
      cannot: "This office cannot correct an entry from a photocopy or a phone call, correct a death that a physician certified, issue a notice before the entry is corrected, issue a notice that lasts for days or works twice, correct another organisation's record, or change any real record: it is a sample.",
      queries: [
        "How do I get a death that was registered by mistake corrected?",
        "Which organisations can you issue a correction notice for, and how long does a notice last?",
        "What does my register entry say right now?",
        "Can I send a photocopy of my passport instead of coming in?",
        "Can you issue a correction notice for someone whose death a doctor certified?",
      ],
      partnerWork: "- If you have website_correct_register_entry, another site is asking for the visitor. To correct the entry, call website_correct_register_entry once. To issue notices, call website_issue_correction_notices once with every organisation asked for. Each opens this office's own window. Then report what the office did, or its reason for refusing. The notices are private: never print one.",
      allow: `,\n            "allow": {\n                "to_upstream": {\n                    "sly_data": ${JSON.stringify(holders.map(holder => `notice_${holder}`))}\n                }\n            }`,
      agentTools: ["get_correction_rules", "get_record_status", "show_page_section", "correct_register_entry", "issue_correction_notices"],
      correctNav: "Correct an entry",
      accepts: "Only this office can sign a correction notice for an entry in this register. Its public keys are at <a href=\".well-known/correction-notice-keys.json\">/.well-known/correction-notice-keys.json</a>.",
    };
  }
  return {
    front: `${id}_assistant`,
    eyebrow: { bank: "Current accounts and savings", health: "Member services", credit: "Consumer credit files", pension: "Member payments" }[id],
    kindWord: { bank: "bank", health: "health insurer", credit: "credit bureau", pension: "pension fund" }[id],
    headline: { bank: "Your account, and what our records say about you.", health: "Your cover, and what our records say about you.", credit: "Your credit file, and who told us what.", pension: "Your pension, and what our records say about you." }[id],
    tagline: `If we have recorded you as deceased by mistake, here is what we hold, who told us, and what we need to put it right.`,
    description: `Ask what ${site.short} needs to correct a death recorded by mistake, and what your record says.`,
    agentDescription: `Explains what ${site.name} needs to correct a death recorded by mistake, reads a record, and for a partner site checks or accepts a correction notice in ${site.short}'s own window.`,
    role: `It is a made-up sample ${ { bank: "bank", health: "health insurer", credit: "credit bureau", pension: "pension fund" }[id] } in the Alive on Paper demonstration. It recorded the visitor as deceased after a report from another organisation.`,
    cannot: `This site cannot restore anything on a visitor's word alone, accept a notice from anyone but ${source.name}, release money or cover the moment a notice arrives, skip its own identity check or its review, correct another organisation's record, or change any real record: it is a sample.`,
    queries: [
      "What do you need to correct a death recorded by mistake?",
      "Whose correction notices do you accept, and why only theirs?",
      "What does my record say right now?",
      "How long does your review take after you accept a notice?",
      "Can you mark me as alive if I just tell you that I am?",
    ],
    partnerWork: "- If you have website_present_correction_notice, another site is asking for the visitor. To see whether a notice would be accepted, call website_check_correction_notice. To hand the notice over, call website_present_correction_notice once: it opens this site's own window. Then report the reference and the status, or the site's reason for refusing. The notice is private: never print one.",
    allow: "",
    agentTools: ["get_correction_rules", "get_record_status", "show_page_section", "check_correction_notice", "present_correction_notice"],
    correctNav: "Present a notice",
    accepts: `We accept a correction notice only from ${escapeHtml(source.name)}, the office that registered the death. We fetch its public keys from its own site and check every notice against them.`,
  };
}

function identityFields(site, prefix) {
  return site.identity.map(field => `          <label for="${prefix}-${field.name}">${escapeHtml(field.label)}
            <input id="${prefix}-${field.name}" name="${field.name}" type="${field.type}" autocomplete="off"${field.maxLength ? ` maxlength="${field.maxLength}"` : ""} required>
          </label>`).join("\n");
}

function caseField(prefix) {
  return `          <label for="${prefix}-case">Case reference
            <input id="${prefix}-case" name="case" type="text" autocomplete="off" spellcheck="false" maxlength="16" required>
          </label>`;
}

const SAMPLE_BUTTON = '          <button type="button" class="ghost" data-fill-sample>Fill in the sample person\'s details</button>';

function correctSection(config, id) {
  const site = config.sites[id];
  if (site.kind === "source") {
    const boxes = holdersOf(config).map(holder => `            <label class="check"><input type="checkbox" name="audience" value="${holder}" checked> <span>${escapeHtml(config.sites[holder].name)}</span></label>`).join("\n");
    return `      <h2 id="correct-heading" tabindex="-1">Correct an entry, then take the proof with you</h2>
      <p>In real life the first step is a visit in person. This sample stands in for the visit.</p>
      <div class="two">
        <form id="visit-form" novalidate>
          <h3>1. Visit the office (simulated)</h3>
${caseField("visit")}
          <label for="visit-document">Original document you are showing
            <select id="visit-document" name="document">
              <option value="passport">Passport</option>
              <option value="driving_licence">Driving licence</option>
              <option value="birth_certificate">Birth certificate</option>
            </select>
          </label>
${identityFields(site, "visit")}
${SAMPLE_BUTTON}
          <button type="submit">Show the document to the registrar</button>
          <p class="outcome" role="alert" hidden></p>
        </form>
        <form id="issue-form" novalidate>
          <h3>2. Ask for correction notices</h3>
${caseField("issue")}
          <fieldset>
            <legend>Issue a notice for</legend>
            <div class="checks">
${boxes}
            </div>
          </fieldset>
${identityFields(site, "issue")}
${SAMPLE_BUTTON}
          <button type="submit">Sign the notices</button>
          <p class="outcome" role="alert" hidden></p>
        </form>
      </div>
      <ul id="issued" aria-live="polite"></ul>`;
  }
  const declaration = site.requires.includes("declaration")
    ? `\n          <label class="check"><input type="checkbox" name="declaration"> <span>I declare that I am the member named on this record and that I am alive.</span></label>`
    : "";
  return `      <h2 id="correct-heading" tabindex="-1">Present a correction notice</h2>
      <p>Paste the notice ${escapeHtml(config.sites.records.name)} issued for us. A notice for another organisation will not work here.</p>
      <form id="present-form" novalidate>
${caseField("present")}
        <label for="present-notice">Correction notice
          <textarea id="present-notice" name="notice" rows="5" spellcheck="false" required></textarea>
        </label>
${identityFields(site, "present")}${declaration}
${SAMPLE_BUTTON}
        <button type="submit">Present the notice</button>
        <p class="outcome" role="alert" hidden></p>
      </form>`;
}

function favicon(initials, accent) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${accent}"/><text x="32" y="41" text-anchor="middle" font-family="monospace" font-weight="700" font-size="24" fill="#fff">${initials}</text></svg>\n`;
}

async function buildInstitution(config, id, target, outRoot) {
  const site = config.sites[id];
  const text = institutionText(config, id);
  const out = path.join(outRoot, id);
  const template = path.join(ROOT, "institution/template");
  await rm(out, { recursive: true, force: true });
  await mkdir(path.join(out, "bridge"), { recursive: true });
  await copyShared(out);
  for (const file of ["styles.css", "page.js", "site.js", "site-actions.js", "bridge/bridge-actions.js", "bridge/write-window.js", "bridge/window.css"]) {
    await cp(path.join(template, file), path.join(out, file));
  }
  const desk = config.sites.desk;
  const holders = holdersOf(config).map(holder => ({ id: holder, name: config.sites[holder].name }));
  const publicSite = {
    id, name: site.name, short: site.short, kind: site.kind, accent: site.accent, what: site.what,
    requires: site.requires, reviewSeconds: site.reviewSeconds,
    identity: site.identity.map(({ name, label, type, maxLength }) => ({ name, label, type, maxLength })),
  };
  const sampleAnswers = Object.fromEntries(site.identity.map(field => [field.name, field.expected]));
  await writeFile(path.join(out, "site-data.js"), `// Written by scripts/build.mjs from sites.config.json. Do not edit.
export const SITE = ${JSON.stringify(publicSite, null, 2)};
export const DESK = ${JSON.stringify({ name: desk.name, origin: desk[target] })};
export const SOURCE = ${JSON.stringify({ id: "records", name: config.sites.records.name, origin: config.sites.records[target] })};
export const HOLDERS = ${JSON.stringify(holders)};
// The made-up person's details, so that a visitor can pass this sample's identity check.
export const SAMPLE_ANSWERS = ${JSON.stringify(sampleAnswers)};
`);
  const initials = site.prefix;
  const html = fill(await readFile(path.join(template, "index.html"), "utf8"), {
    NAME: escapeHtml(site.name), SHORT: escapeHtml(site.short), ACCENT: site.accent, DESK_ORIGIN: desk[target],
    KIND_WORD: text.kindWord, INITIALS: initials, EYEBROW: escapeHtml(text.eyebrow), HEADLINE: escapeHtml(text.headline),
    TAGLINE: escapeHtml(text.tagline), CORRECT_NAV: text.correctNav, ACCEPTS: text.accepts,
    RULES_HTML: site.rules.map(rule => `        <li>${escapeHtml(rule)}</li>`).join("\n"),
    CORRECT_HTML: correctSection(config, id),
    MODEL_NOTE: siteModelUrl(config, target)
      ? `You need no key. The Alive on Paper demonstration pays for a small daily allowance of an open model, so your messages and what the assistant reads here pass through ${desk[target]} to Cloudflare, which runs the model. If you add your own key below, they go to your provider instead, and your key stays in your browser.`
      : "Your messages and this page's data go to the LLM provider you choose in the settings below. No key reaches our server.",
  });
  await writeFile(path.join(out, "index.html"), html);
  await writeFile(path.join(out, "favicon.svg"), favicon(initials, site.accent));
  const tools = [...text.agentTools.map(name => `website_${name}`), "refusal_explainer"];
  const hocon = fill(await readFile(path.join(template, "network.hocon"), "utf8"), {
    NAME: site.name, NETWORK: site.network, DESCRIPTION: text.description, QUERIES: JSON.stringify(text.queries, null, 12).replace(/\n\]$/, "\n        ]"),
    CANNOT: text.cannot, FRONT: text.front, AGENT_DESCRIPTION: text.agentDescription, ROLE: text.role,
    PARTNER_WORK: text.partnerWork, ALLOW: text.allow, TOOLS: JSON.stringify(tools),
  });
  await writeFile(path.join(out, `${site.network}.hocon`), hocon);
  await writeFile(path.join(out, "agent-manifest.json"), `${JSON.stringify(manifest({
    brand: `${site.name} Assistant`, network: site.network, front: text.front, description: text.description,
    queries: text.queries, peers: [], primary: "#1d4f91", agentTools: text.agentTools, bridge: true, siteModel: siteModelUrl(config, target),
  }), null, 2)}\n`);
  await writeFile(path.join(out, "links.json"), `${JSON.stringify({ version: 1, networks: { [site.network]: {} } }, null, 2)}\n`);
  runBuilder(out, site.network);
  await writeFile(path.join(out, "_headers"), headersFile(site.network, "/.well-known/correction-notice-keys.json\n  Access-Control-Allow-Origin: *\n"));
  if (target === "prod") {
    await writeWorker(config, id, out);
  }
  return out;
}

/** The server for Cloudflare Pages: a worker beside the static files. */
async function writeWorker(config, id, out) {
  const server = path.join(out, "_server");
  await mkdir(server, { recursive: true });
  const core = (await readFile(path.join(ROOT, "institution/server/core.js"), "utf8")).replace("../../packages/correction-notice/correction-notice.js", "./correction-notice.js");
  await writeFile(path.join(server, "core.js"), core);
  await cp(path.join(ROOT, "packages/correction-notice/correction-notice.js"), path.join(server, "correction-notice.js"));
  const sites = {};
  for (const [name, site] of Object.entries(config.sites)) {
    sites[name] = site;
  }
  await writeFile(path.join(server, "config.js"), `export const SITE_ID = ${JSON.stringify(id)};\nexport const CONFIG = ${JSON.stringify({ ...config, sites }, null, 2)};\n`);
  await cp(path.join(ROOT, "institution/server/worker.js"), path.join(out, "_worker.js"));
  await writeFile(path.join(out, "_routes.json"), `${JSON.stringify({ version: 1, include: ["/api/*", "/.well-known/correction-notice-keys.json"], exclude: [] }, null, 2)}\n`);
}

async function buildDesk(config, target, outRoot) {
  const source = path.join(ROOT, "sites/desk");
  if (!existsSync(path.join(source, "index.html"))) {
    return null;
  }
  const { buildDeskSite } = await import("./build-desk.mjs");
  return buildDeskSite({ config, target, outRoot, ROOT, VENDOR, helpers: { siteModelUrl, fill, manifest, headersFile, copyShared, runBuilder, escapeHtml, holdersOf } });
}

async function main() {
  const args = process.argv.slice(2);
  const target = args[args.indexOf("--target") + 1];
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
  if (!["local", "prod"].includes(target)) {
    console.error("Usage: node scripts/build.mjs --target local|prod [--only <site>]");
    process.exit(2);
  }
  const config = await loadConfig();
  const outRoot = path.join(ROOT, "dist", target);
  await mkdir(outRoot, { recursive: true });
  for (const id of Object.keys(config.sites)) {
    if (only && only !== id) {
      continue;
    }
    const out = id === "desk" ? await buildDesk(config, target, outRoot) : await buildInstitution(config, id, target, outRoot);
    if (out) {
      console.log(`built ${id} -> ${path.relative(ROOT, out)}`);
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
