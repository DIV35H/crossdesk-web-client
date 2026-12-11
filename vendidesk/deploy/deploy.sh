#!/usr/bin/env bash
# Copies the web client to /opt/vendidesk-web and (re)starts it.
# Usage: sudo bash vendidesk/deploy/deploy.sh
set -euo pipefail
SRC="$(cd "$(dirname "$0")/../.." && pwd)"
DEST=/opt/vendidesk-web
install -d -m 0755 "$DEST" "$DEST/site"
rm -rf "$DEST/site.new" && mkdir "$DEST/site.new"
cd "$SRC"
cp -a index.html manifest.json robots.txt favicon.ico LICENSE *.js *.css icons vendor "$DEST/site.new/"
cp vendidesk/NOTICE.md "$DEST/site.new/NOTICE.md"
chmod -R a+rX "$DEST/site.new"
rm -rf "$DEST/site.old"; [ -d "$DEST/site" ] && mv "$DEST/site" "$DEST/site.old"
mv "$DEST/site.new" "$DEST/site"; rm -rf "$DEST/site.old"
install -m 0644 vendidesk/deploy/nginx.conf vendidesk/deploy/compose.yaml "$DEST/"
cd "$DEST" && docker compose up -d --force-recreate
