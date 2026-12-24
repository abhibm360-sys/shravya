// Runs in a real browser: Shravya as a plug-in for axe-core, on the live page.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const PLUGIN = readFileSync(fileURLToPath(new URL("../../dist/shravya-axe.js", import.meta.url)), "utf8");
const executablePath = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));
let browser, page;
before(async () => { browser = await chromium.launch({ executablePath, args: ["--no-sandbox"] }); page = await browser.newPage(); });
after(() => browser?.close());

async function run(html, options = {}) {
  await page.setContent(html);
  await page.evaluate(AXE);
  await page.evaluate(PLUGIN);
  return page.evaluate(async (options) => {
    shravya.register(axe);
    const only = { type: "rule", values: options.rules || ["shravya-lang", "shravya-legacy-font", "shravya-legacy-text", "shravya-vague-link"] };
    const { violations } = await axe.run(options.context || document, { runOnly: only });
    return violations.flatMap((v) => v.nodes.map((n) => ({ id: v.id, impact: n.impact, target: n.target.join(" "), message: n.any[0].message, tags: v.tags })));
  }, options);
}
const doc = (body, lang = "en", head = "") => `<!doctype html><html lang="${lang}"><head><title>Notice board</title>${head}</head><body>${body}</body></html>`;

test("axe reports the element to change, with the reason and the fix", async () => {
  const [v, ...rest] = await run(doc("<p>Office of the district education officer.</p><p id=k>ಕಚೇರಿ ಸಮಯ</p>"));
  assert.deepEqual(rest, []);
  assert.equal(v.id, "shravya-lang");
  assert.equal(v.target, "#k");
  assert.equal(v.impact, "serious");
  assert.ok(v.tags.includes("wcag312"));
  assert.match(v.message, /Kannada text is marked as English\. Set lang="kn" on <p>/);
});

test("a correct page passes", async () => {
  assert.deepEqual(await run(doc("<p>ಕಚೇರಿ ಸಮಯ</p><a lang=hi href=/hi>हिन्दी</a>", "kn", "<style></style>").replace("Notice board", "ಸೂಚನೆ")), []);
});

test("a legacy font set by a stylesheet rule is seen, because the browser knows the real font", async () => {
  await page.setContent(doc("<table><tr><td class=n>PÀ£ÁðlPÀ ¸ÀPÁðgÀ</td></tr></table>"));
  const html = doc("<div class=wrap><span><b>PÀ£ÁðlPÀ ¸ÀPÁðgÀ</b></span></div>", "en", `<style>@media screen { div.wrap > span:first-child { font-family: "Nudi 01 e" } }</style>`);
  assert.deepEqual((await run(html)).map((v) => [v.id, v.impact]), [["shravya-legacy-font", "critical"]]);
});

test("text that is not displayed is not reported", async () => {
  assert.deepEqual(await run(doc(`<p>Plain English text here.</p><p style="display:none">ಕನ್ನಡ</p><p class=h>ಕನ್ನಡ</p>`, "en", "<style>.h{visibility:hidden}</style>")), []);
});

test("one rule on one part of the page works, and a second run sees changes", async () => {
  const html = doc(`<p>ಕನ್ನಡ</p><main id=m><a href=/x>ಇಲ್ಲಿ ಕ್ಲಿಕ್ ಮಾಡಿ</a></main><p>English words are here too.</p>`);
  assert.deepEqual((await run(html, { rules: ["shravya-vague-link"], context: "#m" })).map((v) => v.id), ["shravya-vague-link"]);
  const later = await page.evaluate(async () => {
    document.querySelector("#m a").textContent = "ವೇಳಾಪಟ್ಟಿ";
    return (await axe.run(document, { runOnly: { type: "rule", values: ["shravya-vague-link"] } })).violations.length;
  });
  assert.equal(later, 0);
});

test("axe's own rules still work next to it", async () => {
  await run(doc("<p>ಕನ್ನಡ</p>"));
  const ids = await page.evaluate(async () => { document.body.innerHTML = "<img src=x>"; return (await axe.run(document, { runOnly: { type: "rule", values: ["image-alt", "shravya-lang"] } })).violations.map((v) => v.id); });
  assert.deepEqual(ids, ["image-alt"]);
});

test("an old <font face> tag is seen although the browser rejects a name with a number in it", async () => {
  // Chrome ignores face="Kruti Dev 010" ("010" is no CSS word), so everybody sees the gibberish
  const found = await run(doc(`<font face="Kruti Dev 010">Hkkjr <b>ljdkj</b></font><p style="font-family:Arial">Plain text</p>`));
  assert.deepEqual(found.map((v) => v.id), ["shravya-legacy-font"]);
  assert.equal(await page.evaluate(() => shravya.examineDocument(document).findings[0].covers), 2);
});

test("command line and browser agree on every bench page", async () => {
  const { pages, traps } = await import("../../bench/pages.mjs");
  const { check } = await import("../../src/index.js");
  const short = (f) => `${f.rule} ${f.level} ${f.covers} ${f.fix?.type} ${f.fix?.lang} ${f.selector}`;
  for (const [name, html] of Object.entries({ ...pages(false), ...traps, ...Object.fromEntries(Object.entries(pages(true)).map(([k, v]) => [`${k}-ok`, v])) })) {
    await page.setContent(html);
    await page.evaluate(PLUGIN);
    const live = await page.evaluate(() => shravya.examineDocument(document).findings.map(({ node, nodes, ...f }) => f));
    assert.deepEqual(live.map(short).sort(), check(html).findings.map(short).sort(), name);
  }
});
