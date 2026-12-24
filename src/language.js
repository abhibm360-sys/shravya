// What a lang code means, which scripts it covers, and which language a piece of text is likely to be in.
// Scripts and names come from the Unicode CLDR data built into Node and browsers, so there is no table to maintain.
import { SCRIPTS } from "./scripts.js";

const english = new Intl.DisplayNames(["en"], { type: "language" });
const nameOf = (tag) => { try { return english.of(tag); } catch { return tag; } };

// Languages in everyday use in more than one script. CLDR gives only the likeliest one.
const ALSO = { ks: ["Arab", "Deva"], sd: ["Arab", "Deva"], mni: ["Beng", "Mtei"], sat: ["Olck", "Deva", "Beng", "Orya"], kok: ["Deva", "Knda"] };

export const SCHEDULED = ["as", "bn", "brx", "doi", "gu", "hi", "kn", "kok", "ks", "mai", "ml", "mni", "mr", "ne", "or", "pa", "sa", "sat", "sd", "ta", "te", "ur"];

// "Kannada", "ಕನ್ನಡ" -> kn, for people who write the name where the code belongs, and for language menus
const BY_NAME = new Map([["oriya", "or"], ["bengali", "bn"], ["panjabi", "pa"], ["हिंदी", "hi"], ["ಇಂಗ್ಲಿಷ್", "en"]]);
const AUTONYM = new Map([["हिंदी", "hi"]]);
for (const code of [...SCHEDULED, "en"]) {
  const own = new Intl.DisplayNames([code], { type: "language" }).of(code);
  BY_NAME.set(nameOf(code).toLowerCase(), code);
  if (own && own !== code && own.toLowerCase() !== nameOf(code).toLowerCase()) { BY_NAME.set(own.toLowerCase(), code); AUTONYM.set(own.normalize("NFC"), code); }
}

const cache = new Map();
// -> { primary, scripts } for a code that software can use as written, otherwise null
function read(tag) {
  const t = String(tag ?? "").trim();
  if (!t) return null;
  if (cache.has(t)) return cache.get(t);
  let out = null;
  try {
    const primary = t.split("-")[0].toLowerCase();
    const canon = Intl.getCanonicalLocales(t)[0].split("-")[0];
    const { script } = new Intl.Locale(t).maximize();
    // "kan" and "hin" are library codes; the web standard is the two-letter form, and browsers do not translate one to the other
    if (script && !(primary.length === 3 && canon.length === 2)) {
      const explicit = new Intl.Locale(t).script;
      out = { primary, scripts: new Set(explicit ? [explicit] : ALSO[primary] || [script]) };
    }
  } catch { /* not a code at all */ }
  cache.set(t, out);
  return out;
}

export const usable = (tag) => read(tag) !== null;
export const primary = (tag) => read(tag)?.primary ?? null;
export const accepts = (tag, script) => read(tag)?.scripts.has(script) ?? false;

// The usable code someone probably meant, or null
export function canonical(tag) {
  const t = String(tag ?? "").trim().replaceAll("_", "-");
  if (!t) return null;
  if (BY_NAME.has(t.toLowerCase())) return BY_NAME.get(t.toLowerCase());
  try { const c = Intl.getCanonicalLocales(t)[0]; return usable(c) ? c : null; } catch { return null; }
}

export function languageName(tag) {
  return nameOf(tag) || tag;
}

// Completes the sentence "This Kannada text ..."
export function explain(tag) {
  const t = String(tag ?? "").trim();
  if (!t) return "has no language set";
  if (usable(t)) return `is marked as ${nameOf(t)}`;
  return `has lang="${t}", which is not a ${canonical(t) && t.length === 3 ? "usable " : ""}language code`;
}

