// Runs four engines in the same browser on the same pages and counts what each one finds.
//   found        a planted problem that the engine reports on that element (or right around it)
//   false alarm  a report about language, legacy text or link names where nothing is wrong
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";
import { pages, traps } from "./pages.mjs";

const require = createRequire(import.meta.url);
const js = (p) => readFileSync(p, "utf8");
const LIB = [js(new URL("../dist/shravya-axe.js", import.meta.url)), js(require.resolve("axe-core/axe.min.js")),
  js(require.resolve("html_codesniffer/build/HTMLCS.js")), js(require.resolve("accessibility-checker-engine/ace.js"))];
const version = (n) => require(`${n}/package.json`).version;
const executablePath = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath, args: ["--no-sandbox", "--disable-background-networking"] });
const page = await browser.newPage();

async function inspect(html) {
  await page.setContent(html);
  for (const l of LIB) await page.evaluate(l);
  return page.evaluate(async () => {
    const planted = [...document.querySelectorAll("[data-bad]")];
    const engines = {};
    engines.shravya = shravya.examineDocument(document).findings.map((f) => ({ rule: f.rule, nodes: f.nodes, own: true }));
    // axe with every rule switched on, including experimental ones; "incomplete" means "a person should look"
    const all = Object.fromEntries(axe.getRules().map((r) => [r.ruleId, { enabled: true }]));
    const a = await axe.run(document, { rules: all });
    engines.axe = [...a.violations, ...a.incomplete].filter((v) => /lang|link-name|identical-links/.test(v.id)).flatMap((v) => v.nodes.map((n) => ({ rule: v.id, nodes: [document.querySelector(n.target[0])] })));
    engines.htmlcs = await new Promise((done) => HTMLCS.process("WCAG2AAA", document, () => done(HTMLCS.getMessages()
      .filter((x) => /Guideline3_1\.3_1_[12]|Guideline2_4\.2_4_[49]/.test(x.code)).map((x) => ({ rule: x.code.replace(/^.*Guideline/, ""), type: x.type, nodes: [x.element] })))));
    const ibm = await new ace.Checker().check(document, ["WCAG_2_2", "IBM_Accessibility"]);
    engines.ibm = ibm.results.filter((r) => /lang|a_text|link/.test(r.ruleId) && r.value[1] !== "PASS").map((r) => ({ rule: r.ruleId, nodes: [r.node] }));
    const near = (f, el) => f.nodes.some((n) => n && (n === el || el.contains(n) && el !== document.documentElement || (!f.own && n !== document.documentElement && n !== document.body && n.contains?.(el))))
      // a problem on <html> is found by a report on <html>, or by Shravya covering text that depends on it
      || (el === document.documentElement && f.own && f.rule === "lang" && f.nodes.length > 0);
    const out = {};
    for (const [name, list] of Object.entries(engines)) {
      const located = list.filter((f) => !(name === "htmlcs" && f.type === 3)); // notices are reminders printed on every page
      const found = planted.filter((el) => located.some((f) => near(f, el))).map((el) => el.dataset.bad);
      const alarms = located.filter((f) => !planted.some((el) => near(f, el))).map((f) => `${f.rule}: ${(f.nodes[0]?.textContent || "").trim().slice(0, 40)}`);
      out[name] = { found, alarms, reminders: list.length - located.length };
    }
    return { planted: planted.map((el) => el.dataset.bad), out };
  });
}

const ENGINES = { shravya: "Shravya 0.1.0", axe: `axe-core ${version("axe-core")}`, htmlcs: `HTML_CodeSniffer ${version("html_codesniffer")}`, ibm: `IBM Equal Access ${version("accessibility-checker-engine")}` };
const KINDS = ["lang", "code", "english", "font", "link", "twin", "roman"];
const total = {}, found = {}, alarms = {}, detail = {};
for (const e in ENGINES) { found[e] = {}; alarms[e] = []; }
for (const [name, html] of Object.entries(pages(false))) {
  const r = await inspect(html);
  for (const k of r.planted) total[k] = (total[k] || 0) + 1;
  for (const e in ENGINES) {
    for (const k of r.out[e].found) found[e][k] = (found[e][k] || 0) + 1;
    alarms[e].push(...r.out[e].alarms.map((a) => `${name} (broken): ${a}`));
  }
  detail[name] = { planted: r.planted.length, ...Object.fromEntries(Object.keys(ENGINES).map((e) => [e, r.out[e].found.length])) };
}
const clean = { ...pages(true), ...traps };
for (const [name, html] of Object.entries(clean)) {
  const r = await inspect(html);
  if (r.planted.length) throw new Error(`${name}: a correct page has planted problems`);
  for (const e in ENGINES) alarms[e].push(...r.out[e].alarms.map((a) => `${name}: ${a}`));
}
const chrome = browser.version();
await browser.close();
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const results = { chrome, brokenPages: Object.keys(pages(false)).length, correctPages: Object.keys(clean).length, planted: { total: sum(total), ...total },
  engines: Object.fromEntries(Object.entries(ENGINES).map(([e, label]) => [label, { found: { total: sum(found[e]), ...found[e] }, falseAlarms: alarms[e].length, examples: alarms[e].slice(0, 12) }])), pages: detail };
writeFileSync(new URL("results.json", import.meta.url), `${JSON.stringify(results, null, 2)}\n`);
console.log(`${results.brokenPages} pages with ${results.planted.total} planted problems, ${results.correctPages} correct pages, Chrome ${chrome}`);
console.log(["engine".padEnd(28), ...KINDS.map((k) => `${k} /${total[k]}`.padEnd(12)), "all".padEnd(8), "false alarms"].join(""));
for (const [e, label] of Object.entries(ENGINES)) console.log([label.padEnd(28), ...KINDS.map((k) => String(found[e][k] || 0).padEnd(12)), String(sum(found[e])).padEnd(8), alarms[e].length].join(""));
