// Text typed in pre-Unicode Indian fonts. On screen it looks like Hindi or Kannada; stored, it is "Hkkjr ljdkj".
// No voice, search box or translator can read it.
import data from "../data/legacy-fonts.json" with { type: "json" };

const FONTS = data.fonts.map((f) => ({ ...f, pattern: new RegExp(f.pattern) }));

// family: a CSS font-family value. Only the first family matters, because that is the one the author saw.
export function legacyFont(family) {
  const name = String(family ?? "").split(",")[0].replace(/["']/g, "").trim();
  const key = name.toLowerCase().replace(/[\s_-]+/g, "");
  if (!key || key.includes(data.unicodeNames)) return null;
  const hit = FONTS.find((f) => f.pattern.test(key));
  return hit ? { font: name, name: hit.name, script: hit.script } : null;
}

// The commonest Hindi grammar words as they appear when typed in Kruti Dev (ds = के, gS = है, vkSj = और ...)
const KRUTI = new Set("ds dh dk gS gSa esa ls dks vkSj fd ij ugha rFkk bl ;g ;k Fkk Fks }kjk tks fy, ,oa djus djsa fd;k x;k x;h tkrk tkrh tk,xk gksxk gksxh lHkh gq, gksus vkids viuk viuh lkFk ckn rd".split(" "));

export function legacyText(text) {
  const tokens = String(text ?? "").split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  // In Kruti Dev the letter A is the full stop, so "gSA" is "gS" at the end of a sentence
  const kruti = tokens.map((t) => (KRUTI.has(t) ? t : t.replace(/A$/, ""))).filter((t) => KRUTI.has(t));
  if (new Set(kruti).size >= 3 && kruti.length >= tokens.length * 0.2) return { encoding: "Kruti Dev", script: "Deva" };
  // Nudi and Baraha put À Á Ä É right after a small letter or a sign such as £ or ¸. Western text never does.
  const odd = tokens.map((t) => (t.match(/[a-z¡-¿][À-ÖØ-Þ]/g) || []).length);
  const strange = odd.filter(Boolean).length;
  if (odd.reduce((a, b) => a + b, 0) >= 3 && strange >= tokens.length * 0.4) return { encoding: "Nudi or Baraha", script: "Knda" };
  return null;
}
