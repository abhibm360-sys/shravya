import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "parse5";
import { check, fix } from "../src/index.js";

const page = (body, { lang = ' lang="en"', head = "" } = {}) => `<!doctype html>\n<html${lang}>\n<head><meta charset="utf-8">${head}</head>\n<body>\n${body}\n</body>\n</html>\n`;
const text = (html) => { const out = []; (function walk(n) { if (n.nodeName === "#text") out.push(n.value); (n.childNodes || []).forEach(walk); if (n.content) walk(n.content); })(parse(html)); return out.join(""); };
// What a repair may touch: lang attributes and <span lang> wrappers. Everything else must stay byte for byte.
const bare = (html) => html.replace(/<span lang="[^"]*">/g, "").replace(/<\/span>/g, "").replace(/\s+lang(=("[^"]*"|'[^']*'|[^\s>]*))?(?=[\s>/])/g, "");

test("the page language is corrected in place", () => {
  const html = page("<p>ಕಚೇರಿ ಸಮಯ</p>");
  assert.equal(fix(html).html, html.replace('lang="en"', 'lang="kn"'));
});

test("a missing lang attribute is added", () => {
  const html = page("<p>అసుపత్రి సమయాలు</p>", { lang: "" });
  assert.equal(fix(html).html, html.replace("<html>", '<html lang="te">'));
});

test("one phrase inside an English sentence is wrapped, nothing else moves", () => {
  const html = page("<p>The slogan <i>x</i> is &amp; stays ಸತ್ಯಮೇವ ಜಯತೇ in Kannada letters.</p>");
  assert.equal(fix(html).html, html.replace("ಸತ್ಯಮೇವ ಜಯತೇ", '<span lang="kn">ಸತ್ಯಮೇವ ಜಯತೇ</span>'));
});

test("text written as character references is wrapped at the right place", () => {
  const html = page("<p>Say &#3240;&#3246;&#3256;&#3277;&#3221;&#3262;&#3248; to everyone who visits.</p>");
  assert.equal(fix(html).html, html.replace(/((&#\d+;)+)/, '<span lang="kn">$1</span>'));
});

test("two languages touching without a space get two marks, in order", () => {
  const html = page("<p>Both names ಕನ್ನಡతెలుగు are used in this English sentence.</p>");
  assert.equal(fix(html).html, html.replace("ಕನ್ನಡతెలుగు", '<span lang="kn">ಕನ್ನಡ</span><span lang="te">తెలుగు</span>'));
});

test("attributes, unquoted values, single quotes and self-closing tags are handled", () => {
  for (const [body, want] of [
    [`<img src=a.png alt="ಲಾಂಛನ"/>`, `<img lang="kn" src=a.png alt="ಲಾಂಛನ"/>`],
    [`<p lang=ka>ಕನ್ನಡ ಸುದ್ದಿ</p>`, `<p lang="kn">ಕನ್ನಡ ಸುದ್ದಿ</p>`],
    [`<p LANG='kan'>ಕನ್ನಡ ಸುದ್ದಿ</p>`, `<p lang="kn">ಕನ್ನಡ ಸುದ್ದಿ</p>`],
    [`<p class="a"\n   id=b>ಕನ್ನಡ ಸುದ್ದಿ</p>`, `<p lang="kn" class="a"\n   id=b>ಕನ್ನಡ ಸುದ್ದಿ</p>`],
  ]) {
    const html = page(`<p>This page is in English for all visitors.</p>${body}`);
    assert.equal(fix(html).html, html.replace(body, want), body);
  }
});

test("Windows line endings survive", () => {
  const html = page("<p>One line of English.\r\nಕನ್ನಡ ಸುದ್ದಿ\r\nand English again.</p>").replace(/(?<!\r)\n/g, "\r\n");
  const out = fix(html).html;
  assert.equal(out, html.replace("ಕನ್ನಡ ಸುದ್ದಿ", '<span lang="kn">ಕನ್ನಡ ಸುದ್ದಿ</span>'));
});

test("what cannot be repaired is still reported afterwards", () => {
  const html = page(`<p><font face="Kruti Dev 010">Hkkjr ljdkj</font></p><p>ಕನ್ನಡ</p><p>Office of the district education officer.</p>`);
  const { left } = fix(html);
  assert.deepEqual(left.map((f) => f.rule), ["legacy-font"]);
});

// Random pages built from real words in many languages. Four promises must hold on every one of them.
const WORDS = { kn: ["ಕಚೇರಿ", "ಸಮಯ", "ಸೂಚನೆ", "ಸಾರ್ವಜನಿಕ"], te: ["కార్యాలయం", "సమయం", "సూచన"], ta: ["அலுவலகம்", "நேரம்"], ml: ["സമയം", "അറിയിപ്പ്"], or: ["ସୂଚନା", "ସମୟ"],
  en: ["office", "notice", "of the", "and", "for public"], hi: ["यह सूचना सभी के लिए है", "कार्यालय का समय"] };
function rng(seed) { return () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; }
function randomPage(r) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const lang = () => pick(["", "", "", ' lang="en"', ' lang="kn"', " lang='ka'", " lang=hi", ' lang="kan"', ' lang=""', ' lang="kannada"']);
  const words = () => Array.from({ length: 1 + Math.floor(r() * 4) }, () => pick(WORDS[pick(Object.keys(WORDS))])).join(pick([" ", " &amp; ", ", ", "\n", " <br> ", " 12 "]));
  const el = (d) => { const tag = pick(["p", "div", "em", "li", "b", "a href=x", "td", "h2", "button"]); const name = tag.split(" ")[0];
    return `<${tag}${lang()}${r() > 0.85 ? ` title="${words().replace(/<br>/g, "")}"` : ""}>${r() > 0.3 ? words() : ""}${d ? Array.from({ length: Math.floor(r() * 3) }, () => el(d - 1)).join(r() > 0.5 ? " " : words()) : ""}</${name}>`; };
  return `<!doctype html><html${lang()}><head><title>${words().replace(/<br>/g, "")}</title></head><body>${Array.from({ length: 1 + Math.floor(r() * 4) }, () => el(3)).join("\n")}</body></html>`;
}

test("on 1,500 random pages: text unchanged, only lang touched, nothing fixable left, second run changes nothing", () => {
  const r = rng(7);
  let edits = 0, unfixable = 0;
  for (let i = 0; i < 1500; i++) {
    const html = randomPage(r);
    const one = fix(html, { assume: { Deva: "hi" } });
    assert.equal(text(one.html), text(html), `text changed on page ${i}`);
    assert.equal(bare(one.html), bare(html), `more than lang changed on page ${i}`);
    assert.deepEqual(one.left.filter((f) => f.rule === "lang" && f.fix), [], `fixable problem left on page ${i}\n${html}\n${one.html}`);
    assert.equal(fix(one.html, { assume: { Deva: "hi" } }).html, one.html, `second run changed page ${i}\n${one.html}`);
    edits += one.edits.length; unfixable += one.left.length;
  }
  assert.ok(edits > 1500, `the test pages must need real work (${edits} edits, ${unfixable} left)`);
});
