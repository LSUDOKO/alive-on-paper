// Photograph and film the live sites for the README and the submission page.
//
//   node scripts/proof.mjs            pictures
//   FILM=1 node scripts/proof.mjs     an uninterrupted recording, cut into GIFs by scripts/proof-gifs.sh
//
// Writes docs/proof/NN-name.jpg, and raw recordings plus marks.json under docs/proof/raw (not in git).
// One run drives one whole sample case on the live sites, so every picture is of the same case.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const DESK = process.env.DESK_ORIGIN || "https://alive-on-paper.pages.dev";
const ORGS = {
  records: "https://calderbrook-records.pages.dev",
  bank: "https://harrowgate-bank.pages.dev",
  health: "https://mellifera-health.pages.dev",
  credit: "https://trianon-credit.pages.dev",
  pension: "https://windrose-pension.pages.dev",
};
const out = path.resolve("docs/proof");
const FILM = Boolean(process.env.FILM);   // FILM=1: no pictures, so the recording is not interrupted by them
const raw = path.join(out, FILM ? "raw/film" : "raw");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const VIEW = { width: 1680, height: 1000 };   // five record cards in one row
await mkdir(raw, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome-stable" });
const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1.5, recordVideo: { dir: raw, size: VIEW } });
const page = await context.newPage();
const started = Date.now();
const marks = [];
const videos = {};
const mark = name => { marks.push([name, (Date.now() - started) / 1000]); console.log("mark", name, marks.at(-1)[1].toFixed(1)); };
let count = 0;

/** Save the part of a page that holds the given elements, or the visible window when none is given. */
async function snap(target, name, selector, pad = 28) {
  count += 1;
  // ONLY=cheat-lab,measured retakes just those pictures and keeps their numbers.
  if (FILM || (ONLY && !ONLY.includes(name))) { return; }
  const file = path.join(out, `${String(count).padStart(2, "0")}-${name}.jpg`);
  if (selector) {
    // Sections fade in as they are scrolled to, so walk through the whole area first.
    await target.evaluate(async list => {
      const all = [...document.querySelectorAll(list)].map(node => node.getBoundingClientRect()).filter(rect => rect.width);
      const top = Math.min(...all.map(rect => rect.top)) + scrollY, bottom = Math.max(...all.map(rect => rect.bottom)) + scrollY;
      for (let y = top - 200; y < bottom; y += innerHeight * 0.6) {
        scrollTo({ top: y });
        await new Promise(done => setTimeout(done, 450));
      }
      scrollTo({ top: top - 40 });
      await new Promise(done => setTimeout(done, 900));
    }, selector);
  }
  if (!selector) {
    await target.screenshot({ path: file, type: "jpeg", quality: 86 });
  } else {
    const clip = await target.evaluate(([list, extra]) => {
      const all = [...document.querySelectorAll(list)].map(node => node.getBoundingClientRect()).filter(rect => rect.width);
      const x = Math.max(0, Math.min(...all.map(rect => rect.left)) + scrollX - extra);
      const y = Math.max(0, Math.min(...all.map(rect => rect.top)) + scrollY - extra);
      const right = Math.min(document.documentElement.clientWidth, Math.max(...all.map(rect => rect.right)) + scrollX + extra);
      const bottom = Math.max(...all.map(rect => rect.bottom)) + scrollY + extra;
      return { x, y, width: right - x, height: bottom - y };
    }, [selector, pad]);
    await target.screenshot({ path: file, type: "jpeg", quality: 86, clip, fullPage: true, timeout: 120000 });
  }
  console.log("saved", path.basename(file));
}

const card = id => `#board [data-site="${id}"]`;
const idle = () => page.waitForFunction(() => !document.getElementById("today-button").disabled, null, { timeout: 60000 });
const nextAction = () => page.locator("#today").getAttribute("data-action");
const show = selector => page.locator(selector).evaluate(node => window.scrollTo({ top: node.getBoundingClientRect().top + scrollY - 20 }));
const CASE = "#case-live .case-bar, #today, #board";

/** Complete the window an organisation opens. With a name, photograph it filled in. */
async function theirWindow(press, name) {
  const [popup] = await Promise.all([context.waitForEvent("page"), press()]);
  await popup.waitForLoadState("domcontentloaded");
  const sample = popup.getByRole("button", { name: /sample person/i });
  await sample.waitFor({ timeout: 30000 });
  await popup.waitForTimeout(1200);
  await sample.click();
  const boxes = popup.locator('input[type="checkbox"]');
  for (let index = 0; index < await boxes.count(); index += 1) {
    await boxes.nth(index).check();
    await popup.waitForTimeout(250);
  }
  await popup.waitForTimeout(900);
  if (name) {
    await snap(popup, name);
    videos[name] = await popup.video().path();
  }
  await popup.locator('button[type="submit"]').click();
  await popup.waitForEvent("close", { timeout: 40000 });
}

