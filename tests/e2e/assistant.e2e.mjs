// The assistant in a real browser, driven by a scripted model in place of a real one.
// It reads the board through a page action, then asks the records office's own assistant,
// which runs its own network and its own page action on its own origin. Then it asks that
// assistant to correct the register, which opens the office's own window for the visitor
// to confirm. The test proves what the unit tests cannot: the agent-to-agent path works
// end to end for a read and for a change, and no model request ever contains the case
// reference or a correction notice.
//
//   node scripts/serve.mjs &        (after npm run build)
//   node tests/e2e/assistant.e2e.mjs [--headed]
// Against the live sites: DESK_ORIGIN=https://alive-on-paper.pages.dev
//   RECORDS_ORIGIN=https://calderbrook-records.pages.dev node tests/e2e/assistant.e2e.mjs
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { chromium } from "playwright-core";

const DESK = process.env.DESK_ORIGIN || "http://127.0.0.1:8080";
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome-stable";
const RECORDS = process.env.RECORDS_ORIGIN || "http://localhost:8091";
const PARTNER_TOOL = "calderbrook_records";

/** Every request the page sent to the model, as the text that left the browser. */
const sent = [];

/** One streamed answer in the form the runtime reads: a tool call, or words. */
function streamOf(answer) {
  const delta = answer.tool
    ? { tool_calls: [{ index: 0, id: `call_${sent.length}`, type: "function", function: { name: answer.tool, arguments: JSON.stringify(answer.args || {}) } }] }
    : { content: answer.words };
  const chunk = (piece, finish) => `data: ${JSON.stringify({ choices: [{ index: 0, delta: piece, finish_reason: finish }] })}\n\n`;
  return `${chunk(delta, null)}${chunk({}, answer.tool ? "tool_calls" : "stop")}data: [DONE]\n\n`;
}

/** Fill a tool's required text fields, so the call is valid whatever the partner names them. */
function argsFor(tool, words) {
  const schema = tool.function.parameters || {};
  const names = schema.required?.length ? schema.required : Object.keys(schema.properties || {}).slice(0, 1);
  return Object.fromEntries(names.map(name => [name, words]));
}

/** The script: what a model would decide, written as plain rules. */
function decide(body) {
  const tools = body.tools || [];
  const named = pattern => tools.find(tool => pattern.test(tool.function.name));
  const last = body.messages.at(-1);
  if (last.role === "tool") {
    return { words: `FINAL: ${String(last.content).slice(0, 4000)}` };
  }
  const asked = typeof last.content === "string" ? last.content : JSON.stringify(last.content);
  const partner = named(new RegExp(`^${PARTNER_TOOL}$`));
  const ownRecord = named(/get_record_status$/);
  if (ownRecord && !partner) {
    // This is the records office's own assistant. Asked to correct, it opens its own
    // office's window. Asked anything else, it reads its own record.
    const correct = named(/correct_register_entry$/);
    return { tool: (/correct/i.test(asked) && correct ? correct : ownRecord).function.name };
  }
  if (partner && /records office/i.test(asked)) {
    return { tool: partner.function.name, args: argsFor(partner, asked) };
  }
  const board = named(/check_records$/);
  if (board) {
    return { tool: board.function.name };
  }
  return { words: "FINAL: nothing to do" };
}

const model = createServer((request, response) => {
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-private-network": "true" };
  if (request.method === "OPTIONS") {
    response.writeHead(204, cors).end();
    return;
  }
  if (request.method !== "POST") {
    response.writeHead(200, { ...cors, "content-type": "application/json" }).end(JSON.stringify({ data: [{ id: "scripted" }] }));
    return;
  }
  let text = "";
  request.on("data", piece => { text += piece; });
  request.on("end", () => {
    const body = JSON.parse(text);
    const answer = decide(body);
    sent.push({ text, tools: (body.tools || []).map(tool => tool.function.name), answer });
    response.writeHead(200, { ...cors, "content-type": "text/event-stream" }).end(streamOf(answer));
  });
});
await new Promise(resolve => model.listen(0, "127.0.0.1", resolve));
const router = `http://127.0.0.1:${model.address().port}/v1`;

const browser = await chromium.launch({ executablePath: CHROME, headless: !process.argv.includes("--headed") });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
// A live https page may call a model on this computer only with the visitor's permission.
await context.grantPermissions(["local-network-access"]).catch(() => {});
const page = await context.newPage();

// When an organisation's assistant opens its own window, the visitor completes it there.
const windows = [];
context.on("page", async popup => {
  windows.push(popup.url());
  await popup.waitForLoadState("domcontentloaded");
  const sample = popup.getByRole("button", { name: /sample person/i });
  await sample.waitFor({ timeout: 15000 });
  await sample.click();
  await popup.locator('button[type="submit"]').click();
});

