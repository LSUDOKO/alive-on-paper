// The assistant in a real browser, driven by a scripted model in place of a real one.
// It reads the board through a page action, then asks the records office's own assistant,
// which runs its own network and its own page action on its own origin. Then it asks that
// assistant to correct the register and to issue the notices, and asks the bank's
// assistant to accept its notice. Each change opens that organisation's own window for
// the visitor to confirm. The test proves what the unit tests cannot: the whole
// agent-to-agent path works, signed notices travel between sites as private context, and
// no model request ever contains the case reference or a notice.
//
//   node scripts/serve.mjs &        (after npm run build)
//   node tests/e2e/assistant.e2e.mjs [--headed]
// Against the live sites: DESK_ORIGIN=https://alive-on-paper.pages.dev
//   RECORDS_ORIGIN=https://calderbrook-records.pages.dev BANK_ORIGIN=https://harrowgate-bank.pages.dev
//   node tests/e2e/assistant.e2e.mjs
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { chromium } from "playwright-core";

const DESK = process.env.DESK_ORIGIN || "http://127.0.0.1:8080";
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome-stable";
const RECORDS = process.env.RECORDS_ORIGIN || "http://localhost:8091";
const BANK = process.env.BANK_ORIGIN || "http://localhost:8092";
const PARTNER_TOOL = "calderbrook_records";
const BANK_TOOL = "harrowgate_savings";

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

