// A whole case in a real browser, against the six sites: every record goes from deceased
// to alive and stays alive a month later, the receipt shows what left the page, and all
// six attacks in the cheat lab are refused. The relapse of a record corrected too early is covered by
// tests/institution.test.mjs and tests/planner.test.mjs.
//
//   npm run build && npm run serve   (in another terminal)
//   node tests/e2e/case.e2e.mjs [--shots <folder>] [--headed]
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const DESK = process.env.DESK_ORIGIN || "http://127.0.0.1:8080";
const args = process.argv.slice(2);
const shots = args.includes("--shots") ? args[args.indexOf("--shots") + 1] : null;
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome-stable";

const browser = await chromium.launch({ executablePath: CHROME, headless: !args.includes("--headed") });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
const page = await context.newPage();
const problems = [];
page.on("console", message => { if (message.type() === "error") { problems.push(message.text()); } });
page.on("pageerror", error => problems.push(`page error: ${error.message}`));

async function shot(name) {
  if (shots) {
    await mkdir(shots, { recursive: true });
    await page.screenshot({ path: path.join(shots, `${name}.png`) });
  }
}

/** Press a button that opens an organisation's window, and complete that window. */
async function inTheirWindow(press) {
  const [popup] = await Promise.all([context.waitForEvent("page"), press()]);
  await popup.waitForLoadState("domcontentloaded");
  const sample = popup.getByRole("button", { name: /sample person/i });
  await sample.waitFor({ timeout: 15000 });
  await sample.click();
  const declaration = popup.locator('input[type="checkbox"]');
  for (let index = 0; index < await declaration.count(); index += 1) {
    await declaration.nth(index).check();
  }
  await popup.locator('button[type="submit"]').click();
  await popup.waitForEvent("close", { timeout: 20000 });
}

const status = id => page.locator(`#board [data-site="${id}"]`).getAttribute("data-status");
const nextAction = () => page.locator("#today").getAttribute("data-action");
const idle = () => page.waitForFunction(() => !document.getElementById("today-button").disabled, null, { timeout: 30000 });

async function untilStatus(id, wanted, timeout = 60000) {
  await page.waitForFunction(([site, value]) => document.querySelector(`#board [data-site="${site}"]`)?.dataset.status === value, [id, wanted], { timeout });
}

try {
  await page.goto(DESK);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await shot("01-hero");

  await page.locator("#open-case").click();
  await page.locator("#allow").click();
  // Every record is read over the network, so wait for all five answers.
  await page.waitForFunction(() => [...document.querySelectorAll("#board [data-site]")].filter(card => card.dataset.status.startsWith("deceased")).length === 5, null, { timeout: 30000 });
  assert.equal(await nextAction(), "visit", "the first step is the records office");
  await shot("02-all-deceased");

  // Step 1: the office that made the error corrects its register.
  await idle();
  await inTheirWindow(() => page.locator("#today-button").click());
  await untilStatus("records", "corrected");
  await idle();
  assert.equal(await nextAction(), "notices");
  await shot("03-source-corrected");

  // Follow the plan until every record says alive. Each step is one press.
  for (let step = 0; step < 14; step += 1) {
    await idle();
    const action = await nextAction();
    if (action === "watch") {
      break;
    }
    if (action === "notices" || action === "present") {
      await inTheirWindow(() => page.locator("#today-button").click());
    } else {
      await page.waitForTimeout(3000);
    }
  }
  await page.waitForFunction(() => document.getElementById("today").dataset.action === "watch", null, { timeout: 120000 });
  for (const id of ["bank", "health", "credit", "pension"]) {
    assert.equal(await status(id), "alive", `${id} ends as alive`);
  }
  await shot("04-all-alive");

  // A month later every record must still say alive.
  await idle();
  await page.locator("#advance").click();
  await page.waitForTimeout(2500);
  await idle();
  for (const id of ["bank", "health", "credit", "pension"]) {
    assert.equal(await status(id), "alive", `${id} is still alive a month later`);
  }

  // The receipt names what was sent, and no model saw it.
  const receipt = await page.locator("#receipt").innerText();
  assert.match(receipt, /case reference/);
  assert.match(receipt, /their window/i);
  await shot("05-receipt");

  // The cheat lab: every one of the six attacks is refused by the organisation itself.
  const attacks = page.locator("#cheat-grid .cheat-card");
  assert.equal(await attacks.count(), 6, "six attacks");
  for (let index = 0; index < 6; index += 1) {
    const card = attacks.nth(index);
    const title = await card.locator("h3").innerText();
    await card.locator("button").click();
    await card.locator(".verdict").waitFor({ state: "visible", timeout: 20000 });
    assert.equal(await card.locator(".verdict").getAttribute("data-held"), "true", `refused: ${title}: ${await card.locator(".verdict").innerText()}`);
  }
  await page.locator("#cheat").scrollIntoViewIfNeeded();
  await shot("06-cheat");

  assert.deepEqual(problems, [], "no console errors");
  console.log("PASS: a whole case, the month-later re-check, the receipt and all six attacks refused");
} catch (error) {
  await shot("failure");
  console.error("FAIL:", error.message);
  if (problems.length) {
    console.error("console:", problems.slice(0, 8).join("\n"));
  }
  process.exitCode = 1;
} finally {
  await browser.close();
}
