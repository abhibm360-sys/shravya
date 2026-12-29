// The demo page, as built: one file that works offline.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { check } from "../../src/index.js";

const require = createRequire(import.meta.url);
const file = fileURLToPath(new URL("../../dist/index.html", import.meta.url));
const executablePath = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));
let browser, page, requests, errors;
before(async () => {
  browser = await chromium.launch({ executablePath, args: ["--no-sandbox", "--disable-background-networking"] });
  page = await browser.newPage();
  requests = []; errors = [];
  page.on("request", (r) => requests.push(r.url()));
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`file://${file}`);
});
after(() => browser?.close());

test("opens with an example already checked", async () => {
  assert.match(await page.locator("#summary").innerText(), /problem/);
  assert.ok((await page.locator("#findings li").count()) >= 3);
  assert.deepEqual(errors, []);
});

test("checks what you paste, and the saved copy is the repaired page", async () => {
  await page.fill("#source", `<!doctype html><html lang="en"><title>సూచన</title><p>కార్యాలయం సమయం</p></html>`);
  await page.click("#check");
  assert.match(await page.locator("#findings").innerText(), /Telugu text is marked as English/);
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#save")]);
  const saved = readFileSync(await download.path(), "utf8");
  assert.match(saved, /<html lang="te">/);
  assert.deepEqual(check(saved).findings, []);
});

test("a clean page says so, and offers nothing to save", async () => {
  await page.fill("#source", `<!doctype html><html lang="kn"><title>ಸೂಚನೆ</title><p>ಕಚೇರಿ ಸಮಯ</p></html>`);
  await page.click("#check");
  assert.match(await page.locator("#summary").innerText(), /No problems/);
  assert.equal(await page.locator("#save").isVisible(), false);
});

test("pasted markup is shown as text and never run", async () => {
  await page.fill("#source", `<!doctype html><html lang="en"><p>Office of the officer in the district.</p><p title="ಕನ್ನಡ <img src=x onerror=window.bad=1>">ಕನ್ನಡ &lt;img src=x onerror=window.bad=1&gt;</p></html>`);
  await page.click("#check");
  assert.equal(await page.evaluate(() => window.bad), undefined);
  assert.equal(await page.locator("#findings img").count(), 0);
});

test("nothing leaves the browser: no requests, and the page's own policy forbids them", async () => {
  assert.deepEqual(requests.filter((u) => !u.startsWith("file:") && !u.startsWith("blob:")), []);
  assert.equal(await page.evaluate(() => fetch("https://example.org/").then(() => "sent", () => "blocked")), "blocked");
});

test("fits a small phone even with a wide replacement font and large text", async () => {
  await page.reload();
  await page.setViewportSize({ width: 320, height: 800 });
  for (const font of ["17px 'DejaVu Sans', Verdana, sans-serif", "20px monospace"]) {
    await page.evaluate((font) => { document.documentElement.style.font = font; }, font);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, font);
  }
});

test("passes axe-core (WCAG A and AA) and its own check, before and after use", async () => {
  await page.reload();
  const css = await page.context().newCDPSession(page);
  await css.send("Page.setBypassCSP", { enabled: true });
  await page.reload();
  await page.evaluate(readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"));
  await page.evaluate(readFileSync(fileURLToPath(new URL("../../dist/shravya-axe.js", import.meta.url)), "utf8"));
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const v = await page.evaluate(async () => { shravya.register(axe); const r = await axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "shravya"] }); return r.violations.map((x) => `${x.id}: ${x.nodes.map((n) => n.target).join(", ")}`); });
    assert.deepEqual(v, [], `at ${width}px`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `sideways scrolling at ${width}px`);
  }
});

test("small enough for a slow connection", () => assert.ok(statSync(file).size < 250_000, `${statSync(file).size} bytes`));
