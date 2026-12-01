set -eu
previous=$(readlink -f /opt/career-note/current)
release=/opt/career-note/releases/20261201-11
test "$previous" = /opt/career-note/releases/20261201-10
test ! -e "$release"
# Run via systemd-run with EnvironmentFile=/etc/career-note.env.
# Systemd environment files are not shell scripts (URLs may contain '&').
/opt/career-note/venv/bin/python "$previous/server/backup.py"
mkdir -p "$release"
cp -a "$previous/server" "$release/server"
tar -xzf /tmp/career-staff-20261201-11.tgz -C "$release"
chown -R root:root "$release"
chmod -R a+rX "$release"
/opt/career-note/venv/bin/python - <<'PY'
import os, pathlib, psycopg
with psycopg.connect(os.environ['DATABASE_URL'],connect_timeout=20) as c:
    c.execute(pathlib.Path('/opt/career-note/releases/20261201-11/db/staff-edit.sql').read_text())
print('staff edit migration applied')
PY
ln -sfn "$release" /opt/career-note/current
if ! systemctl restart career-note; then ln -sfn "$previous" /opt/career-note/current; systemctl restart career-note; exit 1; fi
sleep 2
if ! curl -fsS http://127.0.0.1:8000/api/health; then ln -sfn "$previous" /opt/career-note/current; systemctl restart career-note; exit 1; fi
systemctl is-active career-note
sha256sum "$release/dist/index.html"
