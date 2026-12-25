// Records the live sites in a real Chrome window: address bar, tabs and pop-up windows included.
// The window runs on its own X server and ffmpeg films that screen. The real pointer is left out
// and every movement and click is written to the clip's .json, so the film can draw its own cursor
// at the same places. Nothing on the pages is staged except the model in "assistant", see model().
//
//   Xvfb :77 -screen 0 2880x1620x24 -nolisten tcp &
//   node video/record.mjs <take> [<take> …]        takes are the functions in TAKES
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

const OUT = path.join(import.meta.dirname, "out/footage");
const DISPLAY = process.env.REC_DISPLAY || ":77";
const site = name => `https://${name}.pages.dev`;
const DESK = site("alive-on-paper");
const PARTNERS = { records: "calderbrook-records", bank: "harrowgate-bank", health: "mellifera-health", credit: "trianon-credit", pension: "windrose-pension" };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** One filmed browser session. Times in the log are seconds from the first filmed frame. */
class Take {
  constructor(name) { this.name = name; this.log = { hand: [], clicks: [], marks: {}, rects: {} }; this.at = [720, 520]; }

  async open(url) {
    this.profile = mkdtempSync(path.join(tmpdir(), "aop-rec-"));
    mkdirSync(path.join(this.profile, "Default")); writeFileSync(path.join(this.profile, "Default/Preferences"), '{"credentials_enable_service":false,"profile":{"password_manager_enabled":false}}');
    this.context = await chromium.launchPersistentContext(this.profile, {
      executablePath: "/usr/bin/google-chrome-stable", headless: false, viewport: null,
      env: { ...process.env, DISPLAY, WAYLAND_DISPLAY: "" },
      args: ["--ozone-platform=x11", "--force-device-scale-factor=2", "--no-first-run", "--hide-crash-restore-bubble", "--hide-scrollbars", `--disk-cache-dir=${path.join(OUT, "../browser-cache")}`],
      ignoreDefaultArgs: ["--enable-automation", "--no-sandbox"],
    });
    await this.context.grantPermissions(["local-network-access"]).catch(() => {});
    // The virtual screen shows Chrome's tooltips as black boxes, so there are none while filming.
    await this.context.addInitScript(() => addEventListener("mouseover", event => { for (let node = event.target; node?.removeAttribute; node = node.parentNode) { node.removeAttribute("title"); } }, true));
    this.page = this.context.pages()[0];
    await this.bounds(this.page, { left: 0, top: 0, width: 1440, height: 810 });
    await this.go(url);
  }

  async bounds(page, bounds) {
    const cdp = await this.context.newCDPSession(page), { windowId } = await cdp.send("Browser.getWindowForTarget");
    await cdp.send("Browser.setWindowBounds", { windowId, bounds });
  }

