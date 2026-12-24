// "Click here" in every language it is written in. Read out in a list of links, it tells the listener nothing.
import data from "../data/vague-links.json" with { type: "json" };

const key = (s) => String(s ?? "").normalize("NFC").replace(/[\u200b-\u200d\ufeff]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().toLowerCase();
const NAMES = new Map(Object.entries(data.names).flatMap(([lang, list]) => list.map((n) => [key(n), lang])).reverse());

export function vagueLink(name) {
  const k = key(name);
  return NAMES.has(k) ? { lang: NAMES.get(k), name: k } : null;
}
