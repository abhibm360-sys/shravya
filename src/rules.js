// Turns the pieces of a page into findings.
import { accepts, canonical, explain, guess, isAutonym, isIndianTag, languageName, looksEnglish, scriptName } from "./language.js";
import { legacyFont, legacyText } from "./legacy.js";
import { vagueLink } from "./links.js";
import { plan } from "./plan.js";
import { read, selector } from "./tree.js";

const WHERE = { alt: "alt text", title: "title attribute", value: "button text", label: "label", placeholder: "placeholder" };
const wordsIn = (s) => (s.match(/\p{L}+/gu) || []).length;
const clip = (s) => { const t = s.replace(/\s+/g, " ").trim(); return t.length > 60 ? t.slice(0, 57) + "..." : t; };

// assume: { Deva: "hi" } names the language of a script when the text itself does not settle it
export function examine(rootEl, api, { assume = {} } = {}) {
  const { root, pieces, links } = read(rootEl, api);
  const findings = [];
  if (!root) return { findings, edits: [], summary: { indianPieces: 0, mismarked: 0, errors: 0, warnings: 0 } };

  // 1. Legacy fonts first: that text is not English, whatever its letters look like
  const legacy = new Map();
  for (const p of pieces) {
    if (p.runs.some((r) => r.script !== "Latn")) continue;
    const font = legacyFont(p.font);
    const hit = font && !looksEnglish(p.text) ? { rule: "legacy-font", key: font.font, ...font } : (() => {
      const t = !p.code && legacyText(p.text);
      return t && { rule: "legacy-text", key: t.encoding, ...t };
    })();
    if (!hit) continue;
    p.legacy = true;
    const k = `${hit.rule} ${hit.key}`;
    if (!legacy.has(k)) legacy.set(k, { hit, first: p, nodes: [] });
    legacy.get(k).nodes.push(p.node.el);
  }

  // 2. Which language does each run of text need?
  let flagged = []; // runs in the wrong language, in document order
  for (const p of pieces) {
    if (p.legacy) continue;
    const mixed = p.runs.some((r) => r.script !== "Latn");
    for (const r of p.runs) {
      const text = p.text.slice(r.start, r.end);
      const need = { script: r.script, run: r, piece: p, text, size: (text.match(/\p{L}/gu) || []).length };
      if (r.script !== "Latn") {
        if (accepts(p.written, r.script)) { p.owner.push({ ...need, lang: p.written, kept: true }); continue; }
        need.indian = true;
      } else if (accepts(p.written, "Latn")) {
        if (!mixed || wordsIn(text) >= 4) p.owner.push({ ...need, lang: p.written, kept: true });
        continue;
      } else if (wordsIn(text) < 5 || !looksEnglish(text)) continue; // names and short labels: no opinion
      flagged.push(need);
    }
  }
  // English without a language matters only where it stands next to Indian text; other checkers cover the rest
  if (!flagged.some((n) => n.indian)) flagged = flagged.filter((n) => isIndianTag(n.piece.written));
  const same = {}; // all mismarked text of one script, to settle short labels by the rest of the page
  for (const n of flagged) if (n.indian && !isAutonym(n.text)) same[n.script] = `${same[n.script] || ""} ${n.text}`;
  const pageGuess = {};
  for (const n of flagged) {
    if (!n.indian) { const c = canonical(n.piece.written); n.lang = c && accepts(c, "Latn") ? c : "en"; }
    else {
      const whole = (pageGuess[n.script] ??= guess(n.script, same[n.script] || ""));
      n.lang = (isAutonym(n.text) && guess(n.script, n.text).lang) || assume[n.script] || guess(n.script, n.text).lang || whole.lang;
      n.options = whole.options;
    }
    if (n.lang) n.piece.owner.push(n);
  }
  // Runs were added correct-first; the planner and the repair want them in reading order
  for (const p of pieces) p.owner.sort((a, b) => (a.piece === b.piece ? a.run.start - b.run.start : 0));

  const at = (node, textNode, offset) => ({ selector: selector(node), ...api.place(node, textNode, offset) });
  const say = (need) => `${need.indian ? (need.lang ? languageName(need.lang) : scriptName(need.script)) : "English"} ${need.piece.attr ? WHERE[need.piece.attr] || need.piece.attr : "text"} ${explain(need.piece.written)}`;

  // 3. The fewest edits that put it right. Each edit is one finding, however much text it covers.
  let edits = [];
  if (flagged.some((n) => n.lang)) {
    const p = plan(root);
    edits = p.edits;
    for (const e of edits) {
      const bad = e.covers.filter((n) => !n.kept);
      if (!bad.length) continue;
      const first = bad.find((n) => n.indian) || bad[0];
      // Text that was right before and has to be marked once the language around it changes
      const extra = edits.filter((x) => x.parent === e && x.covers.every((n) => n.kept));
      const target = e.type === "wrap" ? `Put <span lang="${e.lang}"> around it.` : `Set lang="${e.lang}" on <${e.node.tag}>.`;
      findings.push({
        rule: "lang", level: bad.some((n) => n.indian) ? "error" : "warning", wcag: e.type === "set" && e.node === root ? "3.1.1" : "3.1.2",
        message: `${say(first)}. ${target}${extra.length ? ` Then mark the ${extra.length === 1 ? "part" : `${extra.length} parts`} still in ${[...new Set(extra.map((x) => `${languageName(x.lang)} (${x.lang})`))].join(" and ")}.` : ""}`,
        text: clip(first.text), covers: bad.length,
        fix: { type: e.type, lang: e.lang, ...(e.type === "set" ? { from: first.piece.written } : { text: first.text }) },
        ...at(e.node, e.type === "wrap" ? first.piece.textNode : null, first.run.start), node: e.node.el, nodes: bad.map((n) => n.piece.node.el),
      });
    }
    for (const n of p.missed.filter((n) => !n.kept)) findings.push({
      rule: "lang", level: n.indian ? "error" : "warning", wcag: "3.1.2", text: clip(n.text), covers: 1, fix: null,
      message: `${say(n)}, next to text in another language inside ${n.piece.attr ? `${/^[aeio]/.test(n.piece.attr) ? "an" : "a"} ${n.piece.attr} attribute` : `<${n.piece.node.tag}>`}. HTML cannot mark part of it: write it in one language.`,
      ...at(n.piece.node, null, 0), node: n.piece.node.el, nodes: [n.piece.node.el],
    });
  }
  for (const script of new Set(flagged.filter((n) => !n.lang).map((n) => n.script))) {
    const group = flagged.filter((n) => !n.lang && n.script === script);
    const names = group[0].options.slice(0, 3).map(languageName);
    findings.push({
      rule: "lang", level: "error", wcag: "3.1.2", text: clip(group[0].text), covers: group.length, fix: null,
      message: `${say(group[0])}. Is it ${names.slice(0, -1).join(", ")} or ${names.at(-1)}? Too little text to tell: say which with --assume ${script}=${group[0].options[0]}.`,
      ...at(group[0].piece.node, group[0].piece.textNode, group[0].run.start), node: group[0].piece.node.el, nodes: group.map((n) => n.piece.node.el),
    });
  }

  for (const { hit, first, nodes } of legacy.values()) findings.push({
    rule: hit.rule, level: hit.rule === "legacy-font" ? "error" : "warning", wcag: null, text: clip(first.text), covers: nodes.length, fix: null, font: hit.font,
    message: hit.rule === "legacy-font"
      ? `Text in ${hit.font}, a pre-Unicode font: it is stored as "${clip(first.text)}", which no voice or search box can read. Convert it to Unicode ${scriptName(hit.script)}.`
      : `This looks like ${scriptName(hit.script)} typed in a pre-Unicode font (${hit.encoding}). Convert it to Unicode.`,
    ...at(first.node, first.textNode, first.runs[0].start), node: first.node.el, nodes,
  });

  for (const l of links) {
    const hit = vagueLink(l.name);
    if (hit) findings.push({ rule: "vague-link", level: "warning", wcag: "2.4.4", text: clip(l.name), covers: 1, fix: null,
      message: `The link is called "${clip(l.name)}". Name the thing it opens.`, ...at(l.node, null, 0), node: l.node.el, nodes: [l.node.el] });
  }

  findings.sort((a, b) => a.line - b.line || a.col - b.col);
  const count = (level) => findings.filter((f) => f.level === level).length;
  const wrong = new Set(flagged.filter((n) => n.indian).map((n) => n.piece));
  return { findings, edits, summary: { indianPieces: pieces.filter((p) => p.runs.some((r) => r.script !== "Latn")).length, mismarked: wrong.size, errors: count("error"), warnings: count("warning") } };
}
