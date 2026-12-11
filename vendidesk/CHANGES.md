# Changes made by VendiDesk to CrossDesk Web Client

Based on CrossDesk Web Client commit a0c0ca6 (version 2026.12.10.1).

## 2026-12-11 – Rebrand (VendiDesk Phase 3)

All branding is defined in, and applied by, `vendidesk/rebrand.py`.
The server address is set in `vendidesk-config.js`.

- Product name changed to VendiDesk in the page title, descriptions and
  `manifest.json`; icons and favicon replaced (same file names, new pictures).
- Default server changed: the page no longer falls back to `api.crossdesk.cn`.
  It uses the machine it was loaded from (ports 9099 and 3478), or the address
  set in the new file `vendidesk-config.js`.
- Removed the sponsor panel, `sponsors.js`, the two sponsor logos, and the
  links to the CrossDesk website (download, self-hosting guide, sponsorship).
- "View source" now links to this modified source, and a link stating that
  this is a modified version of CrossDesk Web Client was added.
- Removed `CNAME` and `sitemap.xml`, removed the canonical / social-share /
  structured-data tags that named `web.crossdesk.cn`, and set the page and
  `robots.txt` to "do not index" (this is an internal tool).
- Added `vendidesk/NOTICE.md`, this file, and a notice at the top of the READMEs.

Not changed, on purpose: JavaScript names such as `window.CROSSDESK_CONFIG`, saved-preference
keys, the `crossdesk-file-v1` file-transfer channel name (shared with the
desktop app), and the icon file names.

## 2026-12-11 – English interface, tunnel entry point

- The interface is now in English. Upstream is Simplified Chinese only; the
  phrases and their English wording are in `vendidesk/i18n_en.json` and are
  applied by `vendidesk/translate.py` (run by `vendidesk/rebrand.py`), which
  also reports any new upstream phrase that has no translation yet. Two test
  expectations that matched Chinese error text were updated to the English text.
- The large faded word behind the sign-in panel now reads VendiDesk.
- `vendidesk/deploy`: added a plain-HTTP entry point on port 80 that serves the
  page, the admin console and the server connection together, for use behind
  a reverse tunnel. `vendidesk-config.js` uses the page's own address for the
  server connection when the page is opened without a port number.
