import { test } from "node:test";
import assert from "node:assert/strict";
import { legacyFont, legacyText } from "../src/legacy.js";

test("pre-Unicode Indian fonts are recognised by name", () => {
  for (const [family, script] of [["Kruti Dev 010", "Deva"], ["KrutiDev010", "Deva"], ["DevLys 010", "Deva"], ["Nudi 01 e", "Knda"],
    ["BRH Kannada", "Knda"], ["BRH Telugu", "Telu"], ["SHREE-DEV-0714", "Deva"], ["SHREE-KAN-0850", "Knda"], ["SHREE-TEL-0900", "Telu"],
    ["DV-TTYogesh", "Deva"], ["DVB-TTSurekh", "Deva"], ["ML-TTKarthika", "Mlym"], ["TL-TTHemalatha", "Telu"], ["Bamini", "Taml"],
    ["SutonnyMJ", "Beng"], ["AnmolLipi", "Guru"], ["LMG-Arun", "Gujr"]]) {
    const hit = legacyFont(family);
    assert.ok(hit, family);
    assert.equal(hit.script, script, family);
  }
});

test("only the first family counts, with or without quotes", () => {
  assert.ok(legacyFont(`"Kruti Dev 010", Mangal, sans-serif`));
  assert.ok(legacyFont(`'nudi 01 E' , serif`));
  assert.equal(legacyFont(`"Noto Sans Kannada", "Nudi 01 e"`), null);
});

test("Unicode fonts with similar names are left alone", () => {
  for (const family of ["Shree Devanagari 714", "Noto Sans Devanagari", "Noto Serif Kannada", "Mangal", "Tunga", "Gautami", "Kokila",
    "Lohit Kannada", "Baloo Tamma 2", "Tiro Kannada", "NudiUni01e", "Nudi Unicode", "BRH Kannada Unicode", "Arial", "Hind", "sans-serif", "", null])
    assert.equal(legacyFont(family), null, String(family));
});

test("text typed in Kruti Dev is recognised without any font name", () => {
  const t = "Hkkjr ljdkj }kjk tkjh lwpuk ds vuqlkj lHkh vH;fFkZ;ksa dks lwfpr fd;k tkrk gS fd ijh{kk dk vk;kstu fd;k tk,xk vkSj ;g fu%'kqYd gSA";
  assert.equal(legacyText(t)?.encoding, "Kruti Dev");
  assert.equal(legacyText(t)?.script, "Deva");
});

test("text typed in Nudi or Baraha is recognised without any font name", () => {
  const t = "PÀ£ÁðlPÀ ¸ÀPÁðgÀzÀ C¢üPÀÈvÀ eÁ®vÁt. ªÀÄvÀÄÛ PÀ£ÀßqÀ ¨sÁµÉ";
  assert.equal(legacyText(t)?.encoding, "Nudi or Baraha");
  assert.equal(legacyText(t)?.script, "Knda");
});

test("ordinary text is never taken for legacy text", () => {
  for (const t of ["Applications are invited for the post of junior engineer.", "À la carte, déjà vu, garçon, être à l'heure à Paris",
    "Não há previsão de reunião amanhã às 10h", "Größe über 5 € für Mädchen", "Đà Nẵng là thành phố của Việt Nam",
    "const dk = ds[gS]; if (esa && ls) { fd = ij; }", "SGVsbG8gd29ybGQhIFRoaXMgaXMgYmFzZTY0", "ಕರ್ನಾಟಕ ಸರ್ಕಾರ", "भारत सरकार",
    "£500 ± 5% · 20°C § 4 ¶ 2", "ls -la; ds=1; dk=2", "", "RTI", "ÅÄÖ åäö"]) assert.equal(legacyText(t), null, t);
});
