import { test } from "node:test";
import assert from "node:assert/strict";
import { vagueLink } from "../src/links.js";

test("link names that say nothing are found in Indian languages and English", () => {
  for (const [name, lang] of [["यहाँ क्लिक करें", "hi"], ["यहां क्लिक करें", "hi"], ["और पढ़ें", "hi"], ["ಇಲ್ಲಿ ಕ್ಲಿಕ್ ಮಾಡಿ", "kn"], ["ಇನ್ನಷ್ಟು ಓದಿ", "kn"],
    ["ఇక్కడ క్లిక్ చేయండి", "te"], ["మరింత చదవండి", "te"], ["இங்கே கிளிக் செய்யவும்", "ta"], ["येथे क्लिक करा", "mr"], ["এখানে ক্লিক করুন", "bn"],
    ["Click here", "en"], ["read more", "en"]]) assert.equal(vagueLink(name)?.lang, lang, name);
});

test("arrows, dots, case, joiners and either way of storing nukta letters do not hide them", () => {
  for (const name of ["  ಇಲ್ಲಿ ಕ್ಲಿಕ್ ಮಾಡಿ »", "और पढ़ें...", "और पढ़ें...".normalize("NFD"), "और प\u095dें →", "READ MORE", "ಇಲ್ಲಿ\u200c ಕ್ಲಿಕ್ ಮಾಡಿ"])
    assert.ok(vagueLink(name), name);
});

test("names that do say something pass", () => {
  for (const name of ["ವೇಳಾಪಟ್ಟಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ", "प्रवेश पत्र के लिए यहाँ क्लिक करें", "Read more about admissions", "ಸಂಪರ್ಕ", "", "→"])
    assert.equal(vagueLink(name), null, name);
});
