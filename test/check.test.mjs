import { test } from "node:test";
import assert from "node:assert/strict";
import { check } from "../src/index.js";

const page = (body, { lang = ' lang="en"', head = "" } = {}) => `<!doctype html>\n<html${lang}>\n<head><meta charset="utf-8">${head}</head>\n<body>\n${body}\n</body>\n</html>\n`;
const of = (html, rule, opts) => check(html, opts).findings.filter((f) => f.rule === rule);

test("a Kannada page left with the template's lang=en gets one finding, on <html>, not one per paragraph", () => {
  const f = of(page("<h1>ಸೂಚನೆ</h1><p>ಕಚೇರಿ ಸಮಯ: ಬೆಳಿಗ್ಗೆ 10 ರಿಂದ ಸಂಜೆ 5:30</p><p>ರಜಾದಿನಗಳಲ್ಲಿ ಮುಚ್ಚಿರುತ್ತದೆ.</p>", { head: "<title>ಸೂಚನೆ</title>" }), "lang");
  assert.equal(f.length, 1);
  assert.equal(f[0].level, "error");
  assert.equal(f[0].selector, "html");
  assert.deepEqual(f[0].fix, { type: "set", lang: "kn", from: "en" });
  assert.equal(f[0].covers, 4);
  assert.match(f[0].message, /Kannada text is marked as English/);
  assert.equal(f[0].wcag, "3.1.1");
  assert.equal(f[0].line, 2);
});

test("a language menu on an English page gets one finding per language name", () => {
  const f = of(page(`<nav><a href="/kn">ಕನ್ನಡ</a> <a href="/te">తెలుగు</a> <a href="/ta">தமிழ்</a> <a href="/en">English</a></nav><p>Welcome to the district website.</p>`), "lang");
  assert.deepEqual(f.map((x) => [x.fix.type, x.fix.lang, x.selector.split(" > ").pop()]),
    [["set", "kn", "a:nth-of-type(1)"], ["set", "te", "a:nth-of-type(2)"], ["set", "ta", "a:nth-of-type(3)"]]);
  assert.ok(f.every((x) => x.wcag === "3.1.2"));
});

test("a correct page has no findings", () => {
  const html = page(`<nav><a lang="en" href="/en">English</a> <a lang="hi" href="/hi">हिन्दी</a></nav><p>ಕರ್ನಾಟಕ ಸರ್ಕಾರದ ಅಧಿಕೃತ ಜಾಲತಾಣ. RTI ಅರ್ಜಿ, <b>e-Office</b>, Mysuru.</p><img alt="ಸರ್ಕಾರದ ಲಾಂಛನ">`, { lang: ' lang="kn"' });
  assert.deepEqual(check(html).findings, []);
});

test("wrong, old and made-up codes are explained", () => {
  assert.match(of(page("<p>ಕನ್ನಡ ಸುದ್ದಿ</p>", { lang: ' lang="ka"' }), "lang")[0].message, /marked as Georgian/);
  assert.match(of(page("<p>यह सूचना सभी के लिए है और इसे पढ़ें।</p>", { lang: ' lang="in"' }), "lang")[0].message, /marked as Indonesian/);
  assert.match(of(page("<p>ಕನ್ನಡ ಸುದ್ದಿ</p>", { lang: ' lang="kannada"' }), "lang")[0].message, /not a language code/);
  assert.match(of(page("<p>ಕನ್ನಡ ಸುದ್ದಿ</p>", { lang: "" }), "lang")[0].message, /no language set/);
});

test("alt, title, aria-label, placeholder and button text count, because they are read aloud", () => {
  const f = of(page(`<p>Pay your bill online today.</p><img src="a.png" alt="ಕರ್ನಾಟಕ ಲಾಂಛನ"><input placeholder="आपका नाम यहाँ लिखें और आगे बढ़ें"><button aria-label="మూసివేయండి">x</button><input type="submit" value="சமர்ப்பிக்கவும்">`), "lang");
  assert.deepEqual(f.map((x) => x.fix.lang), ["kn", "hi", "te", "ta"]);
  assert.match(f[0].message, /alt/);
});

test("text nobody hears is ignored", () => {
  assert.deepEqual(check(page(`<script>var a = "ಕನ್ನಡ";</script><style>/* ಕನ್ನಡ */</style><!-- ಕನ್ನಡ --><p hidden>ಕನ್ನಡ</p><p aria-hidden="true">ಕನ್ನಡ</p><template>ಕನ್ನಡ</template><noscript>ಕನ್ನಡ</noscript><input type="hidden" value="ಕನ್ನಡ"><p>Plain English text.</p>`)).findings, []);
});

