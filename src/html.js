// The parse5 adapter: reads an HTML string, and writes repairs back into that string at exact positions,
// so everything except lang attributes and <span lang> wrappers stays byte for byte as it was.
import { parse, parseFragment } from "parse5";

const XHTML = "http://www.w3.org/1999/xhtml";
const isElement = (n) => n.tagName !== undefined;
const isText = (n) => n.nodeName === "#text";
const attr = (el, name) => el.attrs.find((a) => a.name === name)?.value ?? null;
const startTag = (el) => el.sourceCodeLocation && (el.sourceCodeLocation.startTag || el.sourceCodeLocation);

export function load(html) {
  const doc = parse(html, { sourceCodeLocationInfo: true });
  const root = doc.childNodes.find((n) => n.tagName === "html");
  for (let level = [root], depth = 0; level.length; depth++) {
    if (depth > 1000) throw new RangeError("the page is nested more than 1,000 levels deep (browsers stop at 512)");
    level = level.flatMap((n) => n.childNodes || []);
  }
  // Misnested tags make the parser copy an element; one start tag then serves several, so it must not be edited
  const uses = new Map(), sheets = [];
  (function scan(n) {
    if (isElement(n) && startTag(n)) uses.set(startTag(n).startOffset, (uses.get(startTag(n).startOffset) || 0) + 1);
    if (n.tagName === "style") sheets.push(n.childNodes.map((c) => c.value).join(""));
    (n.childNodes || []).forEach(scan);
  })(root);
  const fonts = fontRules(sheets.join("\n"));
  const starts = [0];
  for (let i = html.indexOf("\n"); i >= 0; i = html.indexOf("\n", i + 1)) starts.push(i + 1);
  const place = (offset) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= offset) lo = mid; else hi = mid - 1; }
    return { line: lo + 1, col: offset - starts[lo] + 1 };
  };
  const api = {
    isElement, isText, attr,
    tag: (el) => el.tagName.toLowerCase(),
    isHtml: (el) => el.namespaceURI === XHTML,
    children: (el) => el.childNodes,
    text: (n) => n.value,
    font: (el) => declaredFont(el, fonts),
    canSet: (el) => Boolean(startTag(el)) && uses.get(startTag(el).startOffset) === 1,
    canWrap: (n) => offsets(html, n) !== null,
    place: (node, textNode, at) => {
      const o = textNode && offsets(html, textNode);
      if (o) return place(o[at]);
      for (let n = node; n; n = n.parent) if (startTag(n.el)) return place(startTag(n.el).startOffset);
      return { line: 1, col: 1 };
    },
  };
  return { root, api };
}

// Character positions of a text node's value in the source, allowing for &amp; and Windows line endings.
// null when the two do not line up exactly; such text is then left alone.
const memo = new WeakMap();
function offsets(html, node) {
  if (memo.has(node)) return memo.get(node);
  const loc = node.sourceCodeLocation;
  let map = null;
  if (loc) {
    const raw = html.slice(loc.startOffset, loc.endOffset);
    map = [];
    let value = "", i = 0;
    while (i < raw.length) {
      let step = 1, out = raw[i];
      if (raw[i] === "&") {
        const m = /^&(?:#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);?/i.exec(raw.slice(i, i + 40));
        if (m) { const t = parseFragment(m[0]).childNodes[0]?.value; if (t && t !== m[0]) { step = m[0].length; out = t; } }
      } else if (raw[i] === "\r") { out = "\n"; step = raw[i + 1] === "\n" ? 2 : 1; }
      for (let k = 0; k < out.length; k++) map.push(loc.startOffset + i);
      value += out;
      i += step;
    }
    map.push(loc.endOffset);
    if (value !== node.value) map = null;
  }
  memo.set(node, map);
  return map;
}

// Enough CSS to know which font an element was given: style="", <font face>, and simple rules in <style>.
// Fonts named in external stylesheets are not visible here; the browser version sees them all.
const familyIn = (css) => {
  const d = [...css.matchAll(/(?:^|[;{\s])font(-family)?\s*:\s*([^;}]+)/gi)].at(-1);
  if (!d) return null;
  if (d[1]) return d[2].trim();
  const m = /(?:^|\s)[\d.]+(?:px|pt|em|rem|%|ex|ch|vw|vh)(?:\s*\/\s*[\w.%]+)?\s+(.+)$/i.exec(d[2].trim());
  return m ? m[1] : null;
};
function fontRules(css) {
  const out = [];
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const family = familyIn(m[2]);
    if (!family || m[1].trim().startsWith("@")) continue;
    for (const sel of m[1].split(",")) {
      const last = /^(?:(?:.*[\s>+~])?)([a-z][\w-]*|\*)?((?:[.#][\w-]+)*)$/i.exec(sel.trim());
      if (!last || (!last[1] && !last[2])) continue;
      const parts = last[2].match(/[.#][\w-]+/g) || [];
      out.push({ family, tag: last[1] && last[1] !== "*" ? last[1].toLowerCase() : null, ids: parts.filter((p) => p[0] === "#").map((p) => p.slice(1)), classes: parts.filter((p) => p[0] === ".").map((p) => p.slice(1)) });
    }
  }
  return out;
}
function declaredFont(el, rules) {
  const inline = familyIn(attr(el, "style") || "");
  if (inline) return inline;
  const classes = (attr(el, "class") || "").split(/\s+/), id = attr(el, "id"), tag = el.tagName.toLowerCase();
  const hits = rules.filter((r) => (!r.tag || r.tag === tag) && r.ids.every((i) => i === id) && r.classes.every((c) => classes.includes(c)));
  const weight = (r) => r.ids.length * 100 + r.classes.length * 10 + (r.tag ? 1 : 0);
  if (hits.length) return hits.reduce((a, b) => (weight(b) >= weight(a) ? b : a)).family;
  return tag === "font" ? attr(el, "face") : null;
}

export function applyEdits(html, edits) {
  const inserts = []; // { at, end, text }; edits come in reading order, and the sort below keeps it where two meet
  for (const e of edits) {
    if (e.type === "set") {
      const el = e.node.el, tag = startTag(el), old = (el.sourceCodeLocation.startTag?.attrs || el.sourceCodeLocation.attrs)?.lang;
      if (old) inserts.push({ at: old.startOffset, end: old.endOffset, text: `lang="${e.lang}"` });
      else { const at = tag.startOffset + 1 + el.tagName.length; inserts.push({ at, end: at, text: ` lang="${e.lang}"` }); }
    } else {
      const { run, piece } = e.covers[0], o = offsets(html, piece.textNode);
      inserts.push({ at: o[run.start], end: o[run.start], text: `<span lang="${e.lang}">` }, { at: o[run.end], end: o[run.end], text: "</span>" });
    }
  }
  inserts.sort((a, b) => a.at - b.at);
  let out = "", from = 0;
  for (const i of inserts) { out += html.slice(from, i.at) + i.text; from = i.end; }
  return out + html.slice(from);
}

// What a reader sees, for checking that a repair changed none of it
export function visibleText(html) {
  const out = [];
  (function walk(n) { if (isText(n)) out.push(n.value); (n.childNodes || []).forEach(walk); if (n.content) walk(n.content); })(parse(html));
  return out.join("");
}
