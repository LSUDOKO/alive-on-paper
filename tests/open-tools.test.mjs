// What outside agents can use: the rules, the MCP endpoint and WebMCP.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { generateKeyPair, issueNotice } from "../packages/correction-notice/correction-notice.js";
import { countryFor, letterFor, orderReal, ruleSummary } from "../sites/desk/js/rules.js";
import { offerTools } from "../sites/desk/js/webmcp.js";
import { MCP_PATH, RulesMcp } from "../sites/desk/server/mcp.js";

const rules = JSON.parse(await readFile(new URL("../sites/desk/data/real-rules.json", import.meta.url), "utf8"));
const byId = Object.fromEntries(rules.organisations.map(item => [item.id, item]));
const ISSUER = "https://calderbrook-records.pages.dev";
const BANK = "https://harrowgate-bank.pages.dev";
const REFERENCE = "AOP-ABCDEFGHJK";
const { privateJwk, publicJwk } = await generateKeyPair("test");
const server = new RulesMcp({ rules, issuer: ISSUER, audiences: { bank: BANK }, keysOf: async () => [{ ...publicJwk, kid: "test" }] });

async function rpc(method, params, id = method.startsWith("notifications/") ? undefined : 1) {
  const answer = await server.handle(new Request(`https://desk.example${MCP_PATH}`, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) }));
  return { status: answer.status, body: answer.status === 202 ? null : await answer.json() };
}
const use = async (name, args) => (await rpc("tools/call", { name, arguments: args })).body.result;

test("every real rule has its own words, an https link, a read date and a country", () => {
  assert.equal(new Set(rules.organisations.map(item => item.id)).size, rules.organisations.length);
  for (const item of rules.organisations) {
    assert.ok(["US", "IN", "GB"].includes(item.country), item.id);
    assert.ok(item.steps.length, item.id);
    for (const step of item.steps) {
      assert.ok(step.quote.length > 15, item.id);
      assert.match(step.url, /^https:\/\//);
      assert.match(step.read_on || rules.checked_on, /^2026-\d\d-\d\d$/);
    }
    for (const need of item.needs_first || []) {
      assert.equal(byId[need].country, item.country, `${item.id} waits for another country`);
    }
  }
});

test("each country's order starts with the source, and Aadhaar comes before the pension", () => {
  const ordered = orderReal(rules.organisations);
  for (const country of ["US", "IN", "GB"]) {
    assert.equal(ruleSummary(ordered, country)[0].kind, "source", country);
  }
  const india = ruleSummary(ordered, "IN").map(item => item.id);
  assert.ok(india.indexOf("in-uidai") < india.indexOf("in-pension"));
  assert.equal(countryFor("en-IN"), "IN");
  assert.equal(countryFor("en-GB"), "GB");
  for (const other of ["fr-FR", "en", "", undefined]) {
    assert.equal(countryFor(other), "US");
  }
});

test("a letter names its reader, and the UK letter asks who else was told", () => {
  assert.match(letterFor(byId["uk-any"], { checkedOn: rules.checked_on, byId }), /which other organisations/);
  for (const item of rules.organisations) {
    const letter = letterFor(item, { checkedOn: rules.checked_on, byId });
    assert.ok(!/undefined|null|\[object/.test(letter), item.id);
  }
});

test("MCP: a client connects, lists read-only tools and reads a rule", async () => {
  const hello = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
  assert.equal(hello.body.result.protocolVersion, "2025-06-18");
  assert.equal((await rpc("initialize", { protocolVersion: "1999-01-01" })).body.result.protocolVersion, "2025-06-18");
  assert.equal((await rpc("notifications/initialized", {})).status, 202);
  const { tools } = (await rpc("tools/list")).body.result;
  assert.deepEqual(tools.map(tool => tool.name), ["list_organisations", "get_rules", "write_letter", "check_correction_notice"]);
  assert.ok(tools.every(tool => tool.annotations.readOnlyHint && !("run" in tool)));
  const india = await use("list_organisations", { country: "IN" });
  assert.ok(india.structuredContent.organisations.every(item => item.country === "IN"));
  const rule = await use("get_rules", { organisation: "in-uidai" });
  assert.equal(rule.structuredContent.steps[0].readOn, "2026-12-29");
  assert.match((await use("write_letter", { organisation: "ssa" })).structuredContent.letter, /Social Security/);
});

test("MCP: wrong calls are refused in words, and prototype names are not arguments", async () => {
  assert.equal((await rpc("resources/list")).body.error.code, -32601);
  assert.equal((await rpc("tools/call", { name: "delete_everything" })).body.error.code, -32602);
  assert.ok((await use("get_rules", {})).isError);
  assert.ok((await use("get_rules", { organisation: "constructor" })).isError);
  assert.ok((await use("list_organisations", { name: "Wendell" })).isError);
  const get = await server.handle(new Request(`https://desk.example${MCP_PATH}`));
  assert.equal(get.status, 405);
  const junk = await server.handle(new Request(`https://desk.example${MCP_PATH}`, { method: "POST", body: "{" }));
  assert.equal((await junk.json()).error.code, -32700);
});

test("MCP: a good notice checks out, and a changed one or one for another reader does not", async () => {
  const { token } = await issueNotice({ issuer: ISSUER, audience: BANK, reference: REFERENCE, privateJwk: { ...privateJwk, kid: "test" }, keyId: "test" });
  const good = (await use("check_correction_notice", { notice: token, receiver: "bank", case_reference: REFERENCE })).structuredContent;
  assert.equal(good.valid, true, good.reason);
  const other = (await use("check_correction_notice", { notice: token, receiver: "bank", case_reference: "AOP-ZZZZZZZZZZ" })).structuredContent;
  assert.equal(other.code, "wrong_record");
  const forged = (await use("check_correction_notice", { notice: `${token.slice(0, -8)}AAAAAAAA`, receiver: "bank", case_reference: REFERENCE })).structuredContent;
  assert.equal(forged.valid, false);
  assert.equal((await use("check_correction_notice", { notice: "hello", receiver: "bank", case_reference: REFERENCE })).structuredContent.code, "malformed");
});

test("WebMCP: offers the page's actions, hides private context and asks before a reset", async () => {
  const taken = {};
  let ran = 0;
  const registerActions = registry => {
    registry.register({ name: "check_records", description: "d", inputSchema: {}, effect: "read", execute: async () => ({ ok: true, sly_data: { case_reference: REFERENCE } }) });
    registry.register({ name: "refused_by_browser", description: "d", inputSchema: {}, effect: "read", execute: async () => ({}) });
    registry.register({ name: "reset_case", description: "d", inputSchema: {}, effect: "irreversible", execute: async () => { ran += 1; return { ok: true }; } });
  };
  const context = { registerTool: async tool => { if (tool.name === "refused_by_browser") { throw new Error("no"); } taken[tool.name] = tool; } };
  let yes = false;
  const names = await offerTools({ registerActions, context, confirm: async () => yes });
  assert.deepEqual(names, ["check_records", "reset_case"]);
  assert.deepEqual(await taken.check_records.execute({}), { ok: true });
  assert.equal(taken.reset_case.annotations.consequentialHint, true);
  assert.equal((await taken.reset_case.execute({})).ok, false);
  assert.equal(ran, 0);
  yes = true;
  await taken.reset_case.execute({});
  assert.equal(ran, 1);
  assert.deepEqual(await offerTools({ registerActions, context: undefined, confirm: async () => true }), []);
});
