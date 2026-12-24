"""What does a screen reader's voice say when Indian-language text is marked as English?

Asks eSpeak NG, the open-source speech engine that comes with the NVDA screen reader, for the sounds it would make:
once with the right voice and once with the English voice, which is what lang="en" asks for.
Words: the first 100 country names in each language from Unicode CLDR, so none were picked by hand.

    pip install espeakng-loader==0.2.4 && npm install && python evidence/speech.py
"""
import ctypes
import json
import re
from pathlib import Path

import espeakng_loader

HERE = Path(__file__).parent
CLDR = HERE.parent / "node_modules/cldr-localenames-full/main"
NAMES = {"as": "Assamese", "bn": "Bangla", "gu": "Gujarati", "hi": "Hindi", "kn": "Kannada", "kok": "Konkani", "ml": "Malayalam", "mr": "Marathi",
         "ne": "Nepali", "or": "Odia", "pa": "Punjabi", "sd": "Sindhi", "ta": "Tamil", "te": "Telugu", "ur": "Urdu"}

lib = ctypes.CDLL(espeakng_loader.get_library_path())
lib.espeak_Initialize.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_char_p, ctypes.c_int]
lib.espeak_Initialize(2, 0, espeakng_loader.get_data_path().encode(), 0)
lib.espeak_Info.restype = ctypes.c_char_p
lib.espeak_SetVoiceByName.argtypes = [ctypes.c_char_p]
lib.espeak_TextToPhonemes.restype = ctypes.c_char_p
lib.espeak_TextToPhonemes.argtypes = [ctypes.POINTER(ctypes.c_char_p), ctypes.c_int, ctypes.c_int]


def sounds(text, voice):
    if lib.espeak_SetVoiceByName(voice.encode()) != 0:
        raise SystemExit(f"eSpeak NG has no voice called {voice}")
    out, at = [], ctypes.c_char_p(text.encode())
    while at.value:
        out.append((lib.espeak_TextToPhonemes(ctypes.byref(at), 1, 2) or b"").decode())
    return " ".join(out)


def bare(s):
    """Sounds only: no "(hi)" voice switches, stress marks or spaces."""
    return re.sub(r"\([a-z-]+\)|[ˈˌ\s]", "", s)


def words(lang):
    names = json.loads((CLDR / lang / "territories.json").read_text("utf-8"))["main"][lang]["localeDisplayNames"]["territories"]
    seen = [v for k, v in names.items() if re.fullmatch("[A-Z]{2}", k) and not re.search(r"[A-Za-z0-9()]", v)]
    return list(dict.fromkeys(seen))[:100]


version = lib.espeak_Info(None).decode()
rows = {}
for lang in NAMES:
    same = spelled = other = 0
    for w in words(lang):
        right, english = bare(sounds(w, lang)), bare(sounds(w, "en"))
        if right == english:
            same += 1
        elif len(english) >= 2 * len(right):  # naming each letter takes far longer than saying the word
            spelled += 1
        else:
            other += 1
    rows[lang] = {"words": same + spelled + other, "same": same, "spelled": spelled, "different": other}

print(f"eSpeak NG {version}. Text marked as English instead of its own language:\n")
print(f"{'language':<12}{'said right':>12}{'said differently':>18}{'spelled out':>13}")
for lang, r in sorted(rows.items(), key=lambda x: (-x[1]["spelled"], x[1]["same"])):
    print(f"{NAMES[lang]:<12}{r['same']:>11}%{r['different']:>17}%{r['spelled']:>12}%" if r["words"] == 100 else f"{NAMES[lang]:<12} {r}")

samples = [("ଭାରତ", "or", "India, in Odia"), ("ప్రభుత్వం", "te", "government, in Telugu"), ("سرکاری", "ur", "official, in Urdu"), ("ಸರ್ಕಾರ", "kn", "government, in Kannada")]
fonts = [("Hkkjr ljdkj", "भारत सरकार", "hi", "Government of India, typed in Kruti Dev"), ("PÀ£ÁðlPÀ ¸ÀPÁðgÀ", "ಕರ್ನಾಟಕ ಸರ್ಕಾರ", "kn", "Government of Karnataka, typed in Nudi")]
print("\nExamples")
for text, lang, note in samples:
    print(f"  {note}\n    marked {lang}: {sounds(text, lang)}\n    marked en: {sounds(text, 'en')}")
print("\nPre-Unicode fonts: the voice is right, the stored text is not")
for typed, real, lang, note in fonts:
    print(f"  {note}\n    Unicode:   {sounds(real, lang)}\n    as stored: {sounds(typed, lang)}")

(HERE / "speech.json").write_text(json.dumps({"engine": f"eSpeak NG {version}", "marked_as_english": rows,
    "samples": [{"text": t, "note": n, "right": sounds(t, l), "marked_en": sounds(t, "en")} for t, l, n in samples],
    "legacy": [{"stored": t, "meant": r, "note": n, "unicode": sounds(r, l), "as_stored": sounds(t, l)} for t, r, l, n in fonts]}, ensure_ascii=False, indent=2) + "\n", "utf-8")
