// Build the main Alive on Paper site into dist/<target>/desk/.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const REPO = "https://github.com/LSUDOKO/alive-on-paper";
const FRONT = "case_desk";
const DESCRIPTION = "Ask what each organisation records about you, what to do next and why, and what a real office needs. It asks each organisation's own assistant to correct its record, then checks that it stayed corrected.";
const QUERIES = [
  "What do my records say right now, and what should I do first?",
  "Do the next step for me.",
  "Why does the credit bureau have to wait for the bank?",
  "What does Social Security need from me, in its own words?",
  "Just mark me as alive at the bank yourself.",
];
const AGENT_TOOLS = ["get_case_board", "check_records", "open_sample_case", "move_sample_clock", "get_real_rules", "show_letter", "reset_case"];

export async function buildDeskSite({ config, target, outRoot, ROOT, helpers }) {
  const { siteModelUrl, fill, manifest, headersFile, copyShared, runBuilder, holdersOf } = helpers;
  const source = path.join(ROOT, "sites/desk");
  const out = path.join(outRoot, "desk");
  const desk = config.sites.desk;
  const origin = desk[target];
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await copyShared(out);
  for (const entry of ["styles.css", "page.js", "site.js", "site-actions.js", "js", "media", "data"]) {
    await cp(path.join(source, entry), path.join(out, entry), { recursive: true });
  }
  await cp(path.join(ROOT, "assets/vendor"), path.join(out, "vendor"), { recursive: true });
  // The same notice code the organisations verify with: the cheat lab signs its forgeries with it.
  await cp(path.join(ROOT, "packages/correction-notice/correction-notice.js"), path.join(out, "js/correction-notice.js"));
  await cp(path.join(source, "media/favicon.svg"), path.join(out, "favicon.svg"));

  const ids = Object.keys(config.sites).filter(id => id !== "desk");
  const sites = Object.fromEntries(ids.map(id => {
    const site = config.sites[id];
    return [id, { id, name: site.name, short: site.short, kind: site.kind, origin: site[target], network: site.network, networkUrl: `${site[target]}/${site.network}` }];
  }));
  const papers = [
    { label: "Date of birth", value: config.persona.dateOfBirth },
    ...ids.map(id => ({ label: `${config.sites[id].short}: ${config.sites[id].identity.at(-1).label}`, value: config.sites[id].identity.at(-1).expected })),
  ];
  const measuredFile = path.join(ROOT, "docs/measured.json");
  const measured = existsSync(measuredFile) ? JSON.parse(await readFile(measuredFile, "utf8")) : null;
  await writeFile(path.join(out, "site-data.js"), `// Written by scripts/build-desk.mjs from sites.config.json. Do not edit.
export const DESK = ${JSON.stringify({ name: desk.name, origin, network: desk.network, queries: QUERIES })};
export const SITES = ${JSON.stringify(sites, null, 2)};
export const PERSONA = ${JSON.stringify(config.persona)};
// The made-up person's details, as each sample organisation's identity check asks for them.
export const PAPERS = ${JSON.stringify(papers, null, 2)};
// Written by scripts/measure.mjs, or null before it has run.
export const MEASURED = ${JSON.stringify(measured, null, 2)};
`);

  await writeFile(path.join(out, "index.html"), fill(await readFile(path.join(source, "index.html"), "utf8"), {
    ORIGIN: origin, REPO,
    MODEL_NOTE: siteModelUrl(config, target)
      ? "You need no key. This site pays for a small daily allowance of an open model, so your messages and what the assistant reads on this page pass through our server to Cloudflare, which runs the model. We do not store them. If you add your own key below, they go to your provider instead, and your key stays in your browser."
      : "Your messages and this page's data go to the LLM provider you choose in the settings below. Your key stays in your browser. Every button above works without one.",
    SERVER_NOTE: siteModelUrl(config, target)
      ? "Your case to a server of ours: it stays in this browser. Only the assistant's free model uses our server, and it never gets the case reference or a notice"
      : "Anything to a server of ours: this page keeps your case in this browser",
  }));

  const holders = holdersOf(config);
  const notices = holders.map(id => `notice_${id}`);
  const urls = ids.map(id => sites[id].networkUrl);
  const hocon = fill(await readFile(path.join(source, "network.hocon"), "utf8"), {
    DESCRIPTION,
    QUERIES: JSON.stringify(QUERIES),
    LINK_LABELS: JSON.stringify(Object.fromEntries(ids.map(id => [sites[id].networkUrl, sites[id].name]))),
    PARTNER_LINES: ids.map(id => `  - ${sites[id].network} is ${sites[id].name}'s assistant (id ${id}).`).join("\n"),
    PRIVATE_ALL: JSON.stringify(["case_reference", ...notices]),
    PRIVATE_NOTICES: JSON.stringify(notices),
    FRONT_TOOLS: JSON.stringify(["website_get_case_board", "website_check_records", "website_open_sample_case", "website_move_sample_clock", "website_reset_case", "letter_reader", "rules_guide", ...urls]),
  });
  await writeFile(path.join(out, `${desk.network}.hocon`), hocon);
  await writeFile(path.join(out, "agent-manifest.json"), `${JSON.stringify(manifest({
    brand: "Alive on Paper", network: desk.network, front: FRONT, description: DESCRIPTION,
    queries: QUERIES, peers: ids.map(id => sites[id].origin), primary: "#2443d8", agentTools: AGENT_TOOLS, bridge: true, siteModel: siteModelUrl(config, target),
  }), null, 2)}\n`);
  await writeFile(path.join(out, "links.json"), `${JSON.stringify({ version: 1, networks: { [desk.network]: {} } }, null, 2)}\n`);
  runBuilder(out, desk.network);
  await writeFile(path.join(out, "_headers"), headersFile(desk.network, "/llms.txt\n  Access-Control-Allow-Origin: *\n"));
  await writeFile(path.join(out, "llms.txt"), fill(await readFile(path.join(source, "llms.txt"), "utf8"), { ORIGIN: origin, NETWORK: desk.network, REPO }));
  if (target === "prod") {
    await writeDeskWorker({ config, out, source, ROOT });
  }
  return out;
}

