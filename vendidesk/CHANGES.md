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

Not changed, on purpose: the interface text (still Simplified Chinese, as
upstream), JavaScript names such as `window.CROSSDESK_CONFIG`, saved-preference
keys, the `crossdesk-file-v1` file-transfer channel name (shared with the
desktop app), and the icon file names.
