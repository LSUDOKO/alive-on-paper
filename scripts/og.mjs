// Make the social card (sites/desk/media/og.png) from the live hero. Run with the sites served.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome-stable" });
const page = await (await browser.newContext({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" })).newPage();
await page.goto(process.env.DESK_ORIGIN || "http://127.0.0.1:8080");
await page.addStyleTag({ content: ".nav, .hero-note, .cta-row, .lede { display: none !important; } .hero { padding-top: 40px; } .line { font-size: 3.1rem; max-width: none; }" });
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(ROOT, "sites/desk/media/og.png") });
await browser.close();
