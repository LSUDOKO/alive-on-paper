// What a visitor gets with no key and no account, and what an outside agent gets:
//   1. the assistant answers through the model the site pays for, and no request holds a key,
//      the case reference or a notice;
//   2. when the allowance is used up, the chat says so in plain words;
//   3. a browser agent finds the page's actions through WebMCP, and a reset asks the visitor;
//   4. an MCP client reads the rules from another origin;
//   5. India and the United Kingdom have their own order, progress and letters.
// It builds and serves its own copy, so nothing else may use the sites' ports.
//
//   node tests/e2e/open.e2e.mjs [--headed]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { chromium } from "playwright-core";

const sent = [];
let broken = false;
const model = createServer((request, response) => {
  let text = "";
  request.on("data", piece => { text += piece; });
  request.on("end", () => {
    const body = JSON.parse(text);
    sent.push({ body, text, headers: request.headers });
    if (broken) {
      response.writeHead(500).end();
      return;
    }
    const last = body.messages.at(-1);
    const board = (body.tools || []).find(tool => /get_case_board$/.test(tool.function.name));
    const delta = last.role !== "tool" && board
      ? { tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: board.function.name, arguments: "{}" } }] }
      : { content: `ANSWER: ${String(last.content).slice(0, 300)}` };
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(`data: ${JSON.stringify({ choices: [{ index: 0, delta }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`);
  });
});
await new Promise(resolve => model.listen(0, "127.0.0.1", resolve));
process.env.SITE_MODEL_URL = `http://127.0.0.1:${model.address().port}/v1`;
execFileSync(process.execPath, ["scripts/build.mjs", "--target", "local"], { stdio: "ignore" });
const { startSites } = await import("../../scripts/serve.mjs");
const sites = await startSites({ quiet: true });
const DESK = "http://127.0.0.1:8080";

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome-stable", headless: !process.argv.includes("--headed") });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", locale: "en-IN" });
// A stand-in for a browser that has WebMCP: it keeps the tools a page offers.
await context.addInitScript(() => {
  globalThis.offered = {};
  Object.defineProperty(document, "modelContext", { value: { registerTool: async tool => { globalThis.offered[tool.name] = tool; } } });
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", error => errors.push(error.message));

async function ask(words) {
  await page.evaluate(text => {
    const input = document.querySelector("#ns-input");
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector("#ns-send").click();
  }, words);
}

try {
  // 5. The browser is set to India, so India comes first.
  await page.goto(DESK);
  await page.waitForSelector("#real-list .real-item");
  assert.equal(await page.locator('#real-countries input[value="IN"]').isChecked(), true);
  assert.equal(await page.locator("#real-list .real-item").count(), 3);
  assert.match(await page.locator("#letter-text").innerText(), /Registrar of Births and Deaths/);
  await page.locator('#real-countries input[value="GB"]').check();
  assert.equal(await page.locator("#real-list .real-item").count(), 2);
  assert.match(await page.locator("#letter-text").innerText(), /General Register Office/);
  if (process.env.SHOTS) {
    await page.locator("#real").screenshot({ path: `${process.env.SHOTS}/real-gb.png` });
  }

  // 1. No key, no settings: the assistant answers.
  await page.locator("#open-case").click();
  await page.locator("#allow").click();
  await page.waitForFunction(() => document.querySelectorAll('#board [data-site][data-status^="deceased"]').length === 5, null, { timeout: 30000 });
  await page.waitForFunction(() => /you need no key/.test(document.querySelector("#assistant-status").textContent), null, { timeout: 20000 });
  await ask("What do my records say right now?");
  await page.waitForFunction(() => /ANSWER:/.test(document.querySelector(".ns-msgs").innerText), null, { timeout: 30000 });
  assert.ok(sent.length >= 2);
  const reference = await page.evaluate(async () => (await import("/page.js")).App.page.desk.reference);
  assert.match(reference, /^AOP-/);
  for (const request of sent) {
    assert.equal(request.headers.authorization, undefined);
    assert.ok(!request.text.includes(reference), "the case reference reached the model");
    assert.equal(request.body.max_tokens, 1600);
  }
  if (process.env.CAPTURE) {
    await writeFile(process.env.CAPTURE, JSON.stringify(sent.map(request => request.body)));
  }

  // 2. The model stops answering: the visitor reads why, in plain words.
  broken = true;
  await ask("And now?");
  await page.waitForFunction(() => /free model did not answer/.test(document.querySelector(".ns-msgs").innerText), null, { timeout: 30000 });
  if (process.env.SHOTS) {
    await page.locator("#assistant").screenshot({ path: `${process.env.SHOTS}/assistant.png` });
  }

  // 3. WebMCP: the same seven actions, no private context, and a no means no.
  const tools = await page.evaluate(() => Object.keys(globalThis.offered));
  assert.equal(tools.length, 7, tools.join());
  const board = await page.evaluate(() => globalThis.offered.check_records.execute({}));
  assert.equal(board.caseOpen, true);
  assert.ok(!JSON.stringify(board).includes(reference) && !("sly_data" in board));
  const rule = await page.evaluate(() => globalThis.offered.get_real_rules.execute({ organisation: "in-uidai" }));
  assert.match(JSON.stringify(rule), /face, iris and fingers/);
  for (const [button, open] of [["last", true], ["first", false]]) {
    const reset = page.evaluate(() => globalThis.offered.reset_case.execute({}));
    const dialog = page.locator("body > dialog[open]");
    await dialog.waitFor();
    if (open) {
      await page.keyboard.press("Escape");
    } else {
      await dialog.locator("button")[button]().click();
    }
    const result = await reset;
    const left = await page.evaluate(async () => (await import("/page.js")).App.page.desk.reference);
    assert.equal(Boolean(left), open, `after ${open ? "no" : "yes"}: ${JSON.stringify(result)}`);
  }

  // 4. MCP from another origin's page.
  const other = await context.newPage();
  await other.goto("http://localhost:8092");
  const answer = await other.evaluate(async url => (await fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_organisations", arguments: { country: "IN" } } }) })).json(), `${DESK}/api/mcp`);
  assert.equal(answer.result.structuredContent.organisations.length, 3);
  // The bank's own assistant is paid for by the same site.
  await other.waitForFunction(() => /no key|connected/i.test(document.querySelector("#assistant-status").textContent), null, { timeout: 20000 });
  assert.deepEqual(errors, []);
  console.log("open e2e passed: key-free chat, plain refusal, WebMCP, MCP across origins, three countries");
} finally {
  await browser.close();
  await sites.stop();
  model.close();
}
process.exit(0);
