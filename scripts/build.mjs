// Builds dist/shravya-axe.js (the axe-core plug-in) and dist/index.html (the demo, one self-contained file).
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const at = (p) => new URL(`../${p}`, import.meta.url);
const path = (p) => at(p).pathname;
mkdirSync(at("dist"), { recursive: true });
const common = { bundle: true, minify: true, target: "es2022", charset: "utf8", logLevel: "warning" };
await build({ ...common, entryPoints: [path("src/axe.js")], format: "iife", globalName: "shravya", outfile: path("dist/shravya-axe.js") });

const js = (await build({ ...common, entryPoints: [path("demo/demo.js")], format: "iife", write: false })).outputFiles[0].text.replaceAll("</script", "<\\/script").trim();
const css = (await build({ ...common, entryPoints: [path("demo/demo.css")], write: false })).outputFiles[0].text.trim();
const hash = (s) => `'sha256-${createHash("sha256").update(s).digest("base64")}'`;
// The browser itself enforces the promise that nothing is sent anywhere: no address is allowed
const policy = `default-src 'none'; script-src ${hash(js)}; style-src ${hash(css)}; base-uri 'none'; form-action 'none'`;
const html = readFileSync(at("demo/index.html"), "utf8")
  .replace("<!-- policy -->", () => `<meta http-equiv="Content-Security-Policy" content="${policy}">`)
  .replace("<!-- css -->", () => `<style>${css}</style>`).replace("<!-- js -->", () => `<script>${js}</script>`);
writeFileSync(at("dist/index.html"), html);
console.log(`dist/shravya-axe.js ${(readFileSync(at("dist/shravya-axe.js")).length / 1000).toFixed(0)} KB, dist/index.html ${(Buffer.byteLength(html) / 1000).toFixed(0)} KB`);
