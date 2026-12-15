#!/usr/bin/env bash
# VendiDesk: publish a Windows installer on the signed-in Download page.
# VendiDesk addition; LGPL-3.0 like this repository.
#
#   sudo bash vendidesk/deploy/publish-installer.sh <installer.exe> <version>
#   e.g. sudo bash vendidesk/deploy/publish-installer.sh VendiDesk-win-x64-1.7.10-unsigned.exe 1.7.10
#
# Copies it to /opt/vendidesk-web/downloads/VendiDesk-setup-<version>.exe and
# writes latest.json (file name, version, size, SHA-256, date) for the page.
# The previous installer is kept, so a link someone already has keeps working;
# older ones are removed. Only signed-in technicians and admins can download
# (nginx asks the VendiDesk server first; see snippets/site.conf).
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo." >&2; exit 1; }
SRC=${1:-}; VERSION=${2:-}
[ -n "$SRC" ] && [ -s "$SRC" ] || { echo "Usage: sudo bash $0 <installer.exe> <version>" >&2; exit 1; }
[[ "$VERSION" =~ ^[0-9]+(\.[0-9]+){1,3}([A-Za-z0-9.-]*)$ ]] || { echo "Version must look like 1.7.10" >&2; exit 1; }
[ "$(head -c 2 "$SRC")" = "MZ" ] || { echo "$SRC is not a Windows program." >&2; exit 1; }

DIR=/opt/vendidesk-web/downloads
NAME="VendiDesk-setup-$VERSION.exe"
install -d -m 0755 "$DIR"
install -m 0644 "$SRC" "$DIR/$NAME.tmp"
mv -f "$DIR/$NAME.tmp" "$DIR/$NAME"

SHA=$(sha256sum "$DIR/$NAME" | cut -d' ' -f1)
SIZE=$(stat -c %s "$DIR/$NAME")
python3 - "$DIR/latest.json.tmp" "$NAME" "$VERSION" "$SIZE" "$SHA" <<'EOF'
import json, sys, datetime
out, name, version, size, sha = sys.argv[1:]
json.dump({"file": name, "version": version, "size": int(size), "sha256": sha,
           "published": datetime.date.today().isoformat()}, open(out, "w"), indent=2)
EOF
chmod 0644 "$DIR/latest.json.tmp"
mv -f "$DIR/latest.json.tmp" "$DIR/latest.json"

# Keep the newest two installers.
ls -1t "$DIR"/VendiDesk-setup-*.exe | tail -n +3 | while read -r old; do
  echo "Removing older installer: $(basename "$old")"; rm -f -- "$old"
done
echo "Published $NAME ($((SIZE / 1048576)) MB, SHA-256 $SHA)"
