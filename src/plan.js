// Finds the fewest edits that put every piece of text under the right language.
//
// Input is a small tree: { lang, canSet, own, texts, kids }
//   lang    undefined = no lang attribute, null = an unusable one, string = the current code
//   canSet  whether a lang attribute can be written on this element
//   own     needs of the element's own attributes (alt, title, placeholder ...)
//   texts   [{ needs, canWrap }], one entry per text node; a need is { lang, script, size? }
// Each element either keeps the language it has or gets a new one (1 edit). Text that still differs is
// wrapped in a <span lang> (1 edit), or counted as unfixable where HTML allows no wrapping.
import { accepts, primary } from "./language.js";

// Weights keep the priorities strictly in order: lose nothing, then few edits, then attributes over spans.
const LOST = 1e11, LOST_CORRECT = 10, EDIT = 1e6, WRAP = 1;

export const fits = (ctx, need) => primary(ctx) === primary(need.lang) && accepts(ctx, need.script);

export function plan(root) {
  const langs = [];
  const memo = new Map();
  const size = {}; // how much text needs each language, to know the page's main one
  (function collect(n) {
    memo.set(n, new Map());
    for (const need of [...n.own, ...n.texts.flatMap((t) => t.needs)]) {
      if (!langs.includes(need.lang)) langs.push(need.lang);
      size[need.lang] = (size[need.lang] || 0) + (need.size ?? 1);
    }
    n.kids.forEach(collect);
  })(root);

  const total = Object.values(size).reduce((a, b) => a + b, 0);
  const isMain = (lang) => size[lang] * 2 > total;

  const lost = (need) => LOST + (need.kept ? LOST_CORRECT : 0);
  const inside = (n, ctx) => {
    let c = 0;
    for (const need of n.own) if (!fits(ctx, need)) c += lost(need);
    for (const t of n.texts) for (const need of t.needs) if (!fits(ctx, need)) c += t.canWrap ? EDIT + WRAP : lost(need);
    for (const k of n.kids) c += best(k, ctx).cost;
    return c;
  };
  function best(n, inherited) {
    const seen = memo.get(n);
    if (seen.has(inherited)) return seen.get(inherited);
    const keep = n.lang === undefined ? inherited : n.lang;
    let out = { cost: inside(n, keep), ctx: keep, set: null };
    if (out.cost > 0 && n.canSet) for (const lang of langs) {
      const cost = EDIT + inside(n, lang);
      // On a tie the edit goes on the innermost element, except that the page's main language goes on the root
      if (cost < out.cost || (cost === out.cost && n === root && !out.set && isMain(lang))) out = { cost, ctx: lang, set: lang };
    }
    seen.set(inherited, out);
    return out;
  }

  const edits = [], missed = [];
  (function apply(n, inherited, parentEdit) {
    const { ctx, set } = best(n, inherited);
    let by = n.lang === undefined ? parentEdit : null;
    if (set) edits.push(by = { type: "set", node: n, lang: set, covers: [], parent: parentEdit });
    const settle = (need, t) => {
      if (fits(ctx, need)) by?.covers.push(need);
      else if (t?.canWrap) edits.push({ type: "wrap", node: n, lang: need.lang, text: t, covers: [need], parent: by });
      else missed.push(need);
    };
    n.own.forEach((need) => settle(need));
    n.texts.forEach((t) => t.needs.forEach((need) => settle(need, t)));
    n.kids.forEach((k) => apply(k, ctx, by));
  })(root, null, null);
  return { cost: edits.length + missed.length * 1000, edits, missed, unfixable: missed.length };
}