/** Fill a tool's required fields from its own schema, as a model would. */
function argsFor(tool, words) {
  const schema = tool.function.parameters || {};
  const fill = property => {
    if (property.type === "array") {
      return property.items?.enum || [];
    }
    if (property.enum) {
      return property.enum[0];
    }
    return property.type === "boolean" ? true : words;
  };
  return Object.fromEntries((schema.required || []).map(name => [name, fill(schema.properties?.[name] || {})]));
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
  const board = named(/check_records$/);
  const ownRecord = named(/get_record_status$/);
  if (ownRecord && !board) {
    // This is an organisation's own assistant. It picks its own page action from what it
    // was asked: accept a notice, issue notices, correct its entry, or read its record.
    const wanted = /accept|present/i.test(asked) ? /present_correction_notice$/ : /issue/i.test(asked) ? /issue_correction_notices$/ : /correct/i.test(asked) ? /correct_register_entry$/ : null;
    const chosen = (wanted && named(wanted)) || ownRecord;
    return { tool: chosen.function.name, args: argsFor(chosen, asked) };
  }
  const partner = named(/\bbank\b/i.test(asked) ? new RegExp(`^${BANK_TOOL}$`) : /records office/i.test(asked) ? new RegExp(`^${PARTNER_TOOL}$`) : /^$/);
  if (partner) {
    return { tool: partner.function.name, args: argsFor(partner, asked) };
  }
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
  const boxes = popup.locator('input[type="checkbox"]');
  for (let index = 0; index < await boxes.count(); index += 1) {
    await boxes.nth(index).check();
  }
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

  // A notice signed after a press on the page's own button reaches the chat's private context
  // at once, and one that was already used never comes back.
  const reach = await page.evaluate(async () => {
    const { App } = await import("/page.js");
    for (let i = 0; i < 80 && !App.page.engine?.slyData; i += 1) {
      await new Promise(resolve => { setTimeout(resolve, 250); });
    }
    const { desk, engine } = App.page;
    desk.keepNotices({ notice_health: "a.page.notice" }, Date.now() + 600000);
    const held = engine.slyData.notice_health;
    desk.spent.health = "a.page.notice";
    delete desk.notices.health;
    const again = desk.keepNotices({ notice_health: "a.page.notice" });
    delete desk.spent.health;
    delete engine.slyData.notice_health;
    return { held, again };
  });
  assert.deepEqual(reach, { held: "a.page.notice", again: 0 });

  // 1. The assistant reads the board through this page's own action.
  const first = await ask("What do my records say right now?");
  assert.ok(first.some(request => /check_records$/.test(request.answer.tool || "")), "the assistant called the page's check_records action");
  assert.match(first.at(-1).answer.words, /recordsThatSayAlive/, "the action's answer came back to the model");

  // 2. The assistant asks the records office's own assistant, which answers from its own page.
  const second = await ask("Ask the records office what it records about my case.");
  assert.ok(second.some(request => request.answer.tool === PARTNER_TOOL), "the assistant called the partner network");
  const partner = second.filter(request => !request.tools.includes(PARTNER_TOOL));
  assert.ok(partner.length, "the records office's assistant got its own model requests");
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

  // 4. The assistant asks the records office's assistant for the notices. They come back
  // to this page as private context, one for each organisation that holds a copy.
  const marker = secrets.notice;
  const fourth = await ask("Ask the records office to issue my correction notices.");
  if (process.env.DEBUG_SCRIPT) console.log(JSON.stringify(fourth.map(request => [request.tools.length, request.answer.tool || request.answer.words.slice(0, 500)])));
  assert.equal(windows.length, 2, "the records office opened its window again to issue the notices");
  await page.waitForFunction(async fake => {
    const { App } = await import("/page.js");
    const held = App.page.desk.notices.bank;
    return Boolean(held && held.token !== fake);
  }, marker, { timeout: 30000 });
  const tokens = await page.evaluate(async () => Object.values((await import("/page.js")).App.page.desk.notices).map(notice => notice.token));
  assert.ok(tokens.length >= 4, `a notice for each holder: ${tokens.length}`);

  // 5. The assistant asks the bank's assistant to accept its notice. The bank opens its own
  // window, checks the notice and the visitor's identity there, and starts its review.
  await ask("Ask the bank to accept my correction notice.");
  assert.equal(windows.length, 3, "the bank opened one window of its own");
  assert.ok(windows[2].startsWith(BANK), `the window is on the bank's own origin: ${windows[2]}`);
  await page.waitForFunction(() => ["under_review", "alive"].includes(document.querySelector('#board [data-site="bank"]')?.dataset.status), null, { timeout: 30000 });

  // 6. A no stops the page reading by itself. While the bank reviews, the page looks again
  // every few seconds. The visitor is asked whether to forget the case and says no: from
  // then on the page contacts no organisation until someone asks it to.
  const partnerReads = [];
  page.on("request", request => {
    const to = new URL(request.url()).origin;
    if (to !== new URL(DESK).origin && !request.url().startsWith(router)) {
      partnerReads.push(to);
    }
  });
  await page.waitForTimeout(6000);
  assert.ok(partnerReads.length > 0, "before the no, the page was looking again by itself");
  const answered = page.evaluate(async () => {
    const { AssistantMount } = await import("/site.js");
    return AssistantMount.review([{ action: "reset_case", origin: location.origin, effect: "irreversible", arguments: {} }]);
  });
  await page.locator(".assistant-decline").click();
  assert.equal(await answered, false, "the visitor kept the case");
  await page.waitForTimeout(500);
  partnerReads.length = 0;
  await page.waitForTimeout(9000);
  assert.deepEqual(partnerReads, [], "after the no, the page read nothing by itself");

  // 7. Just after a no, the Allow button waits for the assistant too. A new case, no
  // permission yet, and the visitor has just refused something: pressing Allow reads
  // nothing at once, and reads everything a few seconds later when no turn has started.
  await page.evaluate(async () => {
    const { App } = await import("/page.js");
    await App.page.desk.reset();
    App.page.desk.open();
    App.page.desk.consent = false;
    App.page.desk.refusedAt = Date.now();
    App.page.ui.render();
  });
  partnerReads.length = 0;
  await page.locator("#allow").click();
  await page.waitForTimeout(3000);
  assert.deepEqual(partnerReads, [], "right after a no, Allow waits before it reads");
  for (let waited = 0; waited < 12000 && new Set(partnerReads).size < 5; waited += 500) {
    await page.waitForTimeout(500);
  }
  assert.ok(new Set(partnerReads).size >= 5, "with no turn started, the reads go ahead");

  // 8. Nothing private was in any request to the model: not the case reference, not the
  // stand-in notice, and not one of the real signed notices.
  for (const [index, request] of sent.entries()) {
    for (const token of tokens) {
      assert.ok(!request.text.includes(token), `model request ${index + 1} contains a signed notice`);
      assert.ok(!request.text.includes(token.split(".")[2]), `model request ${index + 1} contains a notice's signature`);
    }
  }
  for (const [index, request] of sent.entries()) {
    assert.ok(!request.text.includes(secrets.reference), `model request ${index + 1} contains the case reference`);
    assert.ok(!request.text.includes("private-notice-marker"), `model request ${index + 1} contains a notice`);
  }
  console.log(`PASS: ${sent.length} model requests. The records office corrected its entry and issued the notices, the bank accepted its notice, each through its own assistant and its own window, and no request contained the case reference or a notice`);
} finally {
  await browser.close();
  model.close();
}
