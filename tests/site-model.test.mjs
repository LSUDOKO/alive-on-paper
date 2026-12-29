// The model the site pays for: who may use it, what it may cost, and what it never passes on.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { D1Meter, LLM_PATH, MemoryMeter, SiteModel, WORDS, cleanRequest } from "../sites/desk/server/site-model.js";

const HOME = "https://alive-on-paper.pages.dev";
const BANK = "https://harrowgate-bank.pages.dev";
const NAME = "alibaba/qwen3.8-flash";

const streamOf = (...events) => new ReadableStream({
  start(controller) {
    // Split in awkward places, as a network does.
    const bytes = new TextEncoder().encode(events.map(event => `data: ${typeof event === "string" ? event : JSON.stringify(event)}\n\n`).join(""));
    for (let at = 0; at < bytes.length; at += 7) {
      controller.enqueue(bytes.slice(at, at + 7));
    }
    controller.close();
  },
});
const words = content => ({ choices: [{ index: 0, delta: { content }, finish_reason: null }] });
const STOP = { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] };

function site(options = {}) {
  const calls = [];
  const model = new SiteModel({
    origins: [HOME, BANK], declared: [NAME], meter: new MemoryMeter(),
    run: async (name, body) => { calls.push({ name, body }); return streamOf(words("Hé"), words("llo"), STOP, "[DONE]"); },
    ...options,
  });
  return { model, calls };
}

function ask({ origin = HOME, body = {}, headers = {}, method = "POST", path = "/chat/completions", address = "203.0.113.7" } = {}) {
  return new Request(`${HOME}${LLM_PATH}${path}`, {
    method, headers: { "content-type": "application/json", ...(origin ? { origin } : {}), "cf-connecting-ip": address, ...headers },
    ...(method === "POST" ? { body: typeof body === "string" ? body : JSON.stringify({ model: NAME, stream: true, messages: [{ role: "user", content: "Hello" }], ...body }) } : {}),
  });
}

test("a page of this project gets a streamed answer, and its own origin back", async () => {
  const { model } = site();
  const answer = await model.handle(ask({ origin: BANK }));
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get("access-control-allow-origin"), BANK);
  const text = await answer.text();
  const said = text.split("\n\n").filter(part => part.startsWith("data: {")).map(part => JSON.parse(part.slice(6)).choices[0].delta.content || "").join("");
  assert.equal(said, "Héllo");
  assert.ok(text.endsWith("data: [DONE]\n\n"));
});

test("a visitor's key, model settings and extra fields never reach the model", async () => {
  const { model, calls } = site();
  await (await model.handle(ask({ headers: { authorization: "Bearer sk-visitor" }, body: { max_tokens: 99999, temperature: 2, user: "someone", messages: [{ role: "user", content: "Hi", name: "Wendell" }] } }))).text();
  assert.ok(!JSON.stringify(calls).includes("sk-visitor"));
  assert.equal(calls[0].body.max_tokens, 1600);
  assert.deepEqual(Object.keys(calls[0].body.messages[0]).sort(), ["content", "role"]);
  assert.equal("user" in calls[0].body, false);
  assert.equal(calls[0].name, "@cf/openai/gpt-oss-20b");
});

test("other pages, other models and shapeless requests are refused before anything is spent", async () => {
  const { model, calls } = site();
  assert.equal((await model.handle(ask({ origin: "https://example.com" }))).status, 403);
  assert.equal((await model.handle(ask({ origin: null }))).status, 403);
  assert.equal((await model.handle(ask({ body: { model: "openai/gpt-9" } }))).status, 400);
  assert.equal((await model.handle(ask({ body: "not json" }))).status, 400);
  assert.equal((await model.handle(ask({ body: "null" }))).status, 400);
  assert.equal((await model.handle(ask({ body: { messages: [] } }))).status, 400);
  assert.equal((await model.handle(ask({ body: { messages: [{ role: "user", content: "x".repeat(170000) }] } }))).status, 413);
  assert.equal((await model.handle(ask({ method: "GET" }))).status, 405);
  assert.equal(calls.length, 0);
  assert.equal(model.meter.spent.size, 0);
  assert.equal(cleanRequest({ messages: [{ role: "user", content: [{ type: "image_url" }] }] }), null);
  assert.equal(await model.handle(new Request(`${HOME}/index.html`)), null);
});

test("the browser's first question is answered for our pages only", async () => {
  const { model } = site();
  const yes = await model.handle(ask({ method: "OPTIONS" }));
  assert.equal(yes.status, 204);
  assert.equal(yes.headers.get("access-control-allow-headers"), "Content-Type");
  assert.equal((await model.handle(ask({ method: "OPTIONS", origin: "https://example.com" }))).headers.get("access-control-allow-origin"), null);
});

test("one visitor's allowance ends without ending anyone else's", async () => {
  const { model } = site({ visitorBudget: 50 });
  assert.equal((await model.handle(ask())).status, 200);
  const refused = await model.handle(ask());
  assert.equal(refused.status, 429);
  assert.match(refused.headers.get("content-type"), /^text\/plain/);
  assert.equal(refused.headers.get("access-control-allow-origin"), HOME);
  assert.equal(await refused.text(), WORDS.visitor);
  assert.equal((await model.handle(ask({ address: "203.0.113.8" }))).status, 200);
});

