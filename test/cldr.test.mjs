// Real words, not mine: country and language names in every scheduled language, from the Unicode CLDR project.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { check } from "../src/index.js";
import { runs } from "../src/scripts.js";
import { accepts } from "../src/language.js";

const require = createRequire(import.meta.url);
const SCHEDULED = ["as", "bn", "brx", "doi", "gu", "hi", "kn", "kok", "ks", "mai", "ml", "mni", "mr", "ne", "or", "pa", "sa", "sat", "sd", "ta", "te", "ur"];
const names = (l) => ["territories", "languages"].flatMap((f) => Object.values(Object.values(require(`cldr-localenames-full/main/${l}/${f}.json`).main)[0].localeDisplayNames[f]))
  .filter((v) => runs(v).some((r) => r.script !== "Latn") && !runs(v).some((r) => r.script === "Latn"));

test("all 22 scheduled languages have test words", () => {
  for (const l of SCHEDULED) assert.ok(names(l).length >= 5, `${l}: ${names(l).length}`);
});

test("correctly marked words in all 22 languages raise nothing", () => {
  for (const l of SCHEDULED) for (const v of names(l)) for (const r of runs(v)) assert.ok(accepts(l, r.script), `${l} ${v} ${r.script}`);
});

test("the same words marked as English are all reported", () => {
  for (const l of SCHEDULED) {
    const list = names(l);
    const html = `<!doctype html><html lang="en"><body><p>The names of the countries of the world.</p>${list.map((v) => `<p>${v}</p>`).join("")}</body></html>`;
    const { summary } = check(html);
    assert.equal(summary.mismarked, list.length, `${l}: ${summary.mismarked} of ${list.length}`);
  }
});

test("the bundled language names match Unicode CLDR, so every runtime gives the same answer", async () => {
  const { default: data } = await import("../data/languages.json", { with: { type: "json" } });
  const lang = (l) => Object.values(require(`cldr-localenames-full/main/${l}/languages.json`).main)[0].localeDisplayNames.languages;
  assert.deepEqual(Object.keys(data.languages).sort(), [...SCHEDULED, "en"].sort());
  for (const [code, { name, own }] of Object.entries({ ...data.languages, ...data.neighbours })) {
    assert.equal(name, lang("en")[code], code);
    assert.equal(own[0], lang(code)[code], code);
  }
});
