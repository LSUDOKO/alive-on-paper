// Render docs/devpost/src/cards.html to one picture per <section>: docs/devpost/<id>.jpg
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome-stable" });
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1.6 });
await page.goto(pathToFileURL(path.resolve("docs/devpost/src/cards.html")).href);
await page.evaluate(() => document.fonts.ready);
for (const section of await page.locator("section").all()) {
  const id = await section.getAttribute("id");
  await section.screenshot({ path: `docs/devpost/${id}.jpg`, type: "jpeg", quality: 90 });
  console.log("saved", id);
}
await browser.close();
