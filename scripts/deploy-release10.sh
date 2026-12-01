set -eu
previous=$(readlink -f /opt/career-note/current)
release=/opt/career-note/releases/20261201-10
test "$previous" = /opt/career-note/releases/20261201-9
test ! -e "$release"
mkdir -p "$release"
cp -a "$previous/server" "$release/server"
tar -xzf /tmp/career-zero-20261201-10.tgz -C "$release"
chown -R root:root "$release"
chmod -R a+rX "$release"
ln -sfn "$release" /opt/career-note/current
if ! systemctl restart career-note; then ln -sfn "$previous" /opt/career-note/current; systemctl restart career-note; exit 1; fi
sleep 2
if ! curl -fsS http://127.0.0.1:8000/api/health; then ln -sfn "$previous" /opt/career-note/current; systemctl restart career-note; exit 1; fi
systemctl is-active career-note
sha256sum "$release/dist/index.html"
