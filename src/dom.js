// The live-page adapter: the same rules on the DOM a browser has built, with the fonts it really uses.
import { legacyFont } from "./legacy.js";
import { examine } from "./rules.js";

const hiddenBy = (el) => {
  if (!el.ownerDocument.body?.contains(el)) return false; // <title> is never "displayed" but is always read
  const s = el.ownerDocument.defaultView.getComputedStyle(el);
  return s.display === "none" || s.visibility === "hidden";
};
// Browsers drop <font face="Kruti Dev 010">: "010" is not a CSS word. The page still says what was meant.
const fontOf = (el) => {
  const real = (n) => n.ownerDocument.defaultView.getComputedStyle(n).fontFamily;
  const old = el.closest("font[face]");
  return old && legacyFont(old.getAttribute("face")) && real(old) === real(el) ? old.getAttribute("face") : real(el);
};
const api = {
  isElement: (n) => n.nodeType === 1,
  isText: (n) => n.nodeType === 3,
  tag: (el) => el.localName.toLowerCase(),
  attr: (el, name) => el.getAttribute(name),
  isHtml: (el) => el.namespaceURI === "http://www.w3.org/1999/xhtml",
  children: (el) => [...el.childNodes],
  text: (n) => n.data,
  font: fontOf,
  invisible: hiddenBy,
  canSet: () => true,
  canWrap: () => true,
  place: () => ({ line: 0, col: 0 }),
};

// -> { findings, summary }; every finding carries its element as .node
export const examineDocument = (document, options) => examine(document.documentElement, api, options);
