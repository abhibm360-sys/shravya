// Measures the language and legacy-font detectors on text nobody wrote for this project: the user-interface
// strings inside a local copy of Chrome. The strings are read in place and never copied into this repository.
//   node evidence/real-strings.mjs [folder with *.pak] [dev|test]
// Strings are split in two by their number: "dev" may be looked at while improving the rules, "test" is only reported.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { guess, looksEnglish } from "../src/language.js";
import { legacyText } from "../src/legacy.js";
import { runs } from "../src/scripts.js";

const dir = process.argv[2] || "/opt/pw-browsers/chromium-1243/real/chrome-linux64/locales";
const half = process.argv[3] || "test";

// Chrome's pack format, version 5: header, then (id, offset) pairs, then the texts back to back
function strings(file) {
  const b = readFileSync(file);
  if (b.readUInt32LE(0) !== 5) throw new Error(`${file}: pack version ${b.readUInt32LE(0)}`);
  const n = b.readUInt16LE(8), out = [];
  for (let i = 0; i < n; i++) {
    const at = 12 + i * 6, id = b.readUInt16LE(at);
    if ((id % 2 === 0) !== (half === "dev")) continue;
    const s = b.subarray(b.readUInt32LE(at + 2), b.readUInt32LE(at + 8)).toString("utf8");
    if (s.includes("\ufffd") || s.length > 2000) continue;
    out.push(s.replace(/<[^>]*>/g, " ").replace(/\$\d|\{[^}]*\}|&[a-z]+;/g, " ").trim());
  }
  return [...new Set(out)];
}
const files = readdirSync(dir).filter((f) => f.endsWith(".pak") && !f.includes("_")); // names with "_" are gendered variants of the same language
const words = (s) => (s.match(/[\p{L}\p{M}\u200c\u200d]+/gu) || []).length;
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : "-");
const result = { half, languages: files.length };

console.log(`Real strings, ${half} half\n\nWhich language is it?`);
result.language = {};
for (const [lang, script] of [["hi", "Deva"], ["mr", "Deva"], ["bn", "Beng"], ["ur", "Arab"], ["ar", "Arab"], ["fa", "Arab"]]) {
  const all = strings(join(dir, `${lang}.pak`)).filter((s) => runs(s).some((r) => r.script === script) && !/[A-Za-z]{3,} [A-Za-z]{3,} [A-Za-z]{3,}/.test(s));
  result.language[lang] = {};
  for (const [label, lo, hi] of [["1-2 words", 1, 2], ["3-5 words", 3, 5], ["6+ words", 6, 1e9]]) {
    const list = all.filter((s) => words(s) >= lo && words(s) <= hi);
    const got = list.map((s) => guess(script, s).lang);
    const right = got.filter((g) => g === lang).length, unsure = got.filter((g) => g === null).length, wrong = list.length - right - unsure;
    result.language[lang][label] = { strings: list.length, right, unsure, wrong };
    console.log(`  ${lang}  ${label.padEnd(10)} ${String(list.length).padStart(5)} strings   right ${pct(right, list.length).padStart(6)}   says unsure ${pct(unsure, list.length).padStart(6)}   wrong ${pct(wrong, list.length).padStart(6)}`);
  }
}

console.log("\nLegacy-font text wrongly suspected, and other languages taken for English (5+ words):");
let count = 0, legacy = 0, latin = 0, english = 0;
const bad = [];
for (const f of files) {
  const lang = f.replace(".pak", "");
  for (const s of strings(join(dir, f))) {
    count++;
    if (legacyText(s)) { legacy++; bad.push(`${lang}: legacy? ${s.slice(0, 70)}`); }
    if (!lang.startsWith("en") && words(s) >= 5 && runs(s).length && runs(s).every((r) => r.script === "Latn")) { latin++; if (looksEnglish(s)) { english++; bad.push(`${lang}: English? ${s.slice(0, 70)}`); } }
  }
}
const en = strings(join(dir, "en-US.pak")).filter((s) => words(s) >= 5);
const enHit = en.filter(looksEnglish).length;
Object.assign(result, { strings: count, legacyFalse: legacy, otherLatin: latin, takenForEnglish: english, englishSentences: en.length, englishFound: enHit });
console.log(`  ${legacy} of ${count} strings in ${files.length} languages suspected as legacy-font text\n  ${english} of ${latin} strings in other Latin-script languages taken for English (${pct(english, latin)})\n  ${enHit} of ${en.length} English strings recognised (${pct(enHit, en.length)})`);
if (process.env.SHOW) console.log(bad.slice(0, 40).join("\n"));
if (half === "test") writeFileSync(new URL("real-strings.json", import.meta.url), `${JSON.stringify(result, null, 2)}\n`);
