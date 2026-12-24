import { test } from "node:test";
import assert from "node:assert/strict";
import { accepts, canonical, explain, guess, looksEnglish } from "../src/language.js";

test("a language accepts its own script and no other", () => {
  for (const [tag, script] of [["kn", "Knda"], ["kn-IN", "Knda"], ["KN", "Knda"], ["hi", "Deva"], ["mr", "Deva"], ["ur", "Arab"],
    ["or", "Orya"], ["hi-Latn", "Latn"], ["en-IN", "Latn"], ["fr", "Latn"]]) assert.ok(accepts(tag, script), `${tag} ${script}`);
  for (const [tag, script] of [["en", "Knda"], ["kn", "Telu"], ["hi-Latn", "Deva"], ["ka", "Knda"], ["in", "Deva"], ["tl", "Telu"]])
    assert.ok(!accepts(tag, script), `${tag} ${script}`);
});

test("languages written in more than one script are not reported for using either", () => {
  for (const [tag, script] of [["ks", "Arab"], ["ks", "Deva"], ["sd", "Arab"], ["sd", "Deva"], ["mni", "Beng"], ["mni", "Mtei"],
    ["sat", "Olck"], ["sat", "Deva"], ["kok", "Deva"], ["kok", "Knda"]]) assert.ok(accepts(tag, script), `${tag} ${script}`);
  assert.ok(!accepts("ks-Deva", "Arab"), "an explicit script subtag is taken at its word");
});

test("missing and unusable codes accept nothing", () => {
  for (const tag of [null, undefined, "", "  ", "kannada", "hindi", "kan", "hin", "kn_IN", "x!"])
    for (const script of ["Knda", "Deva", "Latn"]) assert.ok(!accepts(tag, script), `${tag} ${script}`);
});

test("canonical() turns common mistakes into the usable code", () => {
  assert.equal(canonical("kan"), "kn");
  assert.equal(canonical("hin"), "hi");
  assert.equal(canonical("kn_IN"), "kn-IN");
  assert.equal(canonical("Kannada"), "kn");
  assert.equal(canonical("hindi"), "hi");
  assert.equal(canonical("english"), "en");
  assert.equal(canonical("eng"), "en");
  assert.equal(canonical("en-IN"), "en-IN");
  assert.equal(canonical("nonsense"), null);
  assert.equal(canonical(""), null);
});

test("explain() says in plain words what the page currently claims", () => {
  assert.match(explain("en"), /marked as English/);
  assert.match(explain("ka"), /marked as Georgian/);
  assert.match(explain("in"), /marked as Indonesian/);
  assert.match(explain(null), /no language set/);
  assert.match(explain("kannada"), /"kannada".*not a language code/);
  assert.match(explain("kan"), /"kan".*not a (usable )?language code/);
});

test("guess() is sure when the script belongs to one language", () => {
  for (const [script, lang, text] of [["Knda", "kn", "ಕನ್ನಡ"], ["Telu", "te", "తెలుగు"], ["Taml", "ta", "தமிழ்"], ["Mlym", "ml", "മലയാളം"],
    ["Gujr", "gu", "ગુજરાતી"], ["Guru", "pa", "ਪੰਜਾਬੀ"], ["Orya", "or", "ଓଡ଼ିଆ"], ["Olck", "sat", "ᱥᱟᱱᱛᱟᱲᱤ"], ["Mtei", "mni-Mtei", "ꯃꯤꯇꯩꯂꯣꯟ"]])
    assert.deepEqual(guess(script, text), { lang, sure: true, options: [lang] }, script);
});

test("guess() tells Hindi, Marathi and Nepali apart from ordinary sentences", () => {
  assert.equal(guess("Deva", "यह सूचना सभी विद्यार्थियों के लिए है और इसे ध्यान से पढ़ें।").lang, "hi");
  assert.equal(guess("Deva", "ही सूचना सर्व विद्यार्थ्यांसाठी आहे आणि ती काळजीपूर्वक वाचा.").lang, "mr");
  assert.equal(guess("Deva", "यो सूचना सबै विद्यार्थीहरूका लागि हो र यसलाई ध्यान दिएर पढ्नुहोस्।").lang, "ne");
});

test("guess() says so when a word could be several languages", () => {
  const g = guess("Deva", "भारत");
  assert.equal(g.sure, false);
  assert.equal(g.lang, null);
  assert.ok(g.options.includes("hi") && g.options.includes("mr") && g.options.includes("ne"));
  assert.equal(guess("Arab", "مرحبا بكم").sure, false, "Arabic itself is not Urdu");
});

test("guess() tells Assamese from Bangla by its own letters, and finds Urdu", () => {
  assert.equal(guess("Beng", "অফিসের সময়: সকাল ১০টা থেকে বিকেল ৫টা").lang, "bn");
  assert.equal(guess("Beng", "কাৰ্যালয়ৰ সময়: পুৱা ১০ বজাৰ পৰা আবেলি ৫ বজালৈ").lang, "as");
  assert.equal(guess("Arab", "دفتر کے اوقات: صبح 10 بجے سے شام 5 بجے تک").lang, "ur");
});

test("looksEnglish() needs English grammar words, not just Latin letters", () => {
  assert.ok(looksEnglish("Applications are invited for the post of junior engineer in the district office."));
  assert.ok(!looksEnglish("Aap apna aavedan patra yahan jama kar sakte hain aur raseed le sakte hain"));
  assert.ok(!looksEnglish("Karnataka Bank Mysuru Branch IFSC KARB0000123"));
});

test("a Marathi question and the loanword for 'key' are not taken for Hindi", () => {
  assert.equal(guess("Deva", "सर्व डेटा हटवायचा का?").lang, "mr");
  assert.equal(guess("Deva", "सुरक्षित ब्राउझिंग बंद करायचे का?").lang, "mr");
  assert.equal(guess("Deva", "कीबोर्ड की").lang, null);
  assert.equal(guess("Deva", "दिल्ली की सड़कों का नक्शा").lang, "hi");
});
