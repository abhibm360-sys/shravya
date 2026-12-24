// Reads a page into the pieces a screen reader would speak. Works on any document through a small adapter
// ("api"), so the command line (parse5) and the browser (live DOM) share every rule.
import { runs } from "./scripts.js";
import { usable } from "./language.js";

const SILENT = new Set(["script", "style", "template", "noscript", "meta", "link", "base", "math", "canvas", "object"]);
const CLOSED = new Set(["iframe"]); // spoken by title only
const NO_WRAP = new Set(["title", "option", "textarea", "select", "optgroup", "datalist"]);
const CODE = new Set(["pre", "code", "kbd", "samp", "tt", "var"]);
const SPOKEN = ["title", "aria-label", "aria-description", "aria-placeholder", "aria-roledescription", "aria-valuetext"];

function spokenAttributes(tag, api, el) {
  const type = (api.attr(el, "type") || "").toLowerCase();
  if (tag === "img" || tag === "area") return ["alt", ...SPOKEN];
  if (tag === "input") return [...(type === "image" ? ["alt"] : []), ...(["submit", "button", "reset"].includes(type) ? ["value"] : []), "placeholder", ...SPOKEN];
  if (tag === "textarea") return ["placeholder", ...SPOKEN];
  if (tag === "option" || tag === "optgroup" || tag === "track") return ["label", ...SPOKEN];
  return SPOKEN;
}

export function read(rootEl, api) {
  const pieces = [], links = [];
  const add = (text, node, extra) => {
    const r = runs(text);
    if (r.length) pieces.push({ text, runs: r, node, ...extra });
  };
  function walk(el, parent, ctx) {
    const tag = api.tag(el);
    const type = (api.attr(el, "type") || "").toLowerCase();
    const hidden = api.attr(el, "hidden");
    if (SILENT.has(tag) || api.attr(el, "aria-hidden") === "true" || (hidden !== null && hidden !== "until-found") || (tag === "input" && type === "hidden") || api.invisible?.(el)) return null;
    const attr = api.attr(el, "lang");
    const written = attr === null ? ctx.written : attr.trim();
    const node = { el, tag, parent, lang: attr === null ? undefined : usable(attr) ? attr.trim() : null, canSet: api.canSet(el), own: [], texts: [], kids: [] };
    const here = { written, font: api.font(el) ?? ctx.font, canWrap: ctx.canWrap && !NO_WRAP.has(tag) && api.isHtml(el), code: ctx.code || CODE.has(tag) };
    for (const name of spokenAttributes(tag, api, el)) {
      const v = api.attr(el, name);
      if (v) add(v, node, { attr: name, written, font: null, owner: node.own });
    }
    if (!CLOSED.has(tag)) for (const child of api.children(el)) {
      if (api.isText(child)) {
        const slot = { needs: [], get canWrap() { return here.canWrap && api.canWrap(child); }, textNode: child };
        node.texts.push(slot);
        add(api.text(child), node, { textNode: child, written, font: here.font, code: here.code, owner: slot.needs });
      } else if (api.isElement(child)) {
        const kid = walk(child, node, here);
        if (kid) node.kids.push(kid);
      }
    }
    const isLink = ((tag === "a" || tag === "area") && api.attr(el, "href") !== null) || api.attr(el, "role") === "link";
    if (isLink && api.attr(el, "aria-labelledby") === null) links.push({ node, name: linkName(el, api) });
    return node;
  }
  const root = walk(rootEl, null, { written: null, font: null, canWrap: true });
  return { root, pieces, links };
}

function linkName(el, api) {
  const label = (api.attr(el, "aria-label") || "").trim();
  if (label) return label;
  const inner = (n) => api.children(n).map((c) => {
    if (api.isText(c)) return api.text(c);
    if (!api.isElement(c) || SILENT.has(api.tag(c)) || api.attr(c, "aria-hidden") === "true" || api.attr(c, "hidden") !== null) return "";
    return api.tag(c) === "img" ? ` ${api.attr(c, "alt") || ""} ` : inner(c);
  }).join("");
  return (api.tag(el) === "area" ? api.attr(el, "alt") || "" : inner(el)).trim() || (api.attr(el, "title") || "").trim();
}

// A short CSS path a person can paste into the browser's search
export function selector(node) {
  const out = [];
  for (let n = node; n; n = n.parent) {
    let nth = 0, count = 0;
    for (const k of n.parent?.kids ?? []) if (k.tag === n.tag) { count++; if (k === n) nth = count; }
    out.unshift(count > 1 ? `${n.tag}:nth-of-type(${nth})` : n.tag);
  }
  return out.join(" > ");
}