/** Send one message and wait for the final answer, pressing "allow" on anything the page asks. */
async function ask(words) {
  const before = sent.length;
  await page.waitForSelector("#ns-input", { state: "attached", timeout: 20000 });
  await page.evaluate(text => {
    const input = document.querySelector("#ns-input");
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector("#ns-send").click();
  }, words);
  const deadline = Date.now() + 60000;
  for (;;) {
    for (const allow of [page.locator(".ns-consent-actions button:not(.ghost)").last(), page.locator("body > dialog[open] button").first()]) {
      if (await allow.isVisible().catch(() => false)) {
        await allow.click();
      }
    }
    const done = sent.length > before && sent.at(-1).answer.words && await page.evaluate(() => !/is working…/.test(document.querySelector(".ns-msgs").innerText));
    if (done) {
      return sent.slice(before);
    }
    assert.ok(Date.now() < deadline, `no answer to "${words}" within a minute. Chat: ${(await page.locator(".ns-msgs").innerText()).slice(-400)}`);
    await page.waitForTimeout(250);
  }
}

try {
  await page.goto(DESK);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator("#open-case").click();
  await page.locator("#allow").click();
  await page.waitForFunction(() => [...document.querySelectorAll("#board [data-site]")].filter(card => card.dataset.status.startsWith("deceased")).length === 5, null, { timeout: 30000 });

  // The private things that must never reach a model. A notice is put in hand the same
  // way the page keeps a real one, so the check covers notices as well as the reference.
  const secrets = await page.evaluate(async () => {
    const { App } = await import("/page.js");
    const desk = App.page.desk;
    const marker = "eyJhbGciOiJFUzI1NiJ9.private-notice-marker.signature";
    desk.notices.bank = { token: marker, expiresAt: Date.now() + 600000 };
    App.page.pushPrivate();
    return { reference: desk.reference, notice: marker };
  });
  assert.match(secrets.reference, /^AOP-/);

  await page.waitForSelector("#ns-key", { state: "attached", timeout: 20000 });
  await page.evaluate(([url]) => {
    const set = (id, value) => {
      const field = document.querySelector(id);
      field.value = value;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
    };
    set("#ns-router", url);
    set("#ns-key", "scripted-model-key");
    set("#ns-model", "scripted");
    document.querySelector("#ns-apply").click();
  }, [router]);
  await page.waitForTimeout(1000);

  // 1. The assistant reads the board through this page's own action.
  const first = await ask("What do my records say right now?");
  assert.ok(first.some(request => /check_records$/.test(request.answer.tool || "")), "the assistant called the page's check_records action");
  assert.match(first.at(-1).answer.words, /recordsThatSayAlive/, "the action's answer came back to the model");

  // 2. The assistant asks the records office's own assistant, which answers from its own page.
  const second = await ask("Ask the records office what it records about my case.");
  assert.ok(second.some(request => request.answer.tool === PARTNER_TOOL), "the assistant called the partner network");
  const partner = second.filter(request => !request.tools.includes(PARTNER_TOOL));
  assert.ok(partner.some(request => /get_record_status$/.test(request.answer.tool || "")), "the records office's assistant ran its own page action");
  const partnerAnswer = partner.find(request => request.answer.words);
  assert.match(partnerAnswer?.answer.words || "", /deceased|death|record/i, "the records office read this case's record, so the case reference reached it privately");

  // 3. The assistant asks the records office's assistant to correct its register. That
  // assistant opens its own office's window, the visitor confirms there, and the record
  // changes at the office. No page from another site made the change.
  const third = await ask("Ask the records office to correct its entry about me.");
  assert.ok(third.some(request => /correct_register_entry$/.test(request.answer.tool || "")), "the records office's assistant started its own correction");
  assert.equal(windows.length, 1, "the records office opened one window of its own");
  assert.ok(windows[0].startsWith(RECORDS), `the window is on the records office's own origin: ${windows[0]}`);
  await page.waitForFunction(() => document.querySelector('#board [data-site="records"]')?.dataset.status === "corrected", null, { timeout: 30000 });

  // 4. Nothing private was in any request to the model.
  for (const [index, request] of sent.entries()) {
    assert.ok(!request.text.includes(secrets.reference), `model request ${index + 1} contains the case reference`);
    assert.ok(!request.text.includes("private-notice-marker"), `model request ${index + 1} contains a notice`);
  }
  console.log(`PASS: ${sent.length} model requests, the partner assistant read and corrected its own record, and none contained the case reference or a notice`);
} finally {
  await browser.close();
  model.close();
}
