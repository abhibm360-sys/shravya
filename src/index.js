import { applyEdits, load, visibleText } from "./html.js";
import { examine } from "./rules.js";

const tidy = ({ node, nodes, ...f }) => f; // no parser internals in the result

// -> { findings, summary }
export function check(html, options) {
  const { root, api } = load(String(html));
  const { findings, summary } = examine(root, api, options);
  return { findings: findings.map(tidy), summary };
}

// -> { html, edits, left }: the repaired page, what was done, and what still needs a person
export function fix(html, options) {
  html = String(html);
  const { root, api } = load(html);
  const { edits } = examine(root, api, options);
  const out = applyEdits(html, edits);
  if (visibleText(out) !== visibleText(html)) throw new Error("Repair stopped: it would have changed the visible text. Please report this page.");
  return { html: out, edits: edits.map((e) => ({ type: e.type, lang: e.lang, tag: e.node.tag })), left: check(out, options).findings };
}