  async go(url, page = this.page) {
    await page.goto(url, { waitUntil: "load", timeout: 120000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.click(4, 400);
    await sleep(2500);
  }

  async film() {
    // Frequent key frames, because the film steps through the recording frame by frame.
    // The first line ffmpeg prints about its input names the wall clock of frame 0.
    this.ffmpeg = spawn("ffmpeg", ["-hide_banner", "-y", "-vaapi_device", "/dev/dri/renderD128", "-f", "x11grab", "-draw_mouse", "0", "-video_size", "2880x1620", "-framerate", "30", "-i", DISPLAY, "-vf", "format=bgr0,hwupload,scale_vaapi=format=nv12:out_color_matrix=bt709:out_range=tv", "-c:v", "h264_vaapi", "-qp", "18", "-g", "6", "-bf", "0", path.join(OUT, `${this.name}.mp4`)], { stdio: ["pipe", "ignore", "pipe"] });
    process.on("exit", () => this.ffmpeg.kill("SIGKILL"));           // a crash must not leave the recorder running
    let text = "";
    this.zero = await new Promise((resolve, reject) => {
      this.ffmpeg.stderr.on("data", piece => { text += piece; const found = /start: (\d+\.\d+)/.exec(text); if (found) { resolve(Number(found[1])); } });
      this.ffmpeg.on("exit", () => reject(new Error(text.slice(-600))));
    });
    this.log.hand.push([0, ...this.at]);
    await sleep(500);
  }

  now() { return Math.round((Date.now() / 1000 - this.zero) * 1000) / 1000; }
  mark(name) { this.log.marks[name] = this.now(); console.log(`  ${this.now().toFixed(2)} ${name}`); }

  /** Where an element is on the filmed screen, in CSS pixels. */
  async rect(target, page = this.page) {
    let box = null;
    for (let i = 0; !box && i < 40; i += 1) { box = await target.boundingBox({ timeout: 20000 }).catch(() => null); if (!box) { await sleep(250); } }
    const [x, y] = await page.evaluate(() => [screenX + (outerWidth - innerWidth) / 2, screenY + outerHeight - innerHeight]);
    return [box.x + x, box.y + y, box.width, box.height].map(Math.round);
  }
  async note(name, target, page = this.page) { this.log.rects[name] = await this.rect(target, page); }

  /** Glide to an element; the film draws the same glide from the log. */
  async to(target, { page = this.page, seconds = 0.7, dx = 0.5, dy = 0.55 } = {}) {
    const settled = async () => { for (let i = 0; i < 40; i += 1) { const box = await target.boundingBox({ timeout: 20000 }).catch(() => null); if (box) { return box; } await sleep(250); } throw new Error(`never appeared: ${target}`); };   // the page redraws its cards
    const seen = await settled(), high = await page.evaluate(() => innerHeight);
    if (seen.y < 80 || seen.y + seen.height > high - 24) { await this.scroll(seen.y + seen.height / 2 - high * 0.6, 0.6, page); await sleep(150); }
    const [x, y, w, h] = await this.rect(target, page);
    const end = [x + w * dx, y + h * dy], start = this.at, box = await settled();
    const from = this.now(), steps = Math.round(seconds * 25);
    this.log.hand.push([from, ...start], [from + seconds, ...end]);
    for (let step = 1; step <= steps; step += 1) {
      const k = step / steps;
      if (step < steps && this.now() > from + seconds * (k + 0.08)) { continue; }   // late: skip to where the hand should be
      const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      await page.mouse.move(box.x + w * dx + (start[0] - end[0]) * (1 - e), box.y + h * dy + (start[1] - end[1]) * (1 - e));
      await sleep(Math.max(0, (from + seconds * k - this.now()) * 1000));
    }
    this.at = end;
  }
  async click(target, options = {}) {
    await this.to(target, options);
    await sleep(options.rest ?? 180);
    this.log.clicks.push(this.now());
    await (options.page || this.page).mouse.down(); await sleep(60); await (options.page || this.page).mouse.up();
    setTimeout(() => (options.page || this.page).mouse.move(3, 400).catch(() => {}), 350); // leave, so no tooltip covers the page; the film draws the pointer
  }
  async type(target, words, { page = this.page, delay = 28 } = {}) { await this.click(target, { page }); await page.keyboard.type(words, { delay }); }
  /** Put a section where the camera wants it, at once: the film covers long scrolls itself. */
  async jump(selector, top = 110, page = this.page) {
    await page.evaluate(([s, t]) => scrollTo({ top: document.querySelector(s).getBoundingClientRect().top + scrollY - t, behavior: "instant" }), [selector, top]);
    await sleep(700);
  }
  async scroll(by, seconds = 1.2, page = this.page) {
    await page.evaluate(([d, s]) => new Promise(done => { const y = scrollY, t0 = performance.now(); const f = t => { const k = Math.min(1, (t - t0) / 1000 / s); scrollTo({ top: y + d * (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2), behavior: "instant" }); k < 1 ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); }), [by, seconds]);
  }

  async close() {
    if (this.ffmpeg) {
      this.log.length = this.now();
      this.ffmpeg.removeAllListeners("exit");
      const gone = new Promise(resolve => this.ffmpeg.on("exit", resolve));
      this.ffmpeg.stdin.write("q"); await gone;
      writeFileSync(path.join(OUT, `${this.name}.json`), JSON.stringify(this.log));
      const logs = readdirSync(OUT).filter(file => file.endsWith(".json")).map(file => [file.slice(0, -5), JSON.parse(readFileSync(path.join(OUT, file), "utf8"))]);
      writeFileSync(path.join(OUT, "takes.js"), `window.TAKES = ${JSON.stringify(Object.fromEntries(logs))};\n`);
    }
    await this.context?.close();
    rmSync(this.profile, { recursive: true, force: true });
  }
}

const status = (t, id, wanted) => t.page.waitForFunction(([s, v]) => v.includes(document.querySelector(`#board [data-site="${s}"]`)?.dataset.status), [id, wanted], { timeout: 150000 });
const idle = t => t.page.waitForFunction(() => !document.getElementById("today-button").disabled, null, { timeout: 150000 });
const dead = () => [...document.querySelectorAll("#board [data-site]")].filter(c => c.dataset.status.startsWith("deceased")).length === 5;
/** All five records read. A site that did not answer in time is asked again, as a visitor would do. */
const five = async t => {
  for (let i = 0; i < 4; i += 1) {
    if (await t.page.waitForFunction(dead, null, { timeout: 60000 }).then(() => true, () => false)) { return; }
    await idle(t); if (await t.page.evaluate(dead)) { return; } await t.click(t.page.locator("#today-button"));
  }
  throw new Error("the five records were never all read");
};

/** An organisation's own window, filled in as a visitor would. */
async function theirWindow(t, press, name, slow = 1) {
  // On a busy machine the pointer alone can take many seconds, so the wait starts after the press.
  let popup; const seen = page => { popup = page; };
  t.context.on("page", seen);
  for (let attempt = 0; !popup && attempt < 3; attempt += 1) { await press(); for (let i = 0; !popup && i < 120; i += 1) { await sleep(250); } }
  t.context.off("page", seen);
  if (!popup) { throw new Error(`the window for ${name} never opened`); }
  await fillWindow(t, popup, name, slow);
}
async function fillWindow(t, popup, name, slow = 1) {
  await popup.waitForLoadState("domcontentloaded");
  await t.bounds(popup, { left: 420, top: 14, width: 600, height: 780 });
  const sample = popup.getByRole("button", { name: /sample person/i });
  await sample.waitFor({ timeout: 60000 });
  t.mark(`${name}.open`);
  await sleep(900 * slow);
  await t.click(sample, { page: popup, seconds: Math.max(0.35, 0.7 * slow) });
  await sleep(500 * slow);
  const boxes = popup.locator('input[type="checkbox"]');
  for (let i = 0; i < await boxes.count(); i += 1) { if (!await boxes.nth(i).isChecked()) { await t.click(boxes.nth(i), { page: popup, seconds: 0.45, dx: 0.5 }); } }
  await sleep(300 * slow);
  const gone = popup.waitForEvent("close", { timeout: 40000 });
  await t.click(popup.locator('button[type="submit"]'), { page: popup, seconds: 0.5 });
  t.mark(`${name}.pressed`);
  const refused = popup.locator('[role="alert"], .error, .outcome').filter({ visible: true }).first();
  await Promise.race([gone.catch(() => {}), refused.waitFor({ timeout: 8000 }).then(async () => {
    if (/not corrected yet/i.test(await refused.innerText())) { t.mark(`${name}.refused`); await t.note(`${name}.refused`, refused, popup); await sleep(2500); await t.click(popup.getByRole("button", { name: /cancel|close/i }).first(), { page: popup }); }
    await gone;
  }).catch(() => gone.catch(() => {}))]);
  t.mark(`${name}.closed`);
}

/**
 * The stand-in model. No real model key is used in this film, so the words of every assistant
 * below are written here, and which tool it calls. Everything else is the live product: the
 * page's own runtime sends these requests, the tools run on the live sites, the consent cards
 * and windows are the sites' own, and the records change in the organisations' databases.
 */
function model() {
  const parse = text => { try { return JSON.parse(text); } catch { return {}; } };
  const decide = body => {
    const tools = (body.tools || []).map(tool => tool.function.name), has = name => tools.find(tool => tool === name || tool.endsWith(name));
    const from = body.messages.findLastIndex(message => message.role === "user"), asked = String(body.messages[from]?.content || "");
    const answers = body.messages.slice(from + 1).filter(message => message.role === "tool").map(message => String(message.content)), step = answers.length;
    const call = (name, args = {}) => ({ tool: has(name), args });
    if (has("letter_reader")) {                                  // the case desk
      if (/dear|estate/i.test(asked)) {
        return step === 0 ? call("letter_reader", { request: asked }) : { words: "The bank believes you have died. The sentence that matters is:\n\n> **We have been told of the death of our customer.**\n\nThe bank did not check with you. It was told by the pension fund. Do not send a death certificate: correct the records office first, then the bank." };
      }
      if (/first/i.test(asked)) {
        return step === 0 ? call("get_case_board") : { words: "All five organisations record you as **deceased**.\n\nStart with **Calderbrook Vital Records Office**. It made the error, so only it can correct it. The other four copied it." };
      }
      if (/next step/i.test(asked)) {
        return [() => call("get_case_board"), () => call("calderbrook_records", { request: "Correct the visitor's register entry." }), () => call("check_records"), () => ({ words: "Done. **Calderbrook Vital Records Office** corrected its register entry. It now records you as living.\n\nNext, it can sign a correction notice for each organisation that copied the error." })][Math.min(step, 3)]();
      }
      if (/notices/i.test(asked)) {
        return [() => call("calderbrook_records", { request: "Issue correction notices for bank, health, credit and pension." }), () => ({ words: "You now hold four signed notices, one for each organisation. Each works once, for 15 minutes." })][Math.min(step, 1)]();
      }
      if (/pension/i.test(asked)) {
        return [() => call("get_case_board"), () => call("windrose_pension", { request: "Accept the visitor's correction notice." }), () => { if (!/refused/i.test(answers[1])) { throw new Error(`the pension fund did not refuse: ${answers[1].slice(0, 200)}`); } return ({ words: "**Windrose Pension Fund refused, for now.** Your record at Harrowgate Savings is not corrected yet.\n\nThe pension is paid into that account. Correct the bank first, then come back with a new notice." }); }][Math.min(step, 2)]();
      }
      return { words: "Ask me about your case." };
    }
    if (has("refusal_explainer")) {                              // an organisation's own assistant
      if (step === 0) { return /correct the/i.test(asked) ? call("correct_register_entry") : /issue/i.test(asked) ? call("issue_correction_notices", { audiences: ["bank", "health", "credit", "pension"] }) : /accept/i.test(asked) ? call("present_correction_notice") : call("get_record_status"); }
      console.log("    result:", answers[0].slice(0, 400));
      return { words: /not corrected yet/i.test(answers[0]) ? "We refused the notice. Your record at Harrowgate Savings is not corrected yet. Correct Harrowgate Savings first, then come back with a new notice." : `Done. ${parse(answers[0]).result?.summary || ""}` };
    }
    return { words: "- From: Harrowgate Savings\n- What it says happened: the bank was told that its customer died.\n- The sentence that matters: \"We have been told of the death of our customer.\"\n- What it asks for, and by when: a death certificate, within 30 days." };
  };
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-private-network": "true" };
  const server = createServer(async (request, response) => {
    if (request.method === "OPTIONS") { response.writeHead(204, cors).end(); return; }
    if (request.method !== "POST") { response.writeHead(200, { ...cors, "content-type": "application/json" }).end(JSON.stringify({ data: [{ id: "scripted-model" }] })); return; }
    let text = ""; for await (const piece of request) { text += piece; }
    const answer = decide(JSON.parse(text));
    console.log("    model:", answer.tool || answer.words.slice(0, 70));
    const chunk = (delta, finish = null) => response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
    response.writeHead(200, { ...cors, "content-type": "text/event-stream" });
    await sleep(350);
    if (answer.tool) { chunk({ tool_calls: [{ index: 0, id: `call_${Date.now()}`, type: "function", function: { name: answer.tool, arguments: JSON.stringify(answer.args) } }] }); }
    else { for (const piece of answer.words.match(/\S+\s*/g)) { chunk({ content: piece }); await sleep(28); } }
    chunk({}, answer.tool ? "tool_calls" : "stop"); response.end("data: [DONE]\n\n");
  });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${server.address().port}/v1`, stop: () => { server.close(); server.closeAllConnections(); } })));
}

const board = (t, id) => t.page.locator(`#board [data-site="${id}"]`);
async function openCase(t, slow = 1) {
  const allow = t.page.locator("#allow");
  for (let i = 0; i < 4 && !await allow.isVisible(); i += 1) {       // a press before the page's code has loaded does nothing
    await t.click(t.page.locator("#open-case")); await allow.waitFor({ timeout: 12000 }).catch(() => {});
  }
  await sleep(700 * slow);
  await t.click(t.page.locator("#allow")); t.mark("allowed"); await five(t); t.mark("five"); await idle(t);
}
/** One step of the plan, whichever it is. */
async function follow(t, slow = 1) {
  await idle(t);
  const [action, title] = await t.page.evaluate(() => [document.querySelector("#today").dataset.action, document.querySelector("#today-title").innerText]);
  if (action === "watch") { return false; }
  if (action === "visit" || action === "notices" || action === "present") {
    t.mark(`step ${title}`);
    const name = action === "present" ? Object.entries({ bank: "Harrowgate", health: "Mellifera", credit: "Trianon", pension: "Windrose" }).find(([, words]) => title.includes(words))?.[0] || "other" : action;
    await theirWindow(t, () => t.click(t.page.locator("#today-button")), name, slow);
    await sleep(900 * slow);
  } else { await sleep(1000); }
  return true;
}
async function connectModel(t, url) {
  await t.page.waitForSelector("#ns-key", { state: "attached", timeout: 20000 });
  await t.page.evaluate(router => {
    const set = (id, value) => { const field = document.querySelector(id); field.value = value; field.dispatchEvent(new Event("input", { bubbles: true })); field.dispatchEvent(new Event("change", { bubbles: true })); };
    set("#ns-router", router); set("#ns-key", "scripted-model-key"); set("#ns-model", "scripted-model"); document.querySelector("#ns-apply").click();
  }, url);
  await sleep(1500);
  await t.page.waitForSelector("#ns-input", { timeout: 30000 });
}
/** Ask the assistant, answer its consent card, and complete any window an organisation opens. */
async function ask(t, words, name, { paste = false } = {}) {
  const input = t.page.locator("#ns-input");
  await t.click(input);
  if (paste) { await t.page.evaluate(text => { const field = document.querySelector("#ns-input"); field.value = text; field.dispatchEvent(new Event("input", { bubbles: true })); }, words); } else { await t.page.keyboard.type(words, { delay: 32 }); }
  await sleep(250); await t.click(t.page.locator("#ns-send"), { seconds: 0.4 }); t.mark(`${name}.sent`);
  const windows = []; const seen = popup => windows.push(popup); t.context.on("page", seen);
  const until = Date.now() + 80000; let quiet = 0;
  while (Date.now() < until && quiet < 14) {
    const card = t.page.locator(".ns-consent-actions button:not(.ghost)").last();
    if (await card.isVisible().catch(() => false)) { t.mark(`${name}.consent`); await t.note(`${name}.consent`, t.page.locator(".ns-consent-actions").last().locator("..")); await sleep(1500); await t.click(card, { seconds: 0.6 }); t.mark(`${name}.yes`); await sleep(400); }
    const dialog = t.page.locator("body > dialog[open] button").first();
    if (await dialog.isVisible().catch(() => false)) { t.mark(`${name}.dialog`); await sleep(1100); await t.click(dialog); await sleep(300); }
    if (windows.length) { await fillWindow(t, windows.shift(), name).catch(() => t.mark(`${name}.closed`)); }   // a refused notice closes the window at once
    quiet = await t.page.evaluate(() => /(is working|Running|Contacting|Asking|reviewing)[^\n]*…/i.test(document.querySelector(".ns-msgs").innerText)) || await card.isVisible().catch(() => false) ? 0 : quiet + 1;
    await sleep(250);
  }
  t.context.off("page", seen); t.mark(`${name}.done`);
}

/** A filmed conversation, after `steps` steps of the plan done off camera. */
async function chat(t, steps, talk) {
  const stand = await model();
  try {
    await t.open(DESK); await t.jump("#case", 60); t.zero = Date.now() / 1000;
    await openCase(t, 0.2); await t.jump("#today", 96);
    await connectModel(t, stand.url);                               // this reloads the page, and notices are kept in memory only
    if (steps) { await t.jump("#today", 96); }
    for (let i = 0; i < steps; i += 1) { await follow(t, 0.2); }
    await t.jump("#ns-input", 590); t.log = { hand: [], clicks: [], marks: {}, rects: {} }; t.at = [900, 420]; await t.film();
    await t.note("app", t.page.locator("#agent-app")); await sleep(600);
    await talk();
  } finally { stand.stop(); }
}

const LETTER = "Dear Sir or Madam, to the estate of the late Mr W. Arkwright. We have been told of the death of our customer. The account is frozen. Please send us the death certificate within 30 days. Harrowgate Savings";

const TAKES = {
  /** Opening screen, the problem section. */
  async hero(t) {
    await t.open(DESK); await t.note("wordmark", t.page.locator("#hero-title")); await t.film(); await sleep(6000);
    await t.click(t.page.locator(".hero a, .hero button").filter({ hasText: "Open the sample case" }).first()); t.mark("open"); await sleep(2500);
  },
  /** The whole sample case with the page's own buttons, to the month-later check and the receipt. */
  async case(t) {
    await t.open(DESK); await t.jump("#case", 60); await t.film();
    await openCase(t);
    await t.jump("#board", 96); t.mark("board"); await sleep(2500);
    await t.jump("#trace-title", 130); t.mark("trace"); await sleep(3500);
    await t.jump("#today", 96); t.mark("today"); await sleep(2500);
    for (let i = 0; i < 40 && await follow(t); i += 1) { if (i === 1) { await t.jump("#today", 96); } }
    t.mark("watch");
    await t.jump("#board", 96); t.mark("alive"); await sleep(2500);
    await t.jump("#today", 96); await sleep(400);
    await t.click(t.page.locator("#today-button")); t.mark("advance"); await sleep(2500); await idle(t); t.mark("advanced"); await sleep(1500);
    await t.jump("#board", 96); t.mark("still"); await sleep(2500);
    await t.jump("#receipt-title", 130); t.mark("receipt"); await sleep(2000); await t.scroll(420, 2); await sleep(1500);
  },
  /** The five cards, held until their stamps are drawn: all deceased, then the register corrected. */
  async board(t) {
    await t.open(DESK); await t.jump("#case", 60); await t.film();
    await openCase(t, 0.3); await t.jump("#board", 96); await sleep(5000); t.mark("dead"); await sleep(3500);
    await t.jump("#today", 96); await follow(t, 0.3);
    await t.jump("#board", 96); await sleep(5000); t.mark("fixed"); await sleep(3500);
  },
  /** The credit bureau corrected ahead of the plan, then a month of files. */
  /** The credit bureau corrected too early: the bank's next monthly file, on its own timer, marks him dead again.
   *  Holds are long, because on a busy machine the picture runs many seconds behind the page. */
  async relapse(t) {
    await t.open(DESK); await t.jump("#case", 60); await t.film();
    await openCase(t, 0.4); await t.jump("#today", 96);
    await follow(t, 0.4); await follow(t, 0.4);
    await t.jump("#board", 96); await sleep(14000); t.mark("warning"); await t.note("credit", board(t, "credit")); await sleep(2000);
    const anyway = () => board(t, "credit").getByRole("button", { name: /anyway/i });
    await theirWindow(t, () => t.click(anyway()), "credit", 0.6);
    await status(t, "credit", ["alive"]); await sleep(16000); t.mark("credit alive"); await t.note("credit", board(t, "credit")); await sleep(2500); await idle(t);   // the page draws a new stamp a little later
    await status(t, "credit", ["deceased", "deceased_in_error"]); await sleep(18000); t.mark("dead again"); await t.note("credit", board(t, "credit")); await sleep(3500);
  },
  /** The six attacks, after a case has given the page genuine notices to attack with. */
  async cheat(t) {
    await t.open(DESK); await t.jump("#case", 60);
    t.zero = Date.now() / 1000;
    await openCase(t, 0.2); await t.jump("#today", 96);
    for (let i = 0; i < 40 && await follow(t, 0.2); i += 1) { /* to the end of the plan */ }
    await t.jump("#cheat-grid", 110); t.log = { hand: [], clicks: [], marks: {}, rects: {} }; await t.film();
    const cards = t.page.locator("#cheat-grid .cheat-card");
    for (let i = 0; i < 6; i += 1) {
      await t.click(cards.nth(i).locator("button"), { seconds: 0.5 }); t.mark(`try${i}`);
      await cards.nth(i).locator('.verdict[data-held="true"]').waitFor({ state: "visible", timeout: 20000 });   // "Not run" is not a refusal
      t.mark(`refused${i}`); await t.note(`card${i}`, cards.nth(i)); await sleep(i ? 300 : 1800);
    }
    await sleep(2500);
  },
  /** The assistant on the live site, with the scripted model: what to do first, then the next step. */
  async assistant(t) { await chat(t, 0, async () => {
    await ask(t, "What do my records say, and what should I do first?", "first"); await sleep(1500);
    await ask(t, "Do the next step for me.", "next"); await sleep(1500);
    await t.jump("#board", 96); t.mark("board"); await sleep(2200);
  }); },
  async first(t) { await chat(t, 0, async () => { await ask(t, "What do my records say, and what should I do first?", "first"); await sleep(4000); }); },
  /** A notice handed to the pension fund before the bank is corrected: a real refusal, explained. */
  async partner(t) { await chat(t, 2, async () => { await ask(t, "Ask the pension fund to accept my notice.", "pension"); await sleep(3000); }); },
  async letter(t) { await chat(t, 0, async () => { await ask(t, LETTER, "letter", { paste: true }); await sleep(3000); }); },
  /** The settings: own model, own key. The key typed here is a placeholder. */
  async settings(t) {
    await t.open(DESK); await t.jump("#agent-app", 84); await t.film(); await sleep(1500);
    await t.page.evaluate(() => document.querySelector("#ns-key").closest("details")?.setAttribute("open", ""));
    await t.jump("#ns-key", 420); t.mark("settings"); await t.note("key", t.page.locator("#ns-key"));
    await t.type(t.page.locator("#ns-key"), "your-own-key-stays-in-this-browser", { delay: 45 }); t.mark("typed"); await sleep(1500);
  },
  /** The public files, opened by address. */
  async files(t) {
    await t.open(`${DESK}/alive_on_paper.network.json`); await sleep(3000); await t.film();
    for (const [name, file] of [["network", "alive_on_paper.network.json"], ["manifest", "agent-manifest.json"], ["links", "links.json"], ["runtime", "runtime/index.js"]]) {
      if (name !== "network") { await t.page.goto(`${DESK}/${file}`); await sleep(1800); }
      t.mark(name);
      await sleep(1400); await t.scroll(name === "network" ? 2600 : 900, 3); await sleep(500);
    }
  },
  /** The five partner sites, each in its own tab: page, assistant, manifest and network file. */
  async tour(t) {
    const NETWORK = { records: "calderbrook_records", bank: "harrowgate_savings", health: "mellifera_health", credit: "trianon_credit", pension: "windrose_pension" };
    await t.open(DESK);
    const pages = {};
    for (const [id, name] of Object.entries(PARTNERS)) { pages[id] = await t.context.newPage(); await t.go(site(name), pages[id]); }
    await t.page.bringToFront(); await sleep(800); await t.film(); await sleep(1200);
    for (const [id, name] of Object.entries(PARTNERS)) {
      const page = pages[id];
      await page.bringToFront(); await sleep(2600); t.mark(`${id}.page`); await sleep(1500);
      await t.jump("#agent-app", 70, page); await sleep(1800); t.mark(`${id}.assistant`); await sleep(1300);
      await page.goto(`${site(name)}/agent-manifest.json`); await sleep(2600); t.mark(`${id}.manifest`); await sleep(1300);
      await page.goto(`${site(name)}/${NETWORK[id]}.network.json`); await sleep(2600); t.mark(`${id}.network`); await sleep(1300);
    }
  },
  /** The rules of real offices, the letter, and the dates. */
  async real(t) {
    await t.open(DESK); await t.jump("#real", 40); await t.film(); await sleep(1500);
    await t.jump("#real-list", 120); t.mark("list"); await sleep(1500);
    await t.type(t.page.locator("#letter-name"), "Wendell Arkwright", { delay: 50 }); t.mark("name"); await sleep(900);
    await t.click(t.page.locator("#real-list summary").first(), { dx: 0.3 }); await sleep(900);
    await t.page.evaluate(() => { const box = document.querySelector("#real-list .track"); scrollTo({ top: box.getBoundingClientRect().top + scrollY - 420, behavior: "instant" }); }); await sleep(900);
    const press = words => t.click(t.page.locator("#real-list .track").first().getByRole("button", { name: words }));
    await press("I sent this"); await sleep(1500); await press("They corrected it"); await sleep(700);
    t.mark("dates"); await t.note("dates", t.page.locator("#real-list .track").first()); await sleep(3000);
  },
};

mkdirSync(OUT, { recursive: true });
for (const name of process.argv.slice(2)) {
  console.log(name);
  const take = new Take(name);
  try { await TAKES[name](take); } catch (error) { console.log("  FAILED", error.message.slice(0, 200)); } finally { await take.close(); }
}