const ONLY = { Knda: "kn", Telu: "te", Taml: "ta", Mlym: "ml", Gujr: "gu", Guru: "pa", Orya: "or", Olck: "sat", Mtei: "mni-Mtei" };
const OPTIONS = { Deva: ["hi", "mr", "ne", "sa", "kok", "mai", "doi", "brx"], Beng: ["bn", "as", "mni"], Arab: ["ur", "ks", "sd"] };

// Everyday grammar words and endings. Words that two of these languages share are left out on purpose.
const words = (s) => new Set(s.split(" "));
const DEVA = {
  hi: { words: words("है हैं था थी थे का के की को में से पर और यह ये वह इस इसे उस नहीं भी कर कि जो अपने अपना अपनी आपके आपका आपकी लिए द्वारा गया गई गए रहा रही सकते सकता सकती होगा होगी करना करने किया"), ends: /(?:ें|ों|ाएं|ाएँ|िए|इए)$/ },
  mr: { words: words("आहे आहेत नाही नाहीत आणि किंवा हे ते ती तो तुम्ही तुमच्या तुमचे तुमची तुमचा आपल्या करा असेल असल्यास झाले झाली केले केली होते येथे"), ends: /(?:च्या|साठी|मध्ये|ांना|ण्यात|ण्याची|ण्याचा|ण्याचे|ातील|ावर|ासह|ाचे|ांचे|ांची)$/ },
  ne: { words: words("छ छन् छैन यो र हुन्छ भएको गर्न गर्ने गर्नुहोस् पनि भने तपाईं तपाईंको तपाईँको नयाँ हुनेछ"), ends: /(?:हरू|हरु|लाई|हरूको|हरूका|हरूमा|नुहोस्|नेछ)$/ },
};

function guessDeva(text) {
  const score = { hi: 0, mr: 0, ne: 0 };
  for (const w of text.match(/[\p{Script=Devanagari}\u200c\u200d]+/gu) || []) {
    for (const l in DEVA) if (DEVA[l].words.has(w) || DEVA[l].ends.test(w)) score[l]++;
    if (w.includes("ळ")) score.mr++; // everyday letter in Marathi, not used in standard Hindi or Nepali
  }
  const [first, second] = Object.entries(score).sort((a, b) => b[1] - a[1]);
  return first[1] > second[1] * 2 ? first[0] : null;
}
function guessBeng(text) {
  if (/[\u09F0\u09F1]/.test(text)) return "as"; // the letters ৰ and ৱ
  return text.includes("\u09B0") || (text.match(/\p{L}/gu) || []).length >= 20 ? "bn" : null;
}
function guessArab(text) {
  if (/[\u0680\u067A\u067D\u0683\u0684\u068A\u068C\u068D\u06A6\u06AA\u06B1\u06B3\u06BB]/.test(text)) return "sd";
  if (/[\u0672\u0673\u0620\u06C4]/.test(text)) return "ks";
  return /[\u0679\u0688\u0691\u06BA\u06C1\u06D2]/.test(text) ? "ur" : null;
}

// -> { lang, sure, options }. lang is null when the text could be several languages: ask, do not guess.
export function guess(script, text) {
  if (ONLY[script]) return { lang: ONLY[script], sure: true, options: [ONLY[script]] };
  const lang = AUTONYM.get(text.trim().normalize("NFC")) ?? { Deva: guessDeva, Beng: guessBeng, Arab: guessArab }[script]?.(text) ?? null;
  return { lang, sure: lang !== null, options: lang ? [lang] : OPTIONS[script] || [] };
}
export const isAutonym = (text) => AUTONYM.has(text.trim().normalize("NFC"));
export const scriptName = (script) => SCRIPTS[script].replace("_", " ");

const GRAMMAR = words("the of and to in is for on with by at from this that are be as or an it its will not has have was were which your you we our all any may shall can");
export function looksEnglish(text) {
  const list = text.toLowerCase().match(/\p{L}+/gu) || [];
  const hits = list.filter((w) => GRAMMAR.has(w));
  return new Set(hits).size >= 2 && hits.length >= list.length * 0.15;
}