test("mixed text that HTML cannot mark is reported without a false promise of a fix", () => {
  const f = of(page("<p>Hello and welcome.</p>", { head: "<title>Karnataka ಸರ್ಕಾರ news and notices for all</title>" }), "lang");
  assert.equal(f.length, 1);
  assert.equal(f[0].fix, null);
  assert.match(f[0].message, /title/);
});

test("when the language is uncertain it asks instead of guessing", () => {
  const html = page("<p>Office of the district education officer.</p><p>भारत</p><p>दिल्ली</p>");
  const f = of(html, "lang");
  assert.equal(f.length, 1);
  assert.equal(f[0].fix, null);
  assert.equal(f[0].covers, 2);
  assert.match(f[0].message, /Hindi, Marathi/);
  assert.deepEqual(of(html, "lang", { assume: { Deva: "hi" } }).map((x) => x.fix.lang), ["hi", "hi"]);
});

test("a short label takes the language of the rest of the page", () => {
  const f = of(page("<p>Office of the district education officer.</p><p>यह सूचना सभी विद्यार्थियों के लिए है और इसे ध्यान से पढ़ें।</p><p>भारत</p>"), "lang");
  assert.deepEqual(f.map((x) => x.fix.lang), ["hi", "hi"]);
});

test("English paragraphs on a page marked Hindi are a warning", () => {
  const f = of(page(`<p>यह सूचना सभी विद्यार्थियों के लिए है और इसे ध्यान से पढ़ें।</p><p>Applications are invited for the post of junior engineer in the district office.</p><p>e-Office</p>`, { lang: ' lang="hi"' }), "lang");
  assert.equal(f.length, 1);
  assert.equal(f[0].level, "warning");
  assert.deepEqual(f[0].fix, { type: "set", lang: "en", from: "hi" });
  assert.match(f[0].message, /English text is marked as Hindi/);
});

test("legacy fonts are found through font tags, inline styles, classes and inheritance", () => {
  const html = page(`<p><font face="Kruti Dev 010">Hkkjr ljdkj</font></p><div style="font-family:'Nudi 01 e'"><p>PÀ£ÁðlPÀ ¸ÀPÁðgÀ</p></div><p class="kn">¸ÀÆZÀ£É</p>`,
    { head: `<style>.kn { font-family: "BRH Kannada", serif } body { font-family: Arial }</style>` });
  const f = of(html, "legacy-font");
  assert.deepEqual(f.map((x) => x.font), ["Kruti Dev 010", "Nudi 01 e", "BRH Kannada"]);
  assert.ok(f.every((x) => x.level === "error" && x.fix === null));
  assert.match(f[0].message, /Kruti Dev/);
  assert.equal(of(html, "legacy-text").length, 0, "one problem is reported once");
});

test("Unicode text inside a legacy font tag is fine, and so is English", () => {
  const html = page(`<p lang="hi" style="font-family:'Kruti Dev 010'">यह सूचना सभी के लिए है।</p><p style="font-family:'BRH Kannada', Arial">This is the office of the commissioner and it is open.</p><p style="font-family:'Kruti Dev 010'">12-01-2027</p>`);
  assert.deepEqual(check(html).findings, []);
});

test("legacy text is found even when the font is named in a stylesheet we cannot see", () => {
  const f = of(page(`<td class="x">Hkkjr ljdkj }kjk tkjh lwpuk ds vuqlkj lHkh vH;fFkZ;ksa dks lwfpr fd;k tkrk gS</td>`), "legacy-text");
  assert.equal(f.length, 1);
  assert.equal(f[0].level, "warning");
});

test("links named 'click here' in an Indian language are reported once each", () => {
  const f = of(page(`<a href="/a">ಇಲ್ಲಿ ಕ್ಲಿಕ್ ಮಾಡಿ</a><a href="/b"><b>और पढ़ें</b></a><a href="/c" aria-label="ವೇಳಾಪಟ್ಟಿ">ಇಲ್ಲಿ</a><a name="x">ಇಲ್ಲಿ</a>`, { lang: ' lang="kn"' }), "vague-link");
  assert.equal(f.length, 2);
  assert.ok(f.every((x) => x.level === "warning" && x.wcag === "2.4.4"));
});

