#!/usr/bin/env python3
"""VendiDesk branding for the web client - the one place it is defined.

VendiDesk Web Client is a modified version of CrossDesk Web Client (LGPL-3.0).
Run again after taking changes from upstream:

    python3 vendidesk/rebrand.py

It stops with an error if an upstream line it expects has changed.

The server address is NOT set here. It lives in `vendidesk-config.js`
(by default: the same machine the page was loaded from, port 9099).

Deliberately NOT changed: JavaScript names (window.CROSSDESK_CONFIG,
CrossDeskControl ...), saved-preference keys, the `crossdesk-file-v1` channel
name (shared with the desktop app) and the icon file names (only the pictures
are replaced).
"""
from pathlib import Path
import re
import shutil
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))

ROOT = Path(__file__).resolve().parent.parent
HERE = Path(__file__).resolve().parent

# ---- brand values -----------------------------------------------------------
NAME = "VendiDesk"
UPSTREAM = "CrossDesk"
SOURCE_URL = "https://github.com/DIV35H/crossdesk-web-client"
MODIFIED_NOTE = (f"{NAME} Web Client is a modified version of {UPSTREAM} Web Client "
                 f"(LGPL-3.0) and is not affiliated with the {UPSTREAM} project.")
# -----------------------------------------------------------------------------

problems = []


def edit(rel, pattern, repl, count, flags=re.S):
    """Regex replace that must match exactly `count` times (or already be done)."""
    path = ROOT / rel
    text = path.read_text(encoding="utf-8")
    new, n = re.subn(pattern, repl, text, flags=flags)
    if n == count:
        path.write_text(new, encoding="utf-8")
        print(f"branded   {rel}: {n}x {pattern[:55]!r}")
    elif n == 0:
        print(f"already   {rel}: {pattern[:55]!r}")
    else:
        problems.append(f"{rel}: expected {count}x {pattern[:70]!r}, found {n}")


def remove(rel):
    path = ROOT / rel
    if path.exists():
        path.unlink()
        print(f"removed   {rel}")


def main():
    html = "index.html"
    # Internal site: no search-engine or social-share pointers to web.crossdesk.cn.
    edit(html, r'    <link rel="canonical" href="https://web\.crossdesk\.cn/" />\n', "", 1)
    edit(html, r'    <meta property="og:url" content="https://web\.crossdesk\.cn/" />\n', "", 1)
    edit(html, r'    <meta property="og:image" content="https://web\.crossdesk\.cn/[^"]*" />\n', "", 1)
    edit(html, r'    <meta name="twitter:image" content="https://web\.crossdesk\.cn/[^"]*" />\n', "", 1)
    edit(html, r'    <script type="application/ld\+json">.*?</script>\n', "", 1)
    edit(html, r'<meta name="robots" content="index,follow[^"]*" />', '<meta name="robots" content="noindex,nofollow" />', 1)
    # No sponsors, no links to the CrossDesk website.
    edit(html, r'    <script src="sponsors\.js\?v=[^"]*" defer></script>\n', "", 1)
    edit(html, r'          <aside class="connection-sponsors".*?</aside>\n', "", 1)
    edit(html, r'              <a href="https://www\.crossdesk\.cn/download/">[^<]*</a>\n', "", 1)
    edit(html, r'              <a href="https://www\.crossdesk\.cn/self-hosting/">[^<]*</a>\n', "", 1)
    edit(html, r'              <a href="https://www\.crossdesk\.cn/#sponsor">[^<]*</a>\n', "", 1)
    edit(html, r'<a href="https://github\.com/kunkundi/crossdesk-web-client">([^<]*)</a>',
         f'<a href="{SOURCE_URL}">\\1</a>\n'
         f'              <a href="{SOURCE_URL}/blob/vendidesk/vendidesk/NOTICE.md" title="{MODIFIED_NOTE}">Modified version of {UPSTREAM} Web Client</a>', 1)
    # Our server address is loaded before the client scripts.
    if 'src="vendidesk-config.js"' not in (ROOT / html).read_text(encoding="utf-8"):
        edit(html, r'(    <script src="control\.js\?v=)', r'    <script src="vendidesk-config.js"></script>\n\1', 1)
    # The product name wherever it is shown (icon file names are lower-case and untouched).
    path = ROOT / html
    text = path.read_text(encoding="utf-8")
    if UPSTREAM in text.replace(f"of {UPSTREAM} Web Client", ""):
        keep = f"Modified version of {UPSTREAM} Web Client"
        note = f'title="{MODIFIED_NOTE}"'
        text = text.replace(note, "\0NOTE\0").replace(keep, "\0KEEP\0").replace(UPSTREAM, NAME)
        path.write_text(text.replace("\0KEEP\0", keep).replace("\0NOTE\0", note), encoding="utf-8")
        print(f"branded   {html}: product name")

    # The large faded word behind the sign-in panel.
    edit("styles.css", r'content: "CrossDesk" / "";', f'content: "{NAME}" / "";', 1, flags=0)

    m = ROOT / "manifest.json"
    t = m.read_text(encoding="utf-8")
    if UPSTREAM in t:
        m.write_text(t.replace(UPSTREAM, NAME), encoding="utf-8")
        print("branded   manifest.json")

    # Never fall back to the original developer's server, even if
    # vendidesk-config.js is missing: default to the machine serving the page.
    edit("web_client.js", r'signalingUrl: "wss://api\.crossdesk\.cn:9099",',
         'signalingUrl: `wss://${(window.location && window.location.hostname) || "localhost"}:9099`,', 1)
    edit("web_client.js", r'\{ urls: \["stun:api\.crossdesk\.cn:3478"\] \},',
         '{ urls: [`stun:${(window.location && window.location.hostname) || "localhost"}:3478`] },', 1)

    # Hosting files that point at web.crossdesk.cn. CNAME in particular would
    # make a GitHub Pages copy of this fork claim the developer's address.
    remove("CNAME")
    remove("sitemap.xml")
    remove("sponsors.js")
    remove("icons/hualongai.webp")
    remove("icons/zhenapi.webp")
    (ROOT / "robots.txt").write_text("User-agent: *\nDisallow: /\n", encoding="utf-8")

    for src in sorted((HERE / "icons").glob("*.png")):
        shutil.copyfile(src, ROOT / "icons" / src.name)
    shutil.copyfile(HERE / "favicon.ico", ROOT / "favicon.ico")
    print("branded   icons and favicon (pictures replaced)")

    # Interface text: Simplified Chinese (upstream) -> English.
    import translate
    if translate.main() != 0:
        problems.append("some interface text has no English translation yet (see list above)")

    if problems:
        sys.exit("NOT fully branded - upstream changed these lines:\n  " + "\n  ".join(problems))
    print("Done.")


if __name__ == "__main__":
    main()
