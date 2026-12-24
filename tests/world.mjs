// A whole sample world in memory: the five organisations wired to each other with no network.
import { readFileSync } from "node:fs";
import { generateKeyPair } from "../packages/correction-notice/correction-notice.js";
import { Institution, MemoryStore } from "../institution/server/core.js";

export const CONFIG = JSON.parse(readFileSync(new URL("../sites.config.json", import.meta.url), "utf8"));
export const HOLDERS = Object.keys(CONFIG.sites).filter(id => CONFIG.sites[id].kind === "holder");

export async function makeWorld({ start = Date.UTC(2027, 0, 5, 9, 0, 0) } = {}) {
  const world = { now: start, sites: {}, requests: [] };
  const { privateJwk } = await generateKeyPair("calderbrook-test");
  const fetcher = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    const id = Object.keys(world.sites).find(name => CONFIG.sites[name].local === url.origin);
    world.requests.push(`${init.method || "GET"} ${url.origin}${url.pathname}`);
    if (!id) {
      throw new Error(`No sample site at ${url.origin}`);
    }
    return world.sites[id].handle(new Request(url, init));
  };
  for (const id of Object.keys(CONFIG.sites)) {
    if (!CONFIG.sites[id].kind) {
      continue;
    }
    world.sites[id] = new Institution({
      id, config: CONFIG, target: "local", store: new MemoryStore(), fetcher,
      privateJwk: id === "records" ? privateJwk : null, clock: () => world.now,
    });
  }
  world.call = async (id, method, path, body) => {
    const response = await fetcher(`${CONFIG.sites[id].local}${path}`, {
      method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json() };
  };
  world.identity = id => Object.fromEntries(CONFIG.sites[id].identity.map(field => [field.name, field.expected]));
  world.status = async (id, reference) => (await world.call(id, "GET", `/api/record?case=${reference}`)).body.status;
  world.visit = reference => world.call("records", "POST", "/api/desk/visit", { case: reference, document: "passport", identity: world.identity("records") });
  world.notice = async (reference, audience) => (await world.call("records", "POST", "/api/notice/issue", { case: reference, audience, identity: world.identity("records") })).body;
  world.present = async (id, reference, extra = {}) => {
    const issued = await world.notice(reference, id);
    return world.call(id, "POST", "/api/notice/present", { case: reference, notice: issued.notice, identity: world.identity(id), declaration: true, ...extra });
  };
  world.wait = seconds => { world.now += seconds * 1000; };
  return world;
}

let counter = 0;
export function caseReference(suffix = "") {
  counter += 1;
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let text = "";
  let value = counter * 7919 + 12345;
  for (let index = 0; index < 10; index += 1) {
    text += letters[value % letters.length];
    value = Math.floor(value / 3) + 17 * (index + 1);
  }
  return `AOP-${text}${suffix}`;
}
