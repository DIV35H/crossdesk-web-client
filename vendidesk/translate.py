#!/usr/bin/env python3
"""Puts the web client's interface into English.

The upstream web client is Simplified Chinese only. The phrases and their
English wording are in vendidesk/i18n_en.json. This script replaces them
inside page text and script strings only (never in comments or code), and
reports any Chinese phrase that has no translation yet - which is what
happens when upstream adds new text.

Run through vendidesk/rebrand.py, or directly:  python3 vendidesk/translate.py
"""
from pathlib import Path
import json
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from extract_text import ROOT, HAN, FILES, JS_STRING, all_phrases  # noqa: E402

TABLE = json.loads((Path(__file__).resolve().parent / "i18n_en.json").read_text(encoding="utf-8"))
ORDER = sorted(TABLE, key=len, reverse=True)          # longest phrase first


def english(text):
    if not HAN.search(text) and "，" not in text:
        return text
    for phrase in ORDER:
        if phrase in text:
            text = text.replace(phrase, TABLE[phrase])
    return text


def translate_file(name):
    path = ROOT / name
    original = text = path.read_text(encoding="utf-8")
    if name.endswith(".html"):
        parts = re.split(r"(<!--.*?-->)", text, flags=re.S)       # leave comments alone
        for i in range(0, len(parts), 2):
            part = re.sub(r">([^<>]*)<", lambda m: ">" + (english(m.group(1)) if HAN.search(m.group(1)) else m.group(1)) + "<", parts[i])
            parts[i] = re.sub(r'="([^"]*)"', lambda m: '="' + (english(m.group(1)) if HAN.search(m.group(1)) else m.group(1)) + '"', part)
        text = "".join(parts)
        text = text.replace('<html lang="zh-CN">', '<html lang="en">').replace('content="zh_CN"', 'content="en"')
    else:
        text = JS_STRING.sub(lambda m: english(m.group(0)) if HAN.search(m.group(0)) else m.group(0), text)
        lines = text.split("\n")                               # nested templates, see extract_text.py
        for i, line in enumerate(lines):
            if "`" in line and HAN.search(line) and not line.lstrip().startswith(("//", "*", "/*")):
                lines[i] = english(line)
        text = "\n".join(lines)
    if text != original:
        path.write_text(text, encoding="utf-8")
        return True
    return False


def main():
    bad = [k for k, v in TABLE.items() if any(c in v for c in "'\"`\\")]
    if bad:
        sys.exit("Translations must not contain quotes or backslashes: " + "; ".join(bad[:5]))
    changed = [name for name in FILES if translate_file(name)]
    # Two upstream tests look for the Chinese wording of an error message.
    test = ROOT / "tests/web_client_signaling_test.js"
    body = test.read_text(encoding="utf-8")
    fixed = body.replace("/连接失败/", "/Connection failed/").replace("/连接超时/", "/Connection timed out/")
    if fixed != body:
        test.write_text(fixed, encoding="utf-8")
        changed.append("tests/web_client_signaling_test.js")
    print(f"translated {len(changed)} files" if changed else "already   interface text is English")
    left = sorted(all_phrases(), key=len)
    if left:
        print("NOT translated (add these to vendidesk/i18n_en.json):")
        for phrase in left:
            print("   ", phrase.replace("\n", "\\n"))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