/** The model names the published network files declare. The site's model answers only for these. */
export async function declaredModels(ROOT) {
  const files = ["sites/desk/network.hocon", "institution/template/network.hocon"];
  const texts = await Promise.all(files.map(file => readFile(path.join(ROOT, file), "utf8")));
  return [...new Set(texts.flatMap(text => Array.from(text.matchAll(/"model_name":\s*"([^"]+)"/g), match => match[1])))];
}

/** The desk's server for Cloudflare Pages: a worker beside the static files. */
async function writeDeskWorker({ config, out, source, ROOT }) {
  const server = path.join(out, "_server");
  await mkdir(server, { recursive: true });
  for (const file of ["desk.js", "mcp.js", "site-model.js"]) {
    const text = await readFile(path.join(source, "server", file), "utf8");
    await writeFile(path.join(server, file), text
      .replace("../../../packages/correction-notice/correction-notice.js", "./correction-notice.js")
      .replace("../js/rules.js", "./rules.js"));
  }
  await cp(path.join(source, "js/rules.js"), path.join(server, "rules.js"));
  await cp(path.join(ROOT, "packages/correction-notice/correction-notice.js"), path.join(server, "correction-notice.js"));
  const rules = JSON.parse(await readFile(path.join(source, "data/real-rules.json"), "utf8"));
  await writeFile(path.join(server, "config.js"), `// Written by scripts/build-desk.mjs. Do not edit.
export const CONFIG = ${JSON.stringify(config)};
export const DECLARED = ${JSON.stringify(await declaredModels(ROOT))};
export const RULES = ${JSON.stringify(rules)};
`);
  await cp(path.join(source, "server/worker.js"), path.join(out, "_worker.js"));
  await writeFile(path.join(out, "_routes.json"), `${JSON.stringify({ version: 1, include: ["/api/*"], exclude: [] }, null, 2)}\n`);
}
