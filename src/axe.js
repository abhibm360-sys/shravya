// Shravya as rules for axe-core, so it runs wherever axe already runs (Playwright, Cypress, pa11y, CI).
//   shravya.register(axe);  then call axe.run() as usual
import { examineDocument } from "./dom.js";

const RULES = {
  lang: { impact: "serious", tags: ["cat.language", "wcag2aa", "wcag312"], help: "Text must be marked with the language it is written in" },
  "legacy-font": { impact: "critical", tags: ["cat.language", "best-practice"], help: "Text must be stored as Unicode, not in a pre-Unicode font" },
  "legacy-text": { impact: "serious", tags: ["cat.language", "best-practice"], help: "Text must be stored as Unicode, not in a pre-Unicode font" },
  "vague-link": { impact: "minor", tags: ["cat.name-role-value", "best-practice"], help: "Link names should say where the link goes" },
};

export function register(axe, options) {
  let found = null;
  // axe offers each rule every element, the root first: read the page again there, or when the result is old
  const look = (node, rule) => {
    if (!found || node === document.documentElement || performance.now() - found.at > 1000) {
      found = { at: performance.now(), by: new Map() };
      for (const f of examineDocument(document, options).findings) {
        const key = found.by.get(f.node) || {};
        (key[f.rule] ||= []).push(f);
        found.by.set(f.node, key);
      }
    }
    return found.by.get(node)?.[rule];
  };
  const names = Object.keys(RULES);
  axe.configure({
    checks: names.map((rule) => ({
      id: `shravya-${rule}-check`,
      evaluate(node) {
        const list = look(node, rule);
        this.data({ message: list.map((f) => f.message).join(" ") });
        this.relatedNodes(list.flatMap((f) => f.nodes).filter((n) => n !== node));
        return false;
      },
      metadata: { impact: RULES[rule].impact, messages: { pass: "Fine", fail: "${data.message}" } },
    })),
    rules: names.map((rule) => ({
      id: `shravya-${rule}`, selector: "*", excludeHidden: false, matches: (node) => Boolean(look(node, rule)),
      any: [`shravya-${rule}-check`], all: [], none: [], tags: [...RULES[rule].tags, "shravya"],
      metadata: { description: RULES[rule].help, help: RULES[rule].help },
    })),
  });
}
export { examineDocument };
