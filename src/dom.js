// The live-page adapter: the same rules on the DOM a browser has built, with the fonts it really uses.
import { examine } from "./rules.js";

const hiddenBy = (el) => {
  if (!el.ownerDocument.body?.contains(el)) return false; // <title> is never "displayed" but is always read
  const s = el.ownerDocument.defaultView.getComputedStyle(el);
  return s.display === "none" || s.visibility === "hidden";
};
const api = {
  isElement: (n) => n.nodeType === 1,
  isText: (n) => n.nodeType === 3,
  tag: (el) => el.localName.toLowerCase(),
  attr: (el, name) => el.getAttribute(name),
  isHtml: (el) => el.namespaceURI === "http://www.w3.org/1999/xhtml",
  children: (el) => [...el.childNodes],
  text: (n) => n.data,
  font: (el) => el.ownerDocument.defaultView.getComputedStyle(el).fontFamily,
  invisible: hiddenBy,
  canSet: () => true,
  canWrap: () => true,
  place: () => ({ line: 0, col: 0 }),
};

// -> { findings, summary }; every finding carries its element as .node
export const examineDocument = (document, options) => examine(document.documentElement, api, options);
