import speech from "../evidence/speech.json" with { type: "json" };
import languages from "../data/languages.json" with { type: "json" };
import { check, fix } from "../src/index.js";
import { guess } from "../src/language.js";
import { runs } from "../src/scripts.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

const EXAMPLE = `<!doctype html>
<html lang="en">
<head><title>ଜିଲ୍ଲା କାର୍ଯ୍ୟାଳୟ ବିଜ୍ଞପ୍ତି</title></head>
<body>
<nav><a href="/en">English</a> <a href="/hi">हिन्दी</a></nav>
<h1>ସର୍ବସାଧାରଣ ବିଜ୍ଞପ୍ତି</h1>
<p>କାର୍ଯ୍ୟାଳୟ ସମୟ: ସକାଳ ୧୦ଟାରୁ ସନ୍ଧ୍ୟା ୫ଟା</p>
<p><font face="Kruti Dev 010">Hkkjr ljdkj</font></p>
<p><a href="/form.pdf">यहाँ क्लिक करें</a></p>
</body>
</html>
`;

// Quoted text carries its own language, so this page passes its own check
function quote(text) {
  const out = el("q");
  let from = 0;
  for (const r of runs(text)) {
    if (r.script === "Latn") continue;
    const part = text.slice(r.start, r.end), g = guess(r.script, part);
    out.append(text.slice(from, r.start), el("span", { lang: g.lang || g.options[0] }, part));
    from = r.end;
  }
  out.append(text.slice(from));
  return out;
}

let repaired = null, name = "page.html";
function show() {
  const source = $("source").value;
  const { findings, summary } = check(source);
  const result = fix(source);
  repaired = result.edits.length ? result.html : null;
  const n = findings.length;
  $("summary").textContent = !source.trim() ? "Paste a page first." : !n ? "No problems found."
    : `${n} problem${n > 1 ? "s" : ""} found.${summary.mismarked ? ` ${summary.mismarked} of ${summary.indianPieces} pieces of Indian-language text carry the wrong language.` : ""}${repaired ? ` ${result.edits.length} small repair${result.edits.length > 1 ? "s" : ""} would put the language marks right.` : ""}`;
  $("findings").replaceChildren(...findings.map((f) => {
    const text = f.message.split(/("[^"]*[^\u0000-\u024f][^"]*")/); // quoted Indian text inside a message
    return el("li", { className: f.level }, el("strong", {}, f.level === "error" ? "Error" : "Warning"), ` line ${f.line}: `,
      ...text.map((t, i) => (i % 2 ? quote(t.slice(1, -1)) : t)), ...(f.message.includes(f.text) ? [] : [el("br"), quote(f.text)]), f.covers > 1 ? ` and ${f.covers - 1} more` : "");
  }));
  $("save").hidden = !repaired;
}

$("check").addEventListener("click", () => { show(); $("result").scrollIntoView({ block: "nearest" }); });
$("file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  name = file.name;
  $("source").value = await file.text();
  show();
});
$("save").addEventListener("click", () => {
  const a = el("a", { href: URL.createObjectURL(new Blob([repaired], { type: "text/html" })), download: name.replace(/(\.html?)?$/i, "-repaired.html") });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$("speech").append(...Object.entries(speech.marked_as_english).sort((a, b) => a[1].same - b[1].same || b[1].spelled - a[1].spelled)
  .map(([code, r]) => el("tr", {}, el("th", { scope: "row" }, languages.languages[code].name), ...[r.same, r.different, r.spelled].map((v) => el("td", {}, String(v))))));
$("source").value = EXAMPLE;
show();
