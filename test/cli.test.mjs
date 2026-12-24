import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const bin = fileURLToPath(new URL("../bin/shravya.js", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "shravya-"));
const file = (name, body) => { const p = join(dir, name); writeFileSync(p, body); return p; };
const run = (args, input) => spawnSync(process.execPath, [bin, ...args], { encoding: "utf8", input });
const BAD = `<!doctype html><html lang="en"><body><p>ಕಚೇರಿ ಸಮಯ</p></body></html>`;
const GOOD = BAD.replace('"en"', '"kn"');

test("prints what is wrong and what to do, and exits 1", () => {
  const r = run([file("bad.html", BAD)]);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /Kannada text is marked as English/);
  assert.match(r.stdout, /lang="kn"/);
});

test("exits 0 on a clean page", () => {
  const r = run([file("good.html", GOOD)]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /no problems/i);
});

test("--fix repairs the file, --fix with stdin writes to stdout", () => {
  const p = file("fixme.html", BAD);
  assert.equal(run(["--fix", p]).status, 0);
  assert.equal(readFileSync(p, "utf8"), GOOD);
  const r = run(["--fix", "-"], BAD);
  assert.equal(r.stdout, GOOD);
});

test("--json is machine readable, for several files at once", () => {
  const r = run(["--json", file("a.html", BAD), file("b.html", GOOD)]);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out.map((x) => x.findings.length), [1, 0]);
  assert.equal(r.status, 1);
});

test("mistakes in use get a clear message and exit 2", () => {
  for (const args of [[], ["--nope"], [join(dir, "missing.html")], ["--assume", "Deva"], ["--assume", "Deva=ka", file("c.html", BAD)]]) {
    const r = run(args);
    assert.equal(r.status, 2, `${args} -> ${r.status}`);
    assert.ok(r.stderr.length > 10);
    assert.doesNotMatch(r.stderr, /at .*\.js:\d+/, "no stack trace");
  }
});

test("one unreadable page is named, without a stack trace", () => {
  const r = run([file("deep.html", `<html>${"<div>".repeat(5000)}ಕನ್ನಡ`)]);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /deep\.html: .*nested more than 1,000 levels/);
});