test("fifty calls at once cannot pass the day's budget", async () => {
  const { model, calls } = site({ dailyBudget: 200 });
  const answers = await Promise.all(Array.from({ length: 50 }, (_, index) => model.handle(ask({ address: `203.0.113.${index}` }))));
  const reserved = model.meter.spent.get(Array.from(model.meter.spent.keys()).find(key => key.startsWith("site:")));
  assert.ok(reserved <= 200, `${reserved} reserved`);
  assert.equal(calls.length, answers.filter(answer => answer.status === 200).length);
  assert.ok(calls.length > 0 && calls.length < 50);
  assert.equal(await answers.find(answer => answer.status === 429).text(), WORDS.site);
});

test("unused budget comes back after an answer, and after a model that never answered", async () => {
  const spent = model => Math.max(...model.meter.spent.values());
  const { model } = site();
  const answer = await model.handle(ask());
  const before = spent(model);
  await answer.text();
  assert.ok(spent(model) < before);
  const waits = [];
  const { model: broken } = site({ run: async () => { throw new Error("down"); }, later: work => waits.push(work) });
  const refused = await broken.handle(ask());
  await Promise.all(waits);
  assert.equal(refused.status, 503);
  assert.equal(await refused.text(), WORDS.down);
  assert.equal(spent(broken), 0);
});

test("a broken stream keeps its whole reservation, since nobody knows what it cost", async () => {
  const { model } = site({ run: async () => streamOf(words("Hel"), { error: { message: "stopped" } }) });
  const answer = await model.handle(ask());
  const before = Math.max(...model.meter.spent.values());
  await assert.rejects(answer.text());
  assert.equal(Math.max(...model.meter.spent.values()), before);
});

test("without a model or a spending count it says it is off", async () => {
  for (const missing of [{ run: null }, { meter: null }, { model: "@cf/unknown/price" }]) {
    const answer = await site(missing).model.handle(ask());
    assert.equal(answer.status, 503);
    assert.equal(await answer.text(), WORDS.off);
  }
  const failing = { saltFor: async () => { throw new Error("no table"); } };
  const { model, calls } = site({ meter: failing });
  assert.equal((await model.handle(ask())).status, 503);
  assert.equal(calls.length, 0);
});

test("a model's private reasoning is left out, and both tool-call forms are understood", async () => {
  const tools = [{ type: "function", function: { name: "website_get_case_board", parameters: { type: "object", properties: {} } } }];
  const { model } = site({ run: async () => streamOf(
    { choices: [{ index: 0, delta: { reasoning_content: "secret thoughts" } }] },
    { choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: "a", type: "function", function: { name: "website_get_case_board", arguments: "{}" } }] }, finish_reason: "tool_calls" }] },
  ) });
  const text = await (await model.handle(ask({ body: { tools } }))).text();
  assert.ok(!text.includes("secret thoughts"));
  assert.ok(text.includes('"finish_reason":"tool_calls"'));
  const { model: older } = site({ run: async () => streamOf({ response: "", tool_calls: [{ name: "website_get_case_board", arguments: { a: 1 } }] }) });
  assert.match(await (await older.handle(ask({ body: { tools } }))).text(), /"arguments":"\{\\"a\\":1\}"/);
});

/** D1's own calls over a real SQLite database, so the SQL itself is tested. */
function d1() {
  const database = new DatabaseSync(":memory:");
  database.exec(D1Meter.SCHEMA);
  const prepare = sql => ({ bind: (...values) => ({ first: async () => database.prepare(sql).get(...values) ?? null, run: () => database.prepare(sql).run(...values) }) });
  return { database, prepare, batch: async statements => statements.map(statement => statement.run()) };
}

test("the D1 count holds the same limits, and yesterday's marks are deleted", async () => {
  const store = d1();
  let now = new Date("2026-12-29T23:00:00Z");
  const { model, calls } = site({ meter: new D1Meter(store), dailyBudget: 100, now: () => now });
  const statuses = [];
  for (let index = 0; index < 8; index += 1) {
    statuses.push((await model.handle(ask({ address: `2001:db8:0:${index}::1` }))).status);
  }
  assert.ok(statuses.includes(200) && statuses.at(-1) === 429);
  const total = store.database.prepare("SELECT n FROM spend WHERE k = 'site:2026-12-29'").get().n;
  assert.ok(total <= 100 && total > 0);
  // A visitor refused by the site's limit does not lose their own allowance.
  const visitors = store.database.prepare("SELECT SUM(n) AS n FROM spend WHERE k LIKE 'visitor:%'").get().n;
  assert.equal(visitors, total);
  assert.ok(!JSON.stringify(store.database.prepare("SELECT * FROM spend").all()).includes("2001:db8"));
  now = new Date("2026-12-30T00:01:00Z");
  assert.equal((await model.handle(ask())).status, 200);
  assert.equal(store.database.prepare("SELECT COUNT(*) AS n FROM spend WHERE day = '2026-12-29'").get().n, 0);
  assert.equal(store.database.prepare("SELECT COUNT(*) AS n FROM salts").get().n, 1);
  assert.equal(calls.length, statuses.filter(status => status === 200).length + 1);
});
