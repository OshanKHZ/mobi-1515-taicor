// Captures the real packages/web screens (mock mode) for the video.
// Usage: node capture.mjs [baseUrl] [outDir]   (web dev server must be running)
// Uses the playwright that `showtime setup` installed in ~/.showtime/node.
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { mkdirSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(`${homedir()}/.showtime/node/`)("playwright");

const base = process.argv[2] ?? "http://localhost:5173";
const out = process.argv[3] ?? new URL("../remotion/public/shots/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
const rects = {};
const rect = async (name, locator) => {
  const b = await locator.first().boundingBox();
  if (!b) throw new Error(`no box for ${name}`);
  rects[name] = b;
};
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

await page.goto(`${base}/decidir`);
await page.getByText("Malafaia").first().waitFor();
await shot("inbox");

// Opening the case starts the (mock) investigation by itself.
await page.goto(`${base}/caso/371-malafaia`);
await page.locator(".tree-row").first().waitFor();
await page.waitForTimeout(2500);
await shot("case-investigating");

const approve = page.getByRole("button", { name: "Aprovar e publicar" });
await approve.waitFor({ timeout: 30000 });
await page.waitForTimeout(800);
await rect("approve", approve);
await shot("case-draft");

await approve.click();
await page.waitForTimeout(800);
await shot("case-approved");

// Same SPA session (state is in memory): route client-side to the stop page.
await page.evaluate(() => { history.pushState({}, "", "/ponto/3053O00008C0"); dispatchEvent(new PopStateEvent("popstate")); });
await page.locator(".notice").first().waitFor({ timeout: 10000 });
await page.setViewportSize({ width: 430, height: 900 });
await page.waitForTimeout(1500);
await rect("notice", page.locator(".notice"));
await page.screenshot({ path: `${out}/stop-mobile.png`, fullPage: true });

// QR code panel for the stop (how the rider reaches the stop page)
await page.setViewportSize({ width: 1600, height: 900 });
await page.evaluate(() => { history.pushState({}, "", "/qrcodes"); dispatchEvent(new PopStateEvent("popstate")); });
await page.getByText("Imprimir cartaz").first().waitFor({ timeout: 10000 });
await page.waitForTimeout(600);
await shot("qrcodes");
await rect("qrpanel", page.locator(".qr-detail"));

writeFileSync(`${out}/rects.json`, JSON.stringify(rects, null, 2));
await browser.close();
console.log("captured to", out);
