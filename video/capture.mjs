// Photograph the live product for the film. One run drives one whole case, so every
// picture belongs to the same case and the same clock.
//
//   node video/capture.mjs            (from the repo root; needs ffmpeg and Chrome)
//   DESK_ORIGIN=http://127.0.0.1:8080 node video/capture.mjs
//
// Writes video/captures/<name>.webp and video/captures/shots.js, which holds the size of each
// picture and the box of every element the camera or the cursor goes to. The film reads the
// boxes, so a small layout change on the site only needs a new capture and a new render.
import { execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const DESK = process.env.DESK_ORIGIN || "https://alive-on-paper.pages.dev";
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "captures");
const raw = path.join(here, "out", "raw");
const DPR = 3;
const WIDE = { width: 1440, height: 810 };   // five cards in one row
const NEAR = { width: 960, height: 540 };    // text large enough to read when it fills the frame

await mkdir(out, { recursive: true });
await mkdir(raw, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome-stable" });
const context = await browser.newContext({ viewport: WIDE, deviceScaleFactor: DPR, reducedMotion: "reduce" });
const page = await context.newPage();
const shots = {};
const texts = {};

/** Save one part of a page, with the boxes of the named elements inside it. */
async function grab(target, name, area, marks = {}, pad = 24) {
  const box = await target.evaluate(([selector, extra]) => {
    if (!selector) {
      return { x: 0, y: 0, width: innerWidth, height: innerHeight };
    }
    const all = [...document.querySelectorAll(selector)].map(node => node.getBoundingClientRect()).filter(rect => rect.width);
    const x = Math.max(0, Math.min(...all.map(rect => rect.left)) + scrollX - extra);
    const y = Math.max(0, Math.min(...all.map(rect => rect.top)) + scrollY - extra);
    const right = Math.min(document.documentElement.clientWidth, Math.max(...all.map(rect => rect.right)) + scrollX + extra);
    const bottom = Math.max(...all.map(rect => rect.bottom)) + scrollY + extra;
    return { x, y, width: right - x, height: bottom - y };
  }, [area, pad]);
  const found = await target.evaluate(([list, origin]) => Object.fromEntries(Object.entries(list).map(([key, selector]) => {
    const rect = document.querySelector(selector)?.getBoundingClientRect();
    return [key, rect && [rect.left + scrollX - origin.x, rect.top + scrollY - origin.y, rect.width, rect.height].map(Math.round)];
  })), [marks, box]);
  for (const [key, value] of Object.entries(found)) {
    if (!value) { console.warn(`  ${name}: nothing matches ${key} (${marks[key]})`); }
  }
  const png = path.join(raw, `${name}.png`);
  await target.screenshot({ path: png, clip: box, fullPage: Boolean(area), timeout: 180000 });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", png, "-c:v", "libwebp", "-quality", "88", path.join(out, `${name}.webp`)]);
  await rm(png);
  shots[name] = { w: Math.round(box.width), h: Math.round(box.height), marks: found };
  console.log(name, shots[name].w, "x", shots[name].h);
}

async function view(size) {
  await page.setViewportSize(size);
  await page.waitForTimeout(350);
}

const card = id => `#board [data-site="${id}"]`;
const cardMarks = Object.fromEntries(["records", "health", "pension", "bank", "credit"].flatMap(id => [[id, card(id)], [`${id}Stamp`, `${card(id)} .ink`]]));

/** The case as it stands now: all of it wide, and the "today" card near. */
async function caseNow(name) {
  await page.mouse.move(2, 2);
  await view(WIDE);
  await grab(page, `${name}-wide`, "#case-live .case-bar, #today, #board", { today: "#today", button: "#today-button", tally: "#tally", board: "#board", ...cardMarks });
  await view(NEAR);
  await grab(page, `${name}-today`, "#today", { button: "#today-button", title: "#today-title", kicker: "#today .kicker", detail: "#today-detail" });
  await grab(page, `${name}-board`, "#board", cardMarks);
  texts[name] = {
    tally: await page.locator("#tally").innerText(),
    today: await page.locator("#today").innerText(),
    stamps: await page.locator("#board .ink").allInnerTexts(),
  };
  await view(WIDE);
}

const idle = () => page.waitForFunction(() => !document.getElementById("today-button").disabled, null, { timeout: 60000 });
const nextAction = () => page.locator("#today").getAttribute("data-action");
const status = id => page.locator(card(id)).getAttribute("data-status");

/** Complete the window an organisation opens. With a name, photograph it on the way. */
async function theirWindow(press, name) {
  const [popup] = await Promise.all([context.waitForEvent("page"), press()]);
  await popup.waitForLoadState("domcontentloaded");
  const sample = popup.getByRole("button", { name: /sample person/i });
  await sample.waitFor({ timeout: 30000 });
  await popup.waitForTimeout(500);
  const marks = { submit: 'button[type="submit"]', form: "form", title: "h1, h2", first: 'input:not([type="checkbox"])' };
  if (name) {
    console.log(name, "window", popup.viewportSize(), popup.url());
    texts[`${name}-window`] = await popup.locator("body").innerText();
    await grab(popup, `${name}-empty`, "body", marks, 0);
  }
  await sample.click();
  const boxes = popup.locator('input[type="checkbox"]');
  for (let index = 0; index < await boxes.count(); index += 1) {
    await boxes.nth(index).check();
  }
  if (name) {
    await grab(popup, `${name}-filled`, "body", marks, 0);
  }
  await popup.locator('button[type="submit"]').click();
  await popup.waitForEvent("close", { timeout: 40000 });
}

/** Run one attack in the cheat lab and photograph the organisation's own answer. */
async function cheat(title, name) {
  await view(NEAR);
  const cell = page.locator("#cheat-grid > *", { hasText: title }).first();
  await cell.evaluate(node => { document.querySelector("[data-film]")?.removeAttribute("data-film"); node.dataset.film = "1"; });
  await cell.locator("button").first().click();
  await cell.locator(".verdict").waitFor({ state: "visible", timeout: 40000 });
  await page.waitForTimeout(600);
  texts[name] = await cell.innerText();
  await grab(page, name, "[data-film]", { verdict: "[data-film] .verdict", button: "[data-film] button" });
  await view(WIDE);
}

try {
  await page.goto(DESK, { waitUntil: "networkidle" });
  await page.waitForTimeout(3000);   // fonts and layout settle, or the title is caught off centre
  await grab(page, "hero", null, { button: "[data-open-case]", wordmark: "#hero-title" });
  // The bar that stays on top of the page would cover the parts photographed below.
  await page.addStyleTag({ content: "header.nav { visibility: hidden !important }" });
  await page.evaluate(() => { localStorage.clear(); document.querySelectorAll("img").forEach(image => { image.loading = "eager"; }); });
  await page.waitForTimeout(1500);

  // Sections that do not need a case.
  await grab(page, "measured", "#measured .wrap", { bars: "#bars" });
  texts.measured = await page.locator("#measured").innerText();
  await view(NEAR);
  await grab(page, "real-list", "#real-list", Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(n => [`item${n}`, `#real-list > :nth-child(${n})`])));
  texts.real = await page.locator("#real-list").innerText();
  await grab(page, "letter-0", "#real .letter", { name: "#letter-name", address: "#letter-address", text: "#letter-text" });
  const typed = [["#letter-name", "Wendell"], ["#letter-name", "Wendell Arkwright"], ["#letter-address", "14 Tallow Street"], ["#letter-address", "14 Tallow Street, Calderbrook"]];
  for (const [index, [field, value]] of typed.entries()) {
    await page.fill(field, value);
    await page.waitForTimeout(200);
    await grab(page, `letter-${index + 1}`, "#real .letter", { name: "#letter-name", address: "#letter-address", text: "#letter-text" });
  }
  texts.letter = await page.locator("#letter-text").innerText();
  await view(WIDE);

  // The case: five wrong records.
  await page.locator("#open-case").click();
  await page.waitForTimeout(500);
  await grab(page, "consent", "#case-consent", { allow: "#allow" });
  await page.locator("#allow").click();
  await page.waitForFunction(() => [...document.querySelectorAll("#board [data-site]")].filter(node => node.dataset.status.startsWith("deceased")).length === 5, null, { timeout: 60000 });
  await idle();
  await caseNow("dead");
  await grab(page, "trace", ".trace", { graph: "#trace" });
  await cheat("Forge a notice", "cheat-forged");

  await theirWindow(() => page.locator("#today-button").click(), "records");
  await page.waitForFunction(selector => document.querySelector(selector)?.dataset.status === "corrected", card("records"), { timeout: 60000 });
  await idle();
  await caseNow("source");

  let redirected = false, replayed = false, seenReview = false;
  for (let step = 0; step < 30; step += 1) {
    await idle();
    const action = await nextAction();
    if (action === "watch") { break; }
    if (action === "present" && !redirected) {
      redirected = true;
      await caseNow("notices");
      await cheat("notice to someone else", "cheat-redirected");
    }
    if (action === "notices" || action === "present") {
      const title = await page.locator("#today-title").innerText();
      const bank = action === "present" && /Harrowgate/i.test(title);
      console.log(action, "|", title);
      await theirWindow(() => page.locator("#today-button").click(), action === "notices" && !shots["notices-empty"] ? "notices" : bank ? "bank" : null);
      if (action === "present" && !seenReview) {
        // The review is short: photograph it while it runs.
        await page.waitForFunction(() => document.querySelector('#board [data-status="under_review"]'), null, { timeout: 30000 }).then(async () => {
          if (await status("bank") === "under_review") { seenReview = true; await view(NEAR); await grab(page, "review-board", "#board", cardMarks); await view(WIDE); await grab(page, "review-wide", "#board", cardMarks); }
        }).catch(() => console.warn("no review seen"));
      }
      if (action === "present" && !replayed) {
        replayed = true;
        await cheat("Use a notice twice", "cheat-replayed");
      }
    } else {
      await page.waitForTimeout(1500);
    }
  }
  await page.waitForFunction(() => document.getElementById("today").dataset.action === "watch", null, { timeout: 180000 });
  await idle();
  await caseNow("alive");
  // Every attack again, now that the case is finished: all six are refused.
  await view(WIDE);
  for (let index = 0; index < await page.locator("#cheat-grid button").count(); index += 1) {
    await page.locator("#cheat-grid button").nth(index).click();
    await page.waitForFunction(at => document.querySelectorAll("#cheat-grid > *")[at].querySelector(".verdict")?.dataset.held, index, { timeout: 40000 });
    await page.waitForTimeout(400);
  }
  await grab(page, "cheat-all", "#cheat-grid", {});
  texts.cheats = await page.locator("#cheat-grid").innerText();
  await page.locator("#today-button").click();
  await page.waitForTimeout(3500);
  await idle();
  await caseNow("month");
  await grab(page, "receipt", ".receipt", { list: "#receipt" });
  texts.receipt = await page.locator("#receipt").innerText();
  await writeFile(path.join(out, "shots.js"), `// Written by capture.mjs. Boxes are CSS pixels inside each picture: [left, top, width, height].\nwindow.SHOTS = ${JSON.stringify(shots, null, 1)};\nwindow.CASE_REFERENCE = "${texts["records-window"]?.match(/AOP-[A-Z0-9]+/)?.[0] || ""}";\n`);
  await writeFile(path.join(out, "texts.json"), JSON.stringify(texts, null, 2));
} finally {
  await browser.close();
}
