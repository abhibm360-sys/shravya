import { test } from "node:test";
import assert from "node:assert/strict";
import { runs } from "../src/scripts.js";

const show = (t) => runs(t).map((r) => [r.script, t.slice(r.start, r.end)]);

test("one language stays one run, across spaces, digits, punctuation and the danda", () => {
  assert.deepEqual(show("ಕನ್ನಡ ಸುದ್ದಿ"), [["Knda", "ಕನ್ನಡ ಸುದ್ದಿ"]]);
  assert.deepEqual(show("बैठक 12.01.2027 को होगी। समय: सुबह"), [["Deva", "बैठक 12.01.2027 को होगी। समय: सुबह"]]);
});

test("a run ends where another script starts, without the spaces between them", () => {
  assert.deepEqual(show("Welcome to ಕರ್ನಾಟಕ ಸರ್ಕಾರ portal"),
    [["Latn", "Welcome to"], ["Knda", "ಕರ್ನಾಟಕ ಸರ್ಕಾರ"], ["Latn", "portal"]]);
});

test("joiners inside a word do not split it", () => {
  assert.equal(runs("ರ\u200d್ಯಾಲಿ").length, 1);
  assert.equal(runs("क्\u200dष").length, 1);
  assert.equal(runs("ಸಾಫ್ಟ್\u200cವೇರ್").length, 1);
});

test("digits, currency and punctuation on their own are not language text", () => {
  for (const t of ["", "   ", "₹ 500", "12/01/2027", "।", "१२३", "೧೨", "|", "→"]) assert.deepEqual(runs(t), [], t);
});

test("every script used by the 22 scheduled languages is known", () => {
  const seen = { हिन्दी: "Deva", বাংলা: "Beng", ਪੰਜਾਬੀ: "Guru", ગુજરાતી: "Gujr", ଓଡ଼ିଆ: "Orya", தமிழ்: "Taml", తెలుగు: "Telu",
    ಕನ್ನಡ: "Knda", മലയാളം: "Mlym", اردو: "Arab", ᱥᱟᱱᱛᱟᱲᱤ: "Olck", ꯃꯤꯇꯩꯂꯣꯟ: "Mtei" };
  for (const [word, script] of Object.entries(seen)) assert.deepEqual(show(word), [[script, word]]);
});
