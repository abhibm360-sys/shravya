// Splits text into runs of one writing system. Letters decide; spaces, digits and punctuation
// (including the danda, which Unicode files under "Common") belong to whatever surrounds them.

export const SCRIPTS = {
  Deva: "Devanagari", Beng: "Bengali", Guru: "Gurmukhi", Gujr: "Gujarati", Orya: "Oriya", Taml: "Tamil", Telu: "Telugu",
  Knda: "Kannada", Mlym: "Malayalam", Arab: "Arabic", Olck: "Ol_Chiki", Mtei: "Meetei_Mayek", Latn: "Latin",
};
const RUN = new RegExp(Object.entries(SCRIPTS).map(([code, name]) => `(?<${code}>\\p{Script=${name}}+)`).join("|"), "gu");
const LETTER = /\p{L}/u;

// -> [{ script, start, end }], offsets in UTF-16 units, ready for text.slice(start, end)
export function runs(text) {
  const out = [];
  for (const m of String(text ?? "").matchAll(RUN)) {
    if (!LETTER.test(m[0])) continue; // digits or loose marks only
    const script = Object.keys(m.groups).find((k) => m.groups[k] !== undefined);
    const end = m.index + m[0].length;
    const last = out.at(-1);
    if (last?.script === script && !LETTER.test(text.slice(last.end, m.index))) last.end = end;
    else out.push({ script, start: m.index, end });
  }
  return out;
}
