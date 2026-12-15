#!/usr/bin/env bash
# Copies the sign-in page and the web client to /opt/vendidesk-web and
# (re)starts nginx. Usage: sudo bash vendidesk/deploy/deploy.sh
#   /opt/vendidesk-web/site/          sign-in page (portal/)
#   /opt/vendidesk-web/site/connect/  web client
#
# Settings come from /opt/vendidesk-web/settings.env if it exists (see
# settings.env.example next to this script). Without it the office test VM's
# values are used.
set -euo pipefail
SRC="$(cd "$(dirname "$0")/../.." && pwd)"
DEST=/opt/vendidesk-web
install -d -m 0755 "$DEST"

# ---- settings ---------------------------------------------------------------
VENDIDESK_SERVER_IP=172.16.1.189   # address in the VendiDesk server's certificate (its EXTERNAL_IP)
VENDIDESK_TUNNEL_IP=172.16.0.163   # machine running the Cloudflare tunnel connector
VENDIDESK_RELAY_HOST=              # relay DNS name; empty = the page's own host
VENDIDESK_HTTP_BIND=80             # e.g. 127.0.0.1:80 on a cloud server
VENDIDESK_HTTPS_BIND=8443          # e.g. 127.0.0.1:8443 on a cloud server
if [ -f "$DEST/settings.env" ]; then
  # shellcheck disable=SC1091
  . "$DEST/settings.env"
fi
ip_ok() { [[ "$1" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]]; }
ip_ok "$VENDIDESK_SERVER_IP" || { echo "VENDIDESK_SERVER_IP must be an IPv4 address" >&2; exit 1; }
ip_ok "$VENDIDESK_TUNNEL_IP" || { echo "VENDIDESK_TUNNEL_IP must be an IPv4 address" >&2; exit 1; }
[[ -z "$VENDIDESK_RELAY_HOST" || "$VENDIDESK_RELAY_HOST" =~ ^[A-Za-z0-9.-]+$ ]] ||
  { echo "VENDIDESK_RELAY_HOST must be a DNS name or IP address" >&2; exit 1; }
export VENDIDESK_HTTP_BIND VENDIDESK_HTTPS_BIND
# -----------------------------------------------------------------------------

install -d -m 0755 "$DEST/downloads"   # kept between deploys (publish-installer.sh)
rm -rf "$DEST/site.new" && mkdir -p "$DEST/site.new/connect"
cd "$SRC"
cp -a portal/. "$DEST/site.new/"
cp vendidesk/wordmark.png favicon.ico LICENSE "$DEST/site.new/"
cp vendidesk/NOTICE.md "$DEST/site.new/NOTICE.md"
cp -a index.html manifest.json robots.txt favicon.ico LICENSE *.js *.css icons vendor "$DEST/site.new/connect/"
cp robots.txt "$DEST/site.new/robots.txt"
sed -i "s|const RELAY_HOST = \"\";|const RELAY_HOST = \"$VENDIDESK_RELAY_HOST\";|" "$DEST/site.new/connect/vendidesk-config.js"
chmod -R a+rX "$DEST/site.new"
rm -rf "$DEST/site.old"; [ -d "$DEST/site" ] && mv "$DEST/site" "$DEST/site.old"
mv "$DEST/site.new" "$DEST/site"; rm -rf "$DEST/site.old"
rm -rf "$DEST/snippets"; install -d -m 0755 "$DEST/snippets"
install -m 0644 vendidesk/deploy/snippets/*.conf "$DEST/snippets/"
install -m 0644 vendidesk/deploy/compose.yaml "$DEST/"
sed -e "s|__SERVER_IP__|$VENDIDESK_SERVER_IP|g" -e "s|__TUNNEL_IP__|$VENDIDESK_TUNNEL_IP|g" \
  vendidesk/deploy/nginx.conf > "$DEST/nginx.conf"
chmod 0644 "$DEST/nginx.conf"
cd "$DEST"
docker run --rm -v "$DEST/nginx.conf:/etc/nginx/conf.d/default.conf:ro" \
  -v "$DEST/snippets:/etc/nginx/vendidesk:ro" \
  -v "${CROSSDESK_DATA_DIR:-/var/lib/crossdesk}/certs:/certs:ro" nginx:1.27-alpine nginx -t
docker compose up -d --force-recreate --remove-orphans