test("line and column point at the element in the source file", () => {
  const f = of(page(`<p>Some English words are here.</p>\n  <p>ಕನ್ನಡ ಸುದ್ದಿ</p>`), "lang")[0];
  assert.deepEqual([f.line, f.col], [6, 3]);
});

test("the summary counts how much Indian-language text carries the wrong language", () => {
  const { summary } = check(page(`<p>ಕನ್ನಡ</p><p lang="te">తెలుగు</p><p>English text only here.</p>`));
  assert.deepEqual(summary, { indianPieces: 2, mismarked: 1, errors: 1, warnings: 0 });
});

test("odd input does not crash it", () => {
  for (const html of ["", " ", "ಕನ್ನಡ", "<", "<p", "<html lang>", "<p lang='ಕನ್ನಡ'>ಕನ್ನಡ</p>", "<svg><text>ಕನ್ನಡ</text></svg>", "<table>ಕನ್ನಡ<tr><td>ಕನ್ನಡ", "\u0000ಕ\ud800"])
    assert.ok(Array.isArray(check(html).findings), html);
});

test("changing the page language says which parts must then be marked", () => {
  const f = of(page(`<nav><a href="/">Home page</a></nav><h1>ಸೂಚನೆ</h1><p>ಕಚೇರಿ ಸಮಯ</p><p>ರಜಾದಿನಗಳು</p>`), "lang");
  assert.equal(f.length, 1);
  assert.match(f[0].message, /Set lang="kn" on <html>\. Then mark the part still in English \(en\)\./);
});

test("commands and program code are not mistaken for Kruti Dev", () => {
  const code = "ls -la; fd ds dk --type f\nconst dk = ds[gS]; if (esa &amp;&amp; ls) { fd = ij; }";
  for (const tag of ["pre", "code", "kbd", "samp"]) assert.deepEqual(check(page(`<p>List the files in the folder.</p><${tag}>${code}</${tag}><${tag}><b>${code}</b></${tag}>`)).findings, [], tag);
});

test("a page without Indian text is none of its business, whatever its lang says", () => {
  for (const lang of ["", ' lang="english"', ' lang="eng"', ' lang="fr"', ' lang="en"'])
    assert.deepEqual(check(page("<p>This is the office of the commissioner and it is open all day.</p>", { lang })).findings, [], lang);
});

test("with Indian text on it, a page that sets no language is told to set one", () => {
  const f = of(page("<p>This is the office of the commissioner and it is open all day.</p><p>ಕನ್ನಡ ಸುದ್ದಿ</p>", { lang: "" }), "lang");
  assert.deepEqual(f.map((x) => [x.level, x.selector.split(" > ").pop(), x.fix.lang]), [["warning", "html", "en"], ["error", "p:nth-of-type(2)", "kn"]]);
});

test("a language menu may name languages from outside India too", () => {
  const f = of(page(`<p>This page is available in the following languages.</p><a href="/ar">العربية</a><a href="/fa">فارسی</a><a href="/ur">اردو</a>`), "lang");
  assert.deepEqual(f.map((x) => x.fix?.lang), ["ar", "fa", "ur"]);
  assert.match(of(page("<p>Office of the district education officer.</p><p>كتاب</p>"), "lang")[0].message, /Urdu, Arabic or Persian/);
});

test("work grows in step with the page: four times the rows is nowhere near sixteen times the work", () => {
  const row = "<tr><td>ಸೂಚನೆ</td><td>Notice &amp; circular</td><td><a href=x>ಇಲ್ಲಿ ನೋಡಿ</a></td></tr>";
  const cpu = (rows) => { // processor time, so a busy machine does not matter
    const html = page(`<table>${row.repeat(rows)}</table>`), t = process.cpuUsage();
    assert.equal(check(html).findings.length, 1);
    return process.cpuUsage(t).user;
  };
  cpu(2000); // warm up
  const small = cpu(2000), large = cpu(8000);
  assert.ok(large < small * 10, `${small / 1000} ms for 2,000 rows, ${large / 1000} ms for 8,000`);
});

test("very deep nesting works up to 1,000 levels and is refused in plain words beyond", () => {
  const deep = (n) => page(`${"<div>".repeat(n)}ಕನ್ನಡ${"</div>".repeat(n)}`);
  assert.equal(of(deep(990), "lang").length, 1);
  assert.throws(() => check(deep(5000)), /nested more than 1,000 levels deep/);
});
