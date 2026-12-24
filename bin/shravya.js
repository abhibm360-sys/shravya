#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { check, fix } from "../src/index.js";
import { accepts } from "../src/language.js";
import { SCRIPTS } from "../src/scripts.js";

const HELP = `Can this page be read aloud in its own language?

  shravya page.html [more.html ...]     check pages, "-" reads standard input
  shravya https://example.org/          check a page on the web
  shravya --fix page.html               repair lang attributes in the file

  --assume Deva=hi   language to use where the script alone does not tell
                     (Deva = Hindi, Marathi, Nepali ...; Beng = Bangla, Assamese; Arab = Urdu ...)
  --json             machine-readable output
  --help

Exit code: 0 no errors, 1 errors found, 2 could not run.
`;
class Usage extends Error {}

async function load(name) {
  if (name === "-") return readFileSync(0, "utf8");
  if (/^https?:\/\//i.test(name)) {
    const r = await fetch(name, { signal: AbortSignal.timeout(20000), headers: { Accept: "text/html" } }).catch((e) => { throw new Usage(`${name}: ${e.cause?.code || e.message}`); });
    if (!r.ok) throw new Usage(`${name}: the server answered ${r.status}`);
    return r.text();
  }
  try { return readFileSync(name, "utf8"); } catch (e) { throw new Usage(`${name}: ${e.code === "ENOENT" ? "no such file" : e.message}`); }
}

const print = (f) => `  ${f.level.padEnd(7)} ${`${f.line}:${f.col}`.padEnd(8)} ${f.message}\n${" ".repeat(19)}"${f.text}"${f.covers > 1 ? `  and ${f.covers - 1} more like it` : ""}`;

async function main() {
  let args;
  try {
    args = parseArgs({ allowPositionals: true, options: { fix: { type: "boolean" }, json: { type: "boolean" }, help: { type: "boolean", short: "h" }, assume: { type: "string", multiple: true } } });
  } catch (e) { throw new Usage(e.message); }
  const { values, positionals: files } = args;
  if (values.help) return void process.stdout.write(HELP);
  const assume = {};
  for (const a of values.assume || []) {
    const [script, lang] = a.split("=");
    if (!SCRIPTS[script] || !lang || !accepts(lang, script)) throw new Usage(`--assume ${a}: give a script and a language written in it, for example Deva=hi`);
    assume[script] = lang;
  }
  if (!files.length) throw new Usage(`Name at least one page.\n\n${HELP}`);
  if (values.fix && files.some((f) => /^https?:/i.test(f))) throw new Usage("--fix works on files, not on addresses");

  const results = [];
  for (const name of files) {
    const html = await load(name);
    const attempt = (f) => { try { return f(html, { assume }); } catch (e) { throw new Usage(`${name}: ${e.message}`); } };
    if (!values.fix) { results.push({ page: name, ...attempt(check) }); continue; }
    const r = attempt(fix);
    if (name === "-") process.stdout.write(r.html); else if (r.html !== html) writeFileSync(name, r.html);
    results.push({ page: name, edits: r.edits, findings: r.left });
  }
  const errors = results.some((r) => r.findings.some((f) => f.level === "error"));
  const out = values.fix && files.includes("-") ? process.stderr : process.stdout;
  if (values.json) out.write(`${JSON.stringify(results, null, 2)}\n`);
  else for (const r of results) {
    const done = r.edits?.length ? `, ${r.edits.length} repair${r.edits.length > 1 ? "s" : ""} made` : "";
    const marked = r.summary?.mismarked ? `: ${r.summary.mismarked} of ${r.summary.indianPieces} pieces of Indian-language text carry the wrong language` : "";
    out.write(`${r.page}${done}${r.findings.length ? marked : ": no problems found"}\n${r.findings.map((f) => `${print(f)}\n`).join("")}`);
  }
  process.exitCode = errors ? 1 : 0;
}

main().catch((e) => {
  process.stderr.write(`shravya: ${e instanceof Usage ? e.message : `internal error: ${e.message}`}\n`);
  process.exitCode = 2;
});
