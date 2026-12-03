#!/usr/bin/env bash
set -euo pipefail
release=/opt/career-note/releases/20261203-21
previous=$(readlink -f /opt/career-note/current)
test "$previous" = /opt/career-note/releases/20261202-20
config=$(readlink -f /etc/nginx/sites-enabled/career-note)
cp -a "$config" /etc/nginx/career-note-security-rollback.conf
cp -a /etc/systemd/system/career-note-backup.service /etc/systemd/system/career-note-backup.rollback
rollback() {
 cp /etc/career-note-security-rollback.env /etc/career-note.env
 cp /etc/nginx/career-note-security-rollback.conf "$config"
 cp /etc/systemd/system/career-note-backup.rollback /etc/systemd/system/career-note-backup.service
 ln -sfn "$previous" /opt/career-note/current
 systemctl daemon-reload
 nginx -t && systemctl reload nginx
 systemctl restart career-note
 echo security_release_rolled_back
}
trap rollback ERR
/opt/career-note/venv/bin/pip install -r "$release/server/requirements.lock.txt" > /tmp/career-security-pip.log 2>&1
install -m 644 "$release/server/security-headers.conf" /etc/nginx/snippets/career-note-security.conf
python3 - "$config" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
s=s.replace('limit_req_zone $binary_remote_addr zone=career_auth:10m rate=10r/m;', 'limit_req_zone $binary_remote_addr zone=career_auth:10m rate=10r/m;\nlimit_req_zone $binary_remote_addr zone=career_api:10m rate=30r/s;')
s=s.replace('    add_header X-Content-Type-Options nosniff always;\n    add_header Referrer-Policy no-referrer always;\n    add_header X-Frame-Options DENY always;', '    include /etc/nginx/snippets/career-note-security.conf;')
s=s.replace('location /api/ {', 'location /api/ {\n        limit_req zone=career_api burst=100 nodelay;\n        limit_req_status 429;')
s=s.replace('location /assets/ {', 'location /assets/ { include /etc/nginx/snippets/career-note-security.conf;')
s=s.replace('location / {', 'location / { include /etc/nginx/snippets/career-note-security.conf;')
p.write_text(s)
PY
nginx -t
chown -R root:root "$release"
chmod -R a+rX "$release"
install -m 644 "$release/server/career-note-backup.service" /etc/systemd/system/career-note-backup.service
ln -sfn "$release" /opt/career-note/current
systemctl daemon-reload
systemctl restart career-note
systemctl reload nginx
for attempt in 1 2 3 4 5; do
 if curl -fsS http://127.0.0.1:8000/api/health >/dev/null; then break; fi
 sleep 1
done
curl -fsS http://127.0.0.1:8000/api/health
curl -fsSI https://career-note.freeddns.org/ | grep -Ei 'HTTP/|X-Frame|X-Content|Strict-Transport|Content-Security'
systemctl is-active career-note nginx
trap - ERR
echo security_release_deployed
