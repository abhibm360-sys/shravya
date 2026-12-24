import { test } from "node:test";
import assert from "node:assert/strict";
import { plan } from "../src/plan.js";

const need = { kn: { lang: "kn", script: "Knda" }, hi: { lang: "hi", script: "Deva" }, en: { lang: "en", script: "Latn" } };
const n = (o = {}) => ({ lang: undefined, canSet: true, own: [], texts: [], kids: [], ...o });
const t = (langs, canWrap = true) => ({ needs: langs.map((l) => need[l]), canWrap });

test("one wrong root is one edit however many children it has", () => {
  const root = n({ lang: "en", kids: Array.from({ length: 40 }, () => n({ texts: [t(["kn"])] })) });
  const p = plan(root);
  assert.equal(p.cost, 1);
  assert.deepEqual(p.edits.map((e) => [e.node === root, e.type, e.lang]), [[true, "set", "kn"]]);
});

test("a mostly Kannada page flips the root and marks the few English parts", () => {
  const en = [n({ texts: [t(["en"])] }), n({ texts: [t(["en"])] })];
  const p = plan(n({ lang: "en", kids: [...Array.from({ length: 9 }, () => n({ texts: [t(["kn"])] })), ...en] }));
  assert.equal(p.cost, 3);
  assert.deepEqual(p.edits.map((e) => e.lang).sort(), ["en", "en", "kn"]);
});

test("a mostly English page keeps its root", () => {
  const p = plan(n({ lang: "en", kids: [...Array.from({ length: 9 }, () => n({ texts: [t(["en"])] })), n({ texts: [t(["kn"])] })] }));
  assert.equal(p.cost, 1);
  assert.equal(p.edits[0].lang, "kn");
});

test("mixed text is wrapped, and counted as unfixable where wrapping is impossible", () => {
  assert.equal(plan(n({ lang: "en", texts: [t(["en", "kn", "en"])] })).edits[0].type, "wrap");
  const p = plan(n({ lang: "en", texts: [t(["en", "kn", "en"], false)] }));
  assert.equal(p.unfixable, 1);
  assert.deepEqual(p.edits, []);
});

// The planner promises the FEWEST edits. Check that against trying every possibility on random small trees.
function rng(seed) { return () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; }
function randomTree(r, depth) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const langs = ["kn", "hi", "en"];
  return n({
    lang: pick([undefined, undefined, undefined, "en", "kn", null]), canSet: r() > 0.15,
    own: r() > 0.8 ? [need[pick(langs)]] : [],
    texts: Array.from({ length: Math.floor(r() * 2.4) }, () => t(Array.from({ length: 1 + Math.floor(r() * 2) }, () => pick(langs)), r() > 0.25)),
    kids: depth ? Array.from({ length: Math.floor(r() * 2.7) }, () => randomTree(r, depth - 1)) : [],
  });
}
const all = (node) => [node, ...node.kids.flatMap(all)];
function brute(root) {
  const nodes = all(root);
  let best = Infinity;
  const choice = new Map();
  const cost = (node, inherited) => {
    const set = choice.get(node);
    const ctx = set ?? (node.lang === undefined ? inherited : node.lang);
    let c = set ? 1 : 0;
    const miss = (x) => ctx !== x.lang;
    c += node.own.filter(miss).length * 1000;
    for (const x of node.texts) c += x.needs.filter(miss).length * (x.canWrap ? 1 : 1000);
    for (const k of node.kids) c += cost(k, ctx);
    return c;
  };
  const go = (i) => {
    if (i === nodes.length) { best = Math.min(best, cost(root, null)); return; }
    choice.delete(nodes[i]); go(i + 1);
    if (nodes[i].canSet) for (const l of ["kn", "hi", "en"]) { choice.set(nodes[i], l); go(i + 1); }
    choice.delete(nodes[i]);
  };
  go(0);
  return best;
}

test("never uses more edits than an exhaustive search (400 random trees)", () => {
  const r = rng(20261225);
  let checked = 0;
  while (checked < 400) {
    const tree = randomTree(r, 2);
    if (all(tree).length > 6) continue;
    const p = plan(tree);
    assert.equal(p.cost, brute(tree), JSON.stringify(tree));
    assert.equal(p.cost, p.edits.length + p.unfixable * 1000);
    checked++;
  }
});
