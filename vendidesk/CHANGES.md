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

## 2026-12-13 – Technician sign-in in front of the web client (VendiDesk Phase 4, step 2)

- New folder `portal/`: the VendiDesk sign-in page (sign in, choose a new
  password, set up two-step sign-in with an authenticator app, enter the
  code, sign out). Static HTML/CSS/JavaScript; every decision is made by the
  VendiDesk server's `/api/portal/` API. Server text is inserted as text only.
- `portal/vendor/qrcode-generator-1.4.4.js`: third-party QR-code library by
  Kazuhiko Arase, MIT licence (`portal/vendor/qrcode-generator-LICENSE.txt`),
  copied unmodified from npm. Used to show the two-step setup code.
- `vendidesk/deploy`: the sign-in page is served at `/`; the web client moves
  to `/connect/` and nginx serves it only to a fully signed-in browser (it asks
  the server, `auth_request`). Port 80 (tunnel) answers only the tunnel
  connector machine; others are sent to `https://<server>:8443/`, and plain
  `http://` visits through Cloudflare are sent to `https://`. nginx passes
  the real visitor address to the server and has a fixed address
  (172.30.99.10) the server trusts for that. Shared settings in
  `vendidesk/deploy/snippets/`.

## 2026-12-14 – Device list and administration pages (VendiDesk Phase 4, step 3)

- `portal/`: the home page lists the technician's devices with online status;
  admins get an Administration link.
- `portal/manage.html`, `portal/manage.js`: administration pages – devices
  (enrol, rename, notes, who may reach them, remove; devices online but not
  enrolled), technicians (add, edit, role, enable/disable, groups, temporary
  password, reset two-step sign-in), groups, and the admin history.
- `vendidesk/deploy/snippets/site.conf`: the administration page, the original
  server console (`/admin`) and its data (`/api/admin/`) are served only to a
  browser signed in with an admin account. The server console keeps its own
  login as well.

## 2026-12-14 – Connect from "My devices" with tickets (VendiDesk Phase 4, step 5)

- `portal/`: each online device in "My devices" has a Connect button
  (opens `connect/?device=<id>`); the list refreshes every 15 seconds.
- `web_client.js` (edits marked "VendiDesk"): with `vendideskTickets` set,
  every connection attempt first fetches a one-time ticket from
  `/api/portal/connect` and joins with it instead of a password; the page
  connects automatically when opened from "My devices", then removes the
  device ID from the address bar. Without the setting the original
  password behaviour is unchanged.
- `index.html`: the password field is removed.
- `vendidesk-config.js`: the page always talks to the server through its own
  address (our nginx), so the technician's sign-in travels with it;
  `vendideskTickets: true`.
- `tests/vendidesk_ticket_test.js`: ticket fetching, auto-connect, errors.

## 2026-12-14 – Temporary access (VendiDesk Phase 4, step 6)

- `index.html`, `web_client.js` (marked "VendiDesk"): an optional
  "Password or temporary code" box for devices that are not in the
  technician's list. Empty: a one-time ticket as before. A 6-character
  device password or the app's 8-character temporary code (sent as an
  invite) is checked by the server, which accepts it only for devices outside
  the library and logs it under the signed-in technician.
- `tests/vendidesk_ticket_test.js`: 5 more tests.

## 2026-12-14 – Enrolment codes and connection log pages (VendiDesk Phase 4, step 7)

- `portal/manage.html`, `manage.js`: new tabs "Enrolment codes" (create,
  shown once with the silent-install command; list; revoke) and
  "Connection log" (filters; "Show older"; CSV export of up to 20,000
  entries, with cells that could start a spreadsheet formula made harmless).

## 2026-12-15 – Home page: unattended or temporary devices

- `portal/index.html`, `portal.js`, `portal.css`: after signing in, the
  technician chooses **Unattended devices** (their list, Connect without a
  password) or **Temporary devices** (device ID plus the PC's password or the
  app's temporary code).
- `web_client.js` (marked "VendiDesk"): takes the temporary details over from
  the home page through the browser tab's session storage, never the address
  bar; uses them once, deletes them straight away, ignores them after 60 s.
- `tests/vendidesk_ticket_test.js`: 2 more tests.

## 2026-12-15 – Back to the home page after a session

- `web_client.js` (marked "VendiDesk"): when a session ends, fails or is
  refused, the technician goes back to the portal home page; the reason is
  shown there. Opening the web client without a device also goes home.
- `portal/portal.js`: shows "Session ended: <reason>" from the web client.
- `tests/vendidesk_ticket_test.js`: 3 more tests.

## 2026-12-15 – Wording: library devices accept passwords

- `index.html`, `portal/index.html`, `web_client.js`: texts no longer say
  that devices in the technician's list refuse passwords.

## 2026-12-15 – No flash of the connection form

- `index.html`, `styles.css`, `web_client.js` (marked "VendiDesk"): with
  connect tickets on, the connection form is never shown; a "Connecting…" /
  "Returning to VendiDesk…" screen is shown instead while a session starts
  or ends. Without tickets the original form is unchanged.

## 2026-12-15 – CrossDesk name removed from the pages

- `portal/index.html` footer and the `index.html` link now read "Licence and
  source code" / "Licence" and point to `vendidesk/NOTICE.md`, which still
  states that this is a modified version of CrossDesk Web Client (LGPL-3.0).
- `portal/manage.html`, `portal/manage.js`: installer example renamed.
- `web_client.js`: console labels `[CrossDesk]` -> `[VendiDesk]`.

## 2026-12-15 – Normal mouse by default on computers

- `control.js` (`loadMouseMode`): with a real mouse (CSS `pointer: fine`)
  the default mouse mode is now "absolute": the pointer goes where it points
  and the picture no longer slides when the mouse is pushed past an edge.
  Touch devices keep the original "relative" default; a mode chosen in the
  session menu is still remembered and wins.

## 2026-12-15 – Website settings for a cloud server

- `vendidesk/deploy/nginx.conf`: the server and tunnel-connector addresses
  are placeholders filled in by `deploy.sh`.
- `vendidesk/deploy/deploy.sh`: reads `/opt/vendidesk-web/settings.env`
  (example: `settings.env.example`); without it, the test VM's values are used
  as before. Also writes the relay name into `vendidesk-config.js`.
- `vendidesk/deploy/compose.yaml`: port bindings come from the settings
  (127.0.0.1 only on a cloud server).
- `vendidesk-config.js`: `RELAY_HOST` for the browser's STUN address (the
  page's own name is behind Cloudflare's proxy, which cannot carry it).

## 2026-12-15 – Download page for the installer

- `portal/index.html`, `portal/portal.js`, `portal/portal.css`: a
  "Download VendiDesk" button on the home page opens a page with the
  installer, its version, size, date and SHA-256, and install steps.
- `vendidesk/deploy/snippets/site.conf`: `/downloads/` is served only to a
  fully signed-in technician or admin (same server check as `/connect/`);
  `.exe` files are sent as downloads, `latest.json` is never cached.
- `vendidesk/deploy/compose.yaml`, `deploy.sh`: `/opt/vendidesk-web/downloads`
  is mounted read-only and kept between deploys.
- New `vendidesk/deploy/publish-installer.sh`: puts an installer on the page
  (keeps the newest two).

## 2026-12-15 – No licence link on the sign-in screens

- `portal/index.html`, `portal/portal.js`: the "Licence and source code"
  footer is shown only after sign-in (home, download, change password). The
  licence and notice files are still served (`/LICENSE`, `/NOTICE.md`,
  `/connect/LICENSE`) and the source stays on GitHub.
