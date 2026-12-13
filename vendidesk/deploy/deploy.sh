#!/usr/bin/env bash
# Copies the sign-in page and the web client to /opt/vendidesk-web and
# (re)starts nginx. Usage: sudo bash vendidesk/deploy/deploy.sh
#   /opt/vendidesk-web/site/          sign-in page (portal/)
#   /opt/vendidesk-web/site/connect/  web client
set -euo pipefail
SRC="$(cd "$(dirname "$0")/../.." && pwd)"
DEST=/opt/vendidesk-web
install -d -m 0755 "$DEST"
rm -rf "$DEST/site.new" && mkdir -p "$DEST/site.new/connect"
cd "$SRC"
cp -a portal/. "$DEST/site.new/"
cp vendidesk/wordmark.png favicon.ico LICENSE "$DEST/site.new/"
cp vendidesk/NOTICE.md "$DEST/site.new/NOTICE.md"
cp -a index.html manifest.json robots.txt favicon.ico LICENSE *.js *.css icons vendor "$DEST/site.new/connect/"
cp robots.txt "$DEST/site.new/robots.txt"
chmod -R a+rX "$DEST/site.new"
rm -rf "$DEST/site.old"; [ -d "$DEST/site" ] && mv "$DEST/site" "$DEST/site.old"
mv "$DEST/site.new" "$DEST/site"; rm -rf "$DEST/site.old"
rm -rf "$DEST/snippets"; install -d -m 0755 "$DEST/snippets"
install -m 0644 vendidesk/deploy/snippets/*.conf "$DEST/snippets/"
install -m 0644 vendidesk/deploy/nginx.conf vendidesk/deploy/compose.yaml "$DEST/"
cd "$DEST"
docker run --rm -v "$DEST/nginx.conf:/etc/nginx/conf.d/default.conf:ro" \
  -v "$DEST/snippets:/etc/nginx/vendidesk:ro" \
  -v "${CROSSDESK_DATA_DIR:-/var/lib/crossdesk}/certs:/certs:ro" nginx:1.27-alpine nginx -t
docker compose up -d --force-recreate --remove-orphans
