#!/usr/bin/env python3
"""Lists every Chinese phrase in the web client (page text and script strings).
Used by vendidesk/rebrand.py to translate the interface to English and to
notice new, untranslated phrases after an upstream update."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
HAN = re.compile(r"[一-鿿]")
FILES = ["index.html", "manifest.json"] + sorted(p.name for p in ROOT.glob("*.js"))
JS_STRING = re.compile(r'"((?:[^"\\\n]|\\.)*)"|\'((?:[^\'\\\n]|\\.)*)\'|`((?:[^`\\]|\\.)*)`')


def phrases(name):
    text = (ROOT / name).read_text(encoding="utf-8")
    found = set()
    if name.endswith(".html"):
        text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
        for m in re.finditer(r">([^<>]*)<", text):
            if HAN.search(m.group(1)):
                found.add(m.group(1).strip())
        for m in re.finditer(r'="([^"]*)"', text):
            if HAN.search(m.group(1)):
                found.add(m.group(1))
    else:
        for m in JS_STRING.finditer(text):
            s = next(g for g in m.groups() if g is not None)
            if HAN.search(s):
                found.add(s)
        # Nested `...${ `...` }...` templates are not fully covered by the
        # pattern above, so also look at every code line that has a backtick.
        for line in text.splitlines():
            if "`" in line and HAN.search(line) and not line.lstrip().startswith(("//", "*", "/*")):
                found.update(re.findall(r"[\u4e00-\u9fff][^`\"']*", line))
    return found


def all_phrases():
    out = set()
    for name in FILES:
        out |= phrases(name)
    return out


if __name__ == "__main__":
    for p in sorted(all_phrases(), key=lambda s: (len(s), s)):
        print(p.replace("\n", "\\n"))