try {
  await page.goto(DESK, { waitUntil: "networkidle" });
  await page.waitForTimeout(3000);
  await snap(page, "hero");
  mark("hero");
  await page.evaluate(() => { localStorage.clear(); document.querySelectorAll("img").forEach(image => { image.loading = "eager"; }); });
  await page.addStyleTag({ content: "header.nav { visibility: hidden !important }" });
  await page.waitForTimeout(1200);
  await snap(page, "problem", "#problem .wrap");

  await show("#case");
  await page.waitForTimeout(800);
  mark("case-start");
  await page.locator("#open-case").click();
  await page.waitForTimeout(900);
  await snap(page, "consent", "#case-consent");
  await page.locator("#allow").click();
  await page.waitForFunction(() => [...document.querySelectorAll("#board [data-site]")].filter(node => node.dataset.status.startsWith("deceased")).length === 5, null, { timeout: 60000 });
  await idle();
  await show("#case-live");
  await page.waitForTimeout(1500);
  mark("all-deceased");
  await snap(page, "all-deceased", CASE);
  await snap(page, "today-one-thing", "#today");
  await snap(page, "trace", ".trace");

  await theirWindow(() => page.locator("#today-button").click(), "records-office-window");
  await page.waitForFunction(selector => document.querySelector(selector)?.dataset.status === "corrected", card("records"), { timeout: 60000 });
  await idle();
  await page.waitForTimeout(800);
  mark("source-corrected");
  await snap(page, "source-corrected", CASE);

  let seenNotices = false, seenBank = false, seenReview = false;
  for (let step = 0; step < 30; step += 1) {
    await idle();
    const action = await nextAction();
    if (action === "watch") { break; }
    if (action === "notices" || action === "present") {
      const title = await page.locator("#today-title").innerText();
      console.log(action, "|", title);
      let name = null;
      if (action === "notices" && !seenNotices) { seenNotices = true; name = "notices-window"; }
      if (action === "present" && !seenBank) {
        seenBank = true;
        name = "organisation-window";
        await snap(page, "notices-issued", CASE);
        mark("notices-issued");
      }
      await theirWindow(() => page.locator("#today-button").click(), name);
      if (action === "present" && !seenReview) {
        await page.waitForFunction(() => document.querySelector('#board [data-status="under_review"]'), null, { timeout: 30000 })
          .then(async () => { seenReview = true; await snap(page, "under-review", CASE); mark("under-review"); })
          .catch(() => console.warn("no review seen"));
      }
    } else {
      await page.waitForTimeout(1500);
    }
  }
  await page.waitForFunction(() => document.getElementById("today").dataset.action === "watch", null, { timeout: 180000 });
  await idle();
  await page.waitForTimeout(1500);
  mark("all-alive");
  await snap(page, "all-alive", CASE);

  await page.locator("#today-button").click();
  await page.waitForTimeout(3500);
  await idle();
  await page.waitForTimeout(1200);
  mark("month-later");
  await snap(page, "month-later", CASE);
  await snap(page, "papers-each-office-asks-for", ".papers");
  await snap(page, "what-left-this-page", ".receipt");

  await show("#cheat");
  await page.waitForTimeout(800);
  mark("cheat-start");
  const attacks = page.locator("#cheat-grid .cheat-card");
  for (let index = 0; index < await attacks.count(); index += 1) {
    await attacks.nth(index).scrollIntoViewIfNeeded();
    // "Not run" means the organisation did not answer in time: press again, so the picture shows its real answer.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await attacks.nth(index).locator("button").first().click();
      const held = await page.waitForFunction(at => document.querySelectorAll("#cheat-grid .cheat-card")[at].querySelector(".verdict")?.dataset.held === "true", index, { timeout: 45000 }).then(() => true, () => false);
      if (held) { break; }
      console.warn("attack", index + 1, "got no answer, trying again");
    }
    await page.waitForTimeout(900);
  }
  mark("cheat-end");
  await snap(page, "cheat-lab", "#cheat .wrap");

  await snap(page, "measured", "#measured .wrap");
  await page.fill("#letter-name", "Wendell Arkwright");
  await page.fill("#letter-address", "14 Tallow Street, Calderbrook");
  await snap(page, "real-rules", "#real-list");
  await snap(page, "letter", "#real .letter");
  await snap(page, "builders", "#builders .wrap");
  await show("#assistant");
  await page.waitForTimeout(2000);
  await snap(page, "assistant");
  mark("end");
  videos.main = await page.video().path();

  for (const [id, origin] of FILM ? [] : Object.entries(ORGS)) {
    const site = await context.newPage();
    await site.goto(origin, { waitUntil: "networkidle", timeout: 90000 });
    await site.waitForTimeout(2500);
    await snap(site, `site-${id}`);
    if (id === "pension") {
      // One organisation's own assistant, further down its page.
      const records = await context.newPage();
      await records.goto(ORGS.records, { waitUntil: "networkidle", timeout: 90000 });
      await records.locator("#assistant, [id*=assistant], #ask").first().scrollIntoViewIfNeeded();
      await records.evaluate(() => scrollBy(0, 300));
      await records.waitForTimeout(2500);
      await snap(records, "site-records-assistant");
      await records.close();
    }
    await site.close();
  }
} finally {
  await writeFile(path.join(raw, "marks.json"), JSON.stringify({ marks, videos }, null, 2));
  await context.close();
  await browser.close();
}
